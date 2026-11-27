"""Private historical import. Tokens remain in memory; originals are never changed."""
import hashlib
import json
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

APP = Path(__file__).resolve().parents[1]
ROOT = (APP.parent / 'ArchivosTorakkus').resolve()
WORK = APP / 'reference/legacy-import'
REPORT = WORK / 'import-result.json'


def name_key(value):
    text = ''.join(c for c in unicodedata.normalize('NFD', value.upper()) if not unicodedata.combining(c))
    return re.sub(r'[^A-Z0-9]+', ' ', text).strip()


def rut_key(value):
    return re.sub('[^0-9K]', '', str(value or '').upper())


def read_plan():
    plan = json.loads((WORK / 'plan.json').read_text(encoding='utf-8'))
    seen = set()
    for item in plan['documents']:
        source = (ROOT / item['source']).resolve()
        if not source.is_relative_to(ROOT) or not source.is_file():
            raise ValueError('No se encontró un original dentro de ArchivosTorakkus.')
        content = source.read_bytes()
        if not content.startswith(b'%PDF-') or len(content) > 25 * 1024 * 1024 or hashlib.sha256(content).hexdigest() != item['sha256']:
            raise ValueError('Un archivo cambió o no es un PDF válido. Revisa el plan antes de continuar.')
        if item['sha256'] in seen:
            raise ValueError('El plan contiene PDF duplicados.')
        seen.add(item['sha256'])
    return plan


class Client:
    def __init__(self, email, password):
        values = dict(line.strip().split('=', 1) for line in (APP / '.env.local').read_text(encoding='utf-8-sig').splitlines() if '=' in line and not line.startswith('#'))
        self.url = values['VITE_SUPABASE_URL'].strip('"\'').rstrip('/')
        self.key = values['VITE_SUPABASE_PUBLISHABLE_KEY'].strip('"\'')
        if self.url != 'https://dfgprosdfjyxinjcuszb.supabase.co':
            raise ValueError('El proyecto configurado no es Supabase Torakku. No se inició sesión.')
        self.token = None
        self.refresh_token = None
        session = self.request('/auth/v1/token?grant_type=password', {'email': email.strip(), 'password': password}, authenticated=False)
        self.token = session['access_token']
        self.refresh_token = session['refresh_token']
        self.expires = time.time() + session.get('expires_in', 3600)
        user_id = session['user']['id']
        if not self.request('/rest/v1/staff_members?select=user_id&user_id=eq.' + user_id):
            self.close()
            raise ValueError('La cuenta no está autorizada para administrar Torakku.')

    def request(self, path, data=None, content_type='application/json', method=None, authenticated=True, raw=False):
        if authenticated and self.token and time.time() > getattr(self, 'expires', 0) - 90:
            session = self.request('/auth/v1/token?grant_type=refresh_token', {'refresh_token': self.refresh_token}, authenticated=False)
            self.token, self.refresh_token = session['access_token'], session['refresh_token']
            self.expires = time.time() + session.get('expires_in', 3600)
        headers = {'apikey': self.key, 'Content-Type': content_type}
        if authenticated and self.token:
            headers['Authorization'] = 'Bearer ' + self.token
        body = data if isinstance(data, bytes) else json.dumps(data, ensure_ascii=False).encode('utf-8') if data is not None else None
        for attempt in range(4):
            try:
                req = urllib.request.Request(self.url + path, data=body, headers=headers, method=method)
                with urllib.request.urlopen(req, timeout=90) as response:
                    content = response.read()
                    return content if raw else json.loads(content) if content else None
            except urllib.error.HTTPError as error:
                if error.code in (408, 429, 500, 502, 503, 504) and attempt < 3:
                    time.sleep(2 ** attempt)
                    continue
                raise
            except urllib.error.URLError:
                if attempt == 3:
                    raise ValueError('No se pudo conectar con Supabase. Puedes reintentar sin duplicar archivos.') from None
                time.sleep(2 ** attempt)

    def table(self, name):
        rows = []
        for offset in range(0, 1000000, 500):
            batch = self.request('/rest/v1/' + name + '?select=*&order=id&limit=500&offset=' + str(offset))
            rows.extend(batch)
            if len(batch) < 500:
                return rows
        raise ValueError('El listado excede el límite de revisión.')

    def close(self):
        if self.token:
            try:
                self.request('/auth/v1/logout?scope=local', {}, method='POST')
            except Exception:
                pass
        self.token = self.refresh_token = None


