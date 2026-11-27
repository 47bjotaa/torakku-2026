"""Importa el plan histórico privado. Contraseña oculta, sin modificar originales."""
import getpass
from legacy_migration import migrate

if __name__ == '__main__':
    email = input('Correo autorizado [torakku.servicios@gmail.com]: ').strip() or 'torakku.servicios@gmail.com'
    password = getpass.getpass('Contraseña de gestión Torakku (no Gmail, no se guardará): ')
    try:
        result = migrate(email, password, lambda text: print(text, flush=True))
        print(f"Resultado: {result['status']}. PDF verificados: {result.get('verified_documents', 0)}.")
    except Exception as error:
        print(str(error))
        raise SystemExit(1)
    finally:
        password = None
