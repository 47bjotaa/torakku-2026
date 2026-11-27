"""One-time local sign-in for the historical upload. No credentials are written to disk."""
import json
import queue
import threading
import tkinter as tk
from tkinter import ttk
from legacy_migration import migrate, WORK

root = tk.Tk()
root.title('Torakku · Carga de documentos anteriores')
root.geometry('620x390')
root.resizable(False, False)
frame = ttk.Frame(root, padding=24)
frame.pack(fill='both', expand=True)
ttk.Label(frame, text='Cargar el archivo anterior de Torakku', font=('Segoe UI', 15, 'bold')).pack(anchor='w')
plan = json.loads((WORK / 'plan.json').read_text(encoding='utf-8'))
ttk.Label(frame, text=f"{len(plan['documents'])} PDF distintos · {len(plan['contacts'])} referencias de clientes", padding=(0,8)).pack(anchor='w')
ttk.Label(frame, text='Usa una cuenta autorizada para /gestion. Los originales no se modificarán.').pack(anchor='w')
ttk.Label(frame, text='Correo').pack(anchor='w', pady=(18,4))
email = ttk.Entry(frame, font=('Segoe UI', 11))
email.insert(0, 'torakku.servicios@gmail.com')
email.pack(fill='x')
ttk.Label(frame, text='Contraseña de Torakku (no la contraseña de Gmail)').pack(anchor='w', pady=(12,4))
password = ttk.Entry(frame, show='●', font=('Segoe UI', 11))
password.pack(fill='x')
status = tk.StringVar(value='La contraseña solo se usará en esta ventana y no se guardará.')
ttk.Label(frame, textvariable=status, wraplength=565).pack(anchor='w', pady=14)
messages = queue.Queue()
running = False

def start():
    global running
    if running or not password.get():
        return
    address, secret = email.get().strip(), password.get()
    password.delete(0, 'end')
    running = True
    button.configure(state='disabled')
    email.configure(state='disabled')
    password.configure(state='disabled')
    def work():
        nonlocal secret
        try:
            result = migrate(address, secret, lambda text: messages.put(('progress', text)))
            messages.put(('done', f"Carga terminada: {result.get('verified_documents', 0)} PDF verificados. " + ('Hay asociaciones por revisar.' if result['status'] != 'complete' else 'Ya se pueden abrir desde Clientes.')))
        except Exception as error:
            messages.put(('error', str(error)))
        finally:
            secret = None
    threading.Thread(target=work, daemon=True).start()

button = ttk.Button(frame, text='Iniciar sesión y cargar documentos', command=start)
button.pack(anchor='e')
password.bind('<Return>', lambda event: start())

def poll():
    global running
    try:
        while True:
            kind, text = messages.get_nowait()
            status.set(text)
            if kind in ('done', 'error'):
                running = False
                button.configure(state='normal' if kind == 'error' else 'disabled')
                email.configure(state='normal')
                password.configure(state='normal')
    except queue.Empty:
        pass
    root.after(150, poll)

def close():
    if running:
        status.set('La carga sigue trabajando. Espera a que termine antes de cerrar esta ventana.')
    else:
        root.destroy()

root.protocol('WM_DELETE_WINDOW', close)
password.focus_set()
poll()
root.mainloop()
