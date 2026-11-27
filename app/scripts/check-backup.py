"""Pruebas sin credenciales ni conexiones a bases reales."""
import hashlib
import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

spec = importlib.util.spec_from_file_location('backup', Path(__file__).with_name('backup-business.py'))
backup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(backup)

with TemporaryDirectory() as directory:
    target = Path(directory) / 'backup.zip'
    data = {table: [] for table in backup.TABLES}
    data.update(schema_version=4, documents=[{'storage_path':'2026/11/test.pdf'}], objects=[{'bucket':'client-documents','path':'2026/11/test.pdf'}])
    files = {'data.json':json.dumps(data).encode(), 'storage/client-documents/2026/11/test.pdf':b'%PDF-1.7\nExample'}
    checksums = {name:hashlib.sha256(value).hexdigest() for name,value in files.items()}

    def write(values, manifest=checksums):
        with ZipFile(target, 'w') as archive:
            for name,value in values.items(): archive.writestr(name,value)
            archive.writestr('checksums.json',json.dumps(manifest))

    write(files)
    assert backup.verify(target) == 2
    legacy_data = dict(data)
    legacy_data.pop('document_versions', None)
    legacy_files = {**files, 'data.json':json.dumps(legacy_data).encode()}
    write(legacy_files, {name:hashlib.sha256(value).hexdigest() for name,value in legacy_files.items()})
    assert backup.verify(target) == 2
    version_data = {**data, 'document_versions':[{'storage_path':'2026/11/old-version.pdf'}]}
    incomplete = {**files, 'data.json':json.dumps(version_data).encode()}
    write(incomplete, {name:hashlib.sha256(value).hexdigest() for name,value in incomplete.items()})
    try: backup.verify(target)
    except ValueError: pass
    else: raise AssertionError('Aceptó un historial sin su PDF anterior')
    for corrupted in [{**files,'data.json':b'alterado'}, {'data.json':files['data.json']}, {**files,'../escape':b'bad'}]:
        write(corrupted)
        try: backup.verify(target)
        except (ValueError,KeyError): pass
        else: raise AssertionError('Aceptó un respaldo alterado, incompleto o inseguro')
print('Respaldos: integridad SHA-256, PDF requerido y rutas seguras verificados sin datos reales.')
