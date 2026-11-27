"""Respaldo privado de datos + Storage. No modifica Supabase.

Uso: python app/scripts/backup-business.py
     python app/scripts/backup-business.py --verify backups/archivo.zip
Automatización: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en un almacén seguro
del ejecutor. Nunca colocar la clave en argumentos, VITE_* o el repositorio.
"""
import argparse
import base64
import getpass
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from zipfile import ZIP_DEFLATED, ZipFile

TABLES = ("products", "catalog_products", "customers", "documents", "cash_movements", "audit_events", "document_purge_jobs", "staff_members", "product_stock_movements", "document_versions", "client_workspace", "client_workspace_requests")
ROOT = Path(__file__).resolve().parents[2]


def safe_path(path):
    return bool(path) and not path.startswith("/") and "\\" not in path and all(part not in ("", ".", "..") for part in path.split("/"))


def verify(path):
    with ZipFile(path) as archive:
        names = archive.namelist()
        if len(names) != len(set(names)) or not all(safe_path(name) for name in names):
            raise ValueError("El ZIP contiene rutas inseguras o duplicadas.")
        checksums = json.loads(archive.read("checksums.json"))
        if "data.json" not in checksums:
            raise ValueError("Falta la suma de verificación de los datos.")
        allowed_extra = {"checksums.json", "LEEME.txt", "schema.sql"}
        if set(names) - set(checksums) - allowed_extra:
            raise ValueError("Hay archivos sin suma de verificación.")
        for name, expected in checksums.items():
            if not safe_path(name) or hashlib.sha256(archive.read(name)).hexdigest() != expected:
                raise ValueError("El respaldo está incompleto o tiene un archivo alterado.")
        data = json.loads(archive.read("data.json"))
        if data.get("schema_version") not in (4, 5) or any(not isinstance(data.get(table), list) for table in TABLES if (table not in ("document_versions", "client_workspace", "client_workspace_requests") or table in data) and (table != "product_stock_movements" or data.get("schema_version") == 5)):
            raise ValueError("Estructura del respaldo no reconocida.")
        for doc in data["documents"] + data.get("document_versions", []):
            if "storage/client-documents/" + doc["storage_path"] not in checksums:
                raise ValueError("Falta un PDF registrado.")
        for item in data["objects"]:
            if "storage/" + item["bucket"] + "/" + item["path"] not in checksums:
                raise ValueError("Falta un archivo de Storage.")
    return len(checksums)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", type=Path)
    parser.add_argument("--url", default=os.environ.get("SUPABASE_URL"))
    parser.add_argument("--output", type=Path, default=ROOT / "backups")
    args = parser.parse_args()
    if args.verify:
        print(f"Respaldo íntegro: {verify(args.verify)} archivos verificados.")
        return
    url = args.url
    if not url:
        env = ROOT / "app" / ".env.local"
        if env.exists():
            url = next((line.split("=", 1)[1].strip() for line in env.read_text(encoding="utf-8-sig").splitlines() if line.startswith("VITE_SUPABASE_URL=")), None)
    if not url or not url.startswith("https://") or urllib.parse.urlparse(url).path not in ("", "/"):
        raise ValueError("Indica la URL HTTPS de Supabase mediante --url.")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not key:
        if not sys.stdin.isatty():
            raise ValueError("Falta la credencial administrativa del ejecutor. No se generó un respaldo parcial.")
        key = getpass.getpass("Clave secreta de servidor de Supabase (entrada oculta): ").strip()
    if not key or key.startswith("sb_publishable_"):
        raise ValueError("El respaldo administrativo requiere una clave de servidor, nunca una clave pública.")
    if not key.startswith("sb_secret_"):
        try:
            payload = json.loads(base64.urlsafe_b64decode(key.split(".")[1] + "==="))
            if payload.get("role") != "service_role":
                raise ValueError()
        except Exception:
            raise ValueError("La credencial no corresponde a una clave service_role de servidor.") from None
    headers = {"apikey": key, "Content-Type": "application/json"}
    if not key.startswith("sb_secret_"):
        headers["Authorization"] = "Bearer " + key

    def request(path, body=None, raw=False):
        req = urllib.request.Request(url.rstrip("/") + path, data=None if body is None else json.dumps(body).encode(), headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=60) as response:
                content = response.read()
                return content if raw else json.loads(content)
        except urllib.error.HTTPError as error:
            raise ValueError(f"Supabase rechazó una lectura (HTTP {error.code}). No se generó un respaldo completo.") from None

    def audit_marker():
        return request("/rest/v1/audit_events?select=id&order=occurred_at.desc,id.desc&limit=1")

    before = audit_marker()
    data = {"schema_version": 5, "created_at": datetime.now(timezone.utc).isoformat(), "objects": []}
    for table in TABLES:
        rows = []
        for offset in range(0, 10000000, 500):
            page = request(f"/rest/v1/{table}?select=*&order={'user_id' if table == 'staff_members' else 'id'}&limit=500&offset={offset}")
            if not isinstance(page, list):
                raise ValueError("Respuesta de tabla inválida.")
            rows.extend(page)
            if len(page) < 500:
                break
        data[table] = rows
    for bucket in ("client-documents", "product-images"):
        folders = [""]
        while folders:
            prefix = folders.pop()
            for offset in range(0, 10000000, 500):
                items = request("/storage/v1/object/list/" + bucket, {"prefix": prefix, "limit": 500, "offset": offset, "sortBy": {"column": "name", "order": "asc"}})
                for item in items:
                    path = prefix + item["name"]
                    if not safe_path(path):
                        raise ValueError("Storage contiene una ruta insegura.")
                    if item.get("id") is None:
                        folders.append(path + "/")
                    else:
                        data["objects"].append({"bucket": bucket, "path": path})
                if len(items) < 500:
                    break
    args.output.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    incomplete = args.output / ("Torakku-" + stamp + ".incomplete")
    complete = incomplete.with_suffix(".zip")
    checksums = {}
    try:
        with ZipFile(incomplete, "x", compression=ZIP_DEFLATED, compresslevel=1) as archive:
            def add(path, content):
                checksums[path] = hashlib.sha256(content).hexdigest()
                archive.writestr(path, content)
            add("data.json", json.dumps(data, ensure_ascii=False, indent=2).encode())
            add("schema.sql", (ROOT / "app" / "supabase" / "setup.sql").read_bytes())
            for i, item in enumerate(data["objects"], 1):
                content = request("/storage/v1/object/authenticated/" + item["bucket"] + "/" + urllib.parse.quote(item["path"], safe="/"), raw=True)
                add("storage/" + item["bucket"] + "/" + item["path"], content)
                print(f"Archivo {i}/{len(data['objects'])}", flush=True)
            if before != audit_marker():
                raise ValueError("Hubo cambios durante el respaldo. Reintenta cuando el negocio esté sin registrar operaciones.")
            archive.writestr("checksums.json", json.dumps(checksums, indent=2))
        verify(incomplete)
        incomplete.rename(complete)
    except Exception:
        # Solo el archivo incompleto creado por esta ejecución, nunca otros respaldos.
        incomplete.unlink(missing_ok=True)
        raise
    print(f"Respaldo completo y verificado: {complete}")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, KeyError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