def write_report(report):
    WORK.mkdir(parents=True, exist_ok=True)
    temporary = REPORT.with_suffix('.tmp')
    temporary.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    temporary.replace(REPORT)


def select_contact(planned, existing):
    matches = [row for row in existing if not row.get('deleted_at') and name_key(row['name']) == name_key(planned['name'])]
    compatible = [row for row in matches if not row.get('rut') or not planned.get('rut') or rut_key(row['rut']) == rut_key(planned['rut'])]
    # Matching names alone never merge conflicting RUTs or multiple profiles.
    return compatible[0] if len(matches) == 1 and len(compatible) == 1 else None


def migrate(email, password, progress=lambda text: None):
    plan = read_plan()
    report = {'status': 'starting', 'expected_documents': len(plan['documents']), 'expected_contacts': len(plan['contacts']), 'new_documents': 0, 'verified_existing': 0, 'new_contacts': 0, 'updated_contacts': 0, 'pending_links': [], 'items': [], 'contact_map': []}
    write_report(report)
    client = None
    try:
        progress('Verificando la cuenta y el archivo original…')
        client = Client(email, password)
        password = None
        customers = client.table('customers')
        documents = client.table('documents')
        report.update(status='running', existing_documents=len(documents), existing_contacts=len(customers))
        write_report(report)
        mapping = {}
        for index, contact in enumerate(plan['contacts']):
            progress(f'Organizando contactos: {index + 1} de {len(plan["contacts"])}')
            match = select_contact(contact, customers)
            display = contact['name']
            if match is None:
                if any(name_key(row['name']) == name_key(display) for row in customers):
                    display += ' · ' + (contact.get('rut') or 'Archivo histórico')
                candidate = {**contact, 'name': display}
                match = select_contact(candidate, customers)
            if match is None:
                customer_id = int.from_bytes(hashlib.sha256(('torakku-legacy/' + display).encode()).digest()[:6], 'big') or 1
                while any(row['id'] == customer_id for row in customers):
                    customer_id += 1
                change = {key: contact.get(key, '') for key in ('rut', 'phone', 'plate')}
                change.update(id=customer_id, name=display, deleted_at=None)
                client.request('/rest/v1/rpc/save_customers', {'p_changes': [change], 'p_delete_ids': [], 'p_versions': {}})
                customers = client.table('customers')
                match = next(row for row in customers if row['id'] == customer_id)
                report['new_contacts'] += 1
            else:
                change = {key: match.get(key, '') for key in ('name', 'rut', 'phone', 'plate')}
                change.update(id=match['id'], deleted_at=None)
                changed = change['name'] != change['name'].strip()
                change['name'] = change['name'].strip()
                for key in ('rut', 'phone', 'plate'):
                    if not str(change.get(key) or '').strip() and contact.get(key):
                        change[key], changed = contact[key], True
                if changed:
                    client.request('/rest/v1/rpc/save_customers', {'p_changes': [change], 'p_delete_ids': [], 'p_versions': {str(match['id']): match['version']}})
                    match.update(change)
                    report['updated_contacts'] += 1
            # The legacy RPC resolves names. Reject ambiguous existing names rather than picking a person.
            if len([row for row in customers if row['name'].strip().casefold() == match['name'].strip().casefold() and not row.get('deleted_at')]) != 1:
                raise ValueError('Hay contactos con el mismo nombre. La carga se detuvo para no asociar archivos a otra persona.')
            mapping[contact['name']] = match
            report['contact_map'].append({'source_name': contact['name'], 'id': match['id'], 'name': match['name']})
            write_report(report)

        for index, item in enumerate(plan['documents']):
            progress(f'Cargando documentos: {index + 1} de {len(plan["documents"])}')
            refs = {item['id']} | {source[len('ot de taller por mes/'):] for source in item['aliases'] if source.startswith('ot de taller por mes/')}
            existing = [doc for doc in documents if doc.get('legacy_reference') in refs]
            if len(existing) > 1:
                existing.sort(key=lambda doc: doc.get('legacy_reference') != item['id'])
                report.setdefault('existing_duplicate_references', []).append([doc['id'] for doc in existing])
            row = existing[0] if existing else None
            doc_id = row['id'] if row else str(uuid.uuid5(uuid.NAMESPACE_URL, 'torakku/' + item['id']))
            path = row['storage_path'] if row else f'legacy/{item["year"]}/{item["month"]:02d}/{doc_id}.pdf'
            if not re.fullmatch(r'legacy/\d{4}/\d{2}/[a-f0-9-]{36}\.pdf', path):
                raise ValueError('Una ruta histórica existente no es válida. No se modificó ese registro.')
            content = (ROOT / item['source']).read_bytes()
            object_path = urllib.parse.quote(path, safe='/')
            uploaded = False
            try:
                stored = client.request('/storage/v1/object/authenticated/client-documents/' + object_path, method='GET', raw=True)
            except urllib.error.HTTPError as error:
                if error.code not in (400, 404):
                    raise
                try:
                    client.request('/storage/v1/object/client-documents/' + object_path, content, 'application/pdf', method='POST')
                except urllib.error.HTTPError as upload_error:
                    if upload_error.code not in (400, 409):
                        raise
                stored = client.request('/storage/v1/object/authenticated/client-documents/' + object_path, method='GET', raw=True)
                uploaded = True
            if hashlib.sha256(stored).hexdigest() != item['sha256']:
                raise ValueError('Un PDF guardado no coincide con el original. No se sobrescribió ni se asoció a otro cliente.')
            customer = mapping[item['client']]
            if row:
                if row.get('deleted_at'):
                    client.request('/rest/v1/documents?id=eq.' + row['id'], {'deleted_at': None}, method='PATCH')
                    row['deleted_at'] = None
                    report.setdefault('restored_historical', []).append(row['id'])
                if row.get('customer_id') != customer['id']:
                    report['pending_links'].append({'document_id': row['id'], 'reference': row['legacy_reference'], 'path': path, 'expected_customer_id': row.get('customer_id'), 'customer_id': customer['id'], 'customer_name': customer['name']})
                report['verified_existing'] += 1
            else:
                client.request('/rest/v1/rpc/import_legacy_document', {'p_id': doc_id, 'p_reference': item['id'], 'p_client': customer['name'], 'p_filename': item['filename'], 'p_path': path, 'p_year': int(item['year']), 'p_month': item['month']})
                report['new_documents'] += 1
            report['items'].append({'document_id': doc_id, 'reference': item['id'], 'sha256': item['sha256'], 'client': customer['name'], 'recovered_blob': uploaded and row is not None, 'date_source': item['date_source']})
            write_report(report)

        remote = client.table('documents')
        ids = {row['id']: row for row in remote}
        if any(item['document_id'] not in ids for item in report['items']):
            raise ValueError('La comprobación final encontró un documento pendiente. Puedes reintentar la carga.')
        if any(ids[item['document_id']].get('editable') or ids[item['document_id']].get('template_key') for item in report['items']):
            raise ValueError('Un documento histórico tiene un tipo incorrecto. Revisa la carga antes de darla por terminada.')
        report.update(status='needs_review' if report['pending_links'] else 'complete', verified_documents=len(report['items']), available_documents=sum(not ids[item['document_id']].get('deleted_at') for item in report['items']))
        progress(f'Verificados {len(report["items"])} PDF. Originales intactos.')
        return report
    except Exception as error:
        report['status'] = 'error'
        report['error'] = f'Supabase rechazó la operación (HTTP {error.code}).' if isinstance(error, urllib.error.HTTPError) else str(error)
        raise ValueError(report['error']) from None
    finally:
        password = None
        if client:
            client.close()
        write_report(report)
