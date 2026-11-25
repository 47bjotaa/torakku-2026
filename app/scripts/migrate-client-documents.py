"""Importa los PDF locales a Supabase, sin borrar ni modificar sus originales.
Ejecutar: python app/scripts/migrate-client-documents.py
La contraseña se solicita oculta; el token permanece solo en memoria.
"""
import getpass
import json
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

app = Path(__file__).resolve().parents[1]
values = dict(line.strip().split('=', 1) for line in (app / '.env.local').read_text(encoding='utf-8-sig').splitlines() if '=' in line and not line.startswith('#'))
url = values['VITE_SUPABASE_URL'].rstrip('/')
key = values['VITE_SUPABASE_PUBLISHABLE_KEY']
email = input('Correo administrador [torakku.servicios@gmail.com]: ').strip() or 'torakku.servicios@gmail.com'
password = getpass.getpass('Contraseña Supabase (no se guardará): ')

def request(path, data=None, token=None, content_type='application/json', method=None, extra=None):
    headers = {'apikey': key, 'Content-Type': content_type}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    if extra:
        headers.update(extra)
    body = data if isinstance(data, bytes) else json.dumps(data).encode('utf-8') if data is not None else None
    req = urllib.request.Request(url + path, data=body, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=90) as response:
        raw = response.read()
        return json.loads(raw) if raw else None

try:
    session = request('/auth/v1/token?grant_type=password', {'email': email, 'password': password})
except urllib.error.HTTPError:
    raise SystemExit('No se pudo ingresar. Comprueba la cuenta y contraseña en Supabase.')
password = None
token = session['access_token']
manifest = json.loads((app / 'src/data/client-archive.json').read_text(encoding='utf-8-sig'))
print(f'Se importarán {len(manifest)} PDF. Las fechas históricas se guardan con precisión de mes.')
completed = skipped = 0
for record in manifest:
    reference = record['id']
    existing = request('/rest/v1/documents?select=id&legacy_reference=eq.' + urllib.parse.quote(reference, safe=''), token=token)
    if existing:
        skipped += 1
        continue
    source = (app / 'public' / urllib.parse.unquote(record['url']).lstrip('/')).resolve()
    if not source.is_relative_to((app / 'public/archivo-clientes').resolve()):
        raise SystemExit('Ruta de archivo inválida; importación detenida.')
    doc_id = str(uuid.uuid5(uuid.NAMESPACE_URL, 'torakku/' + reference))
    path = f"legacy/{record['year']}/{record['month']:02d}/{doc_id}.pdf"
    try:
        request('/storage/v1/object/client-documents/' + path, source.read_bytes(), token, 'application/pdf', method='POST', extra={'x-upsert': 'false'})
    except urllib.error.HTTPError as error:
        details = error.read().decode('utf-8', errors='replace')
        if error.code != 409 and 'Duplicate' not in details and 'already exists' not in details:
            raise SystemExit(f'No se pudo subir un PDF ({error.code}). Puedes reintentar; se omitirán los ya importados.')
    try:
        request('/rest/v1/rpc/import_legacy_document', {'p_id': doc_id, 'p_reference': reference, 'p_client': record['client'], 'p_filename': record['filename'], 'p_path': path, 'p_year': int(record['year']), 'p_month': record['month']}, token)
    except urllib.error.HTTPError as error:
        raise SystemExit(f'No se pudo registrar el PDF ({error.code}). Comprueba setup.sql y tu autorización. Puedes reintentar sin duplicar archivos.')
    completed += 1
    print(f'Importados: {completed}; ya existentes: {skipped}', flush=True)
print(f'Completado: {completed} PDF nuevos, {skipped} ya existentes. Originales intactos.')
