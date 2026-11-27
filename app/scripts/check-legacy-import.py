"""Checks the one-time importer with an in-memory API, never production credentials."""
import hashlib
import json
import tempfile
import urllib.error
import urllib.parse
from pathlib import Path
import legacy_migration as migration


class FakeClient:
    def __init__(self):
        self.customers = [{'id': 12, 'name': 'Empresa Uno', 'rut': '', 'phone': '987654321', 'plate': '', 'version': 'v1'}]
        self.documents = []
        self.blobs = {}
        self.uploads = 0

    def table(self, table):
        return self.customers if table == 'customers' else self.documents

    def close(self):
        pass

    def request(self, path, data=None, content_type=None, method=None, **kwargs):
        if path.endswith('/save_customers'):
            for change in data['p_changes']:
                row = next((row for row in self.customers if row['id'] == change['id']), None)
                if row:
                    assert data['p_versions'][str(row['id'])] == row['version']
                    row.update(change)
                    row['version'] = 'v2'
                else:
                    self.customers.append({**change, 'version': 'v1'})
            return {}
        if '/object/authenticated/client-documents/' in path:
            key = urllib.parse.unquote(path.split('/client-documents/', 1)[1])
            if key not in self.blobs:
                raise urllib.error.HTTPError('test', 404, 'missing', {}, None)
            return self.blobs[key]
        if '/object/client-documents/' in path:
            key = urllib.parse.unquote(path.split('/client-documents/', 1)[1])
            assert key not in self.blobs, 'No debe sobrescribir un PDF'
            self.blobs[key] = data
            self.uploads += 1
            return {}
        if path.endswith('/import_legacy_document'):
            customer = next(row for row in self.customers if row['name'] == data['p_client'])
            self.documents.append({'id': data['p_id'], 'customer_id': customer['id'], 'customer_name': customer['name'], 'legacy_reference': data['p_reference'], 'storage_path': data['p_path'], 'editable': False, 'template_key': None})
            return data['p_id']
        raise AssertionError(path)


with tempfile.TemporaryDirectory() as temp:
    directory = Path(temp)
    migration.ROOT = directory
    migration.WORK = directory
    migration.REPORT = directory / 'report.json'
    records = []
    for index, name in enumerate(['Empresa Uno', 'Otro Contacto']):
        content = b'%PDF-1.7\nFixture ' + str(index).encode()
        source = directory / f'{index}.pdf'
        source.write_bytes(content)
        records.append({'id': f'old/{index}', 'source': source.name, 'aliases': [], 'filename': source.name, 'client': name, 'year': '2025', 'month': 8, 'date_source': 'carpeta', 'sha256': hashlib.sha256(content).hexdigest()})
    plan = {'documents': records, 'contacts': [{'name': 'Empresa Uno', 'rut': '12345678-5', 'phone': '912345678', 'plate': 'ABCD12'}, {'name': 'Otro Contacto', 'rut': '', 'phone': '', 'plate': ''}]}
    (directory / 'plan.json').write_text(json.dumps(plan), encoding='utf-8')
    fake = FakeClient()
    migration.Client = lambda *args: fake
    first = migration.migrate('test@example.com', 'secret-test-password')
    assert first['status'] == 'complete' and first['new_documents'] == 2 and fake.uploads == 2
    assert fake.customers[0]['phone'] == '987654321', 'No debe reemplazar un teléfono existente'
    assert fake.customers[0]['rut'] == '12345678-5'
    second = migration.migrate('test@example.com', 'secret-test-password')
    assert second['new_documents'] == 0 and second['verified_existing'] == 2 and fake.uploads == 2
    assert len(fake.customers) == 2 and len(fake.documents) == 2
    assert 'secret-test-password' not in migration.REPORT.read_text()
    fake.blobs[fake.documents[0]['storage_path']] = b'%PDF-1.7 Different'
    try:
        migration.migrate('test@example.com', 'secret-test-password')
    except ValueError:
        pass
    else:
        raise AssertionError('Aceptó un PDF distinto al original')
    assert fake.uploads == 2
print('Importación verificada: reintentos sin duplicar, datos existentes conservados, SHA-256 y contraseña fuera del reporte.')
