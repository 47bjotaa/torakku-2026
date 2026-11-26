# Operación y recuperación de Torakku

## Aplicar esta actualización

1. En el proyecto **dfgprosdfjyxinjcuszb**, abrir SQL Editor y ejecutar `supabase/migrations/202611260004_security_and_recovery.sql`. Es una actualización repetible; conserva productos, contactos y archivos existentes. No ejecutar `local-import.sql` para actualizar precios.
2. Publicar la nueva versión en Vercel después de confirmar el SQL. La aplicación verifica la versión de seguridad y no permite administrar una base sin actualizar.
3. En Authentication, configurar Site URL `https://torakku.cl` y Redirect URLs `https://torakku.cl/gestion` y `https://torakku-2026.vercel.app/gestion`. Usar un proveedor SMTP propio y probar una recuperación real con el titular de la cuenta; el correo incorporado de Supabase tiene restricciones.
4. Desactivar nuevos registros públicos de usuarios, dejar habilitado TOTP y establecer una contraseña mínima de 12 caracteres. Revisar límites de autenticación y Security Advisor en Supabase. Estos ajustes del panel no se cambian desde el navegador del catálogo.
5. Ingresar con la cuenta autorizada. Probar clientes, PDF y caja con registros identificados como prueba. En caja, corregir mediante **Anular**, nunca borrar el original.
6. Ejecutar `supabase/migrations/202611260005_password_only_access.sql` para retirar factores antiguos de los usuarios de Torakku. El ingreso usa correo y contraseña. No cambia el segundo factor de la cuenta del panel Supabase. Los respaldos se descargan desde **Mi cuenta → Respaldos**.

## Cuentas individuales

Solicitar un correo distinto para Sandra y Carlos. El propietario crea cada usuario desde Authentication → Users (la contraseña la define su titular). En SQL Editor, sustituir el correo y nombre antes de ejecutar:

```sql
insert into public.staff_members(user_id,display_name)
select id,'Sandra' from auth.users where lower(email)=lower('CORREO_REAL_DE_SANDRA')
on conflict(user_id) do update set display_name=excluded.display_name;
```

Comprobar que se insertó una fila. Repetir para Carlos. Ambos son administradores en esta versión; no existe un rol de vendedor. No compartir contraseñas. Para revocar el acceso, eliminar la fila correspondiente de `staff_members` y revocar las sesiones de ese usuario desde Authentication.

## Respaldo

**Mi cuenta → Respaldos → Descargar respaldo completo** genera un ZIP de datos y archivos con SHA-256. El botón no programa copias automáticas. Para más de 350 MB, usar el script del equipo administrador.

```powershell
python app/scripts/backup-business.py
python app/scripts/backup-business.py --verify backups/ARCHIVO.zip
```

El script solicita la clave secreta de servidor sin mostrarla, y nunca la escribe al respaldo. Para automatizar, un ejecutor privado debe proporcionar `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` mediante su almacén de secretos. Nunca usar variables `VITE_*` para esa clave. El proceso devuelve un código distinto de cero si falla; debe generar una alerta en el ejecutor. No se ha habilitado una tarea programada sin ese acceso.

Guardar una copia diaria fuera del equipo de trabajo y del proyecto Supabase, en un destino cifrado con acceso restringido. Mantener al menos 7 diarias y 4 semanales. Verificar el ZIP y hacer una prueba de recuperación periódica. No enviar copias por WhatsApp ni subirlas al repositorio. Los respaldos contienen datos de clientes, costos, PDF y fotos. También debe respaldarse por separado la carpeta original `ArchivosTorakkus` mientras existan documentos sin migrar.

## Recuperación sin sobrescribir producción

1. Verificar el ZIP con `--verify`; conservar intacto el archivo original.
2. Crear un proyecto Supabase separado. Ejecutar `supabase/setup.sql` de la versión indicada en el respaldo (el ZIP del script incluye `schema.sql`).
3. Restaurar los objetos de `storage/client-documents/` y `storage/product-images/` en sus buckets, conservando sus rutas. El bucket de PDF debe seguir privado.
4. Importar `data.json` con una conexión administrativa en una transacción: customers, products, documents, cash_movements y document_purge_jobs. Mantener IDs, fechas y relaciones. Deshabilitar temporalmente **solo en esta instancia de recuperación** los triggers de auditoría y de autor de caja durante la importación; restaurar después audit_events y volver a activar los triggers. El catálogo se reconstruye con el trigger de products. Ajustar secuencias de customers y cash_movements a `max(id)+1`.
5. Crear o restaurar los usuarios desde un respaldo completo de Supabase Auth y autorizar sus nuevos UUID. El ZIP de negocio no contiene contraseñas, identidades Auth ni secretos MFA. No importar staff_members apuntando a usuarios inexistentes.
6. Verificar conteos, total de caja, precios, apertura de varios PDF y acceso anónimo denegado a las tablas privadas. Completar una prueba con la aplicación contra este proyecto antes de sustituir la configuración de producción.

Para una recuperación integral del proyecto (Auth, roles y configuración), complementar este ZIP con `supabase db dump` y la guía oficial de Supabase. La base de datos por sí sola no incluye el contenido de los buckets.

## Stock actual

Ejecutar `supabase/migrations/202611260006_stock_movements.sql` antes de usar movimientos de stock. Conserva las cantidades existentes; no inventa un conteo.

En **Repuestos → Editar**, Stock actual permite ingresar o corregir el conteo físico. Agregar unidades suma existencias recibidas y Total en stock muestra el saldo que se guardará. Todo se confirma con el mismo botón de guardado de la ficha y control de versiones. El historial en base de datos conserva los ajustes. El stock mínimo no se muestra. Las ventas todavía deben registrarse manualmente y no se descuentan automáticamente: el catálogo público recibe cotizaciones por WhatsApp, no ventas confirmadas.

Los respaldos nuevos usan formato 5 e incluyen `product_stock_movements`. En una recuperación, restaurar ese historial después de products, desactivando temporalmente el trigger `stock_adjustment_history` en la instancia separada para no generar movimientos ficticios. El verificador también acepta respaldos antiguos de formato 4.

## Ubicaciones de las fotos de Sandra

`supabase/update-sandra-locations.sql` actualiza 46 ubicaciones identificadas por código y nombre. Normaliza A:14.2 como A14.2. Mantiene cantidades y precios; los 10 repuestos que no aparecen en las fotos conservan su ubicación anterior. Dos filas se identificaron por descripción: filtro de aire DELSA (foto 8896, código actual DR5171) y empaquetadura OM651 (último dígito marcado en la foto, código actual MOT00351). No se modifican esos códigos.

Si todavía está pendiente activar movimientos, ejecutar solamente `supabase/apply-stock-and-locations.sql`, que combina ambas actualizaciones en una transacción. Se detiene sin modificar datos si cambió la identidad de algún repuesto. Puede repetirse de forma segura.
