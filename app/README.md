# Torakku 2026

React + TypeScript + Vite + Tailwind CSS + Supabase. Un solo sitio: catálogo público en `/` y gestión privada en `/gestion`. El catálogo interno conserva su diseño.

## Desarrollo

```powershell
npm ci
npm run dev
```

Copiar `.env.example` a `.env.local` y completar la URL y clave pública de Supabase. No colocar claves secretas en variables `VITE_`.

- Gestión: http://localhost:5173/gestion
- Catálogo público: http://localhost:5173/

## Preparación de Supabase

1. Ejecutar `supabase/setup.sql` completo en SQL Editor. Es repetible y contiene las migraciones de esquema, permisos, proyección pública y guardado transaccional.
2. Crear `torakku.servicios@gmail.com` en **Authentication → Users → Add user**. Definir la contraseña allí y confirmar el correo al crear la cuenta.
3. Ejecutar `supabase/authorize-admin.sql` para autorizar esa cuenta.
4. En el equipo que contiene los originales, ejecutar `supabase/local-import.sql` para importar los 56 repuestos existentes. Este archivo privado se excluye de Git.
5. Para importar los PDF originales, ejecutar desde la raíz del repositorio `python app/scripts/migrate-client-documents.py`. Solicita la contraseña de manera oculta, no la guarda y omite los archivos ya registrados. Requiere `.env.local` e índice local `src/data/client-archive.json`.

La importación histórica preserva el año y mes de la carpeta con `date_precision = month`; no atribuye un día de atención real. Los nuevos documentos solo permiten la fecha actual de Chile.

Las políticas RLS restringen clientes, documentos, costos y caja al personal autorizado. El catálogo público consulta únicamente `catalog_products`; un trigger actualiza sus precios e imágenes cuando se guarda un repuesto. La publicación Realtime contiene solo esta tabla pública. Los PDF usan el bucket privado `client-documents` y enlaces firmados; las nuevas fotos se cargan en `product-images`.

## Vercel

Usar un solo proyecto desde `47bjotaa/torakku-2026`:

| Ajuste | Valor |
| --- | --- |
| Root Directory | `app` |
| Framework | Vite |
| Build Command | `npm run build` |
| Output Directory | `dist` |

El catálogo se abre en `/` y la gestión en `/gestion`. El enlace “Acceso administración” usa la ruta relativa `/gestion` y funciona tanto en Vercel como en el dominio definitivo.

En este proyecto agregar estas variables a Production y Preview antes de desplegar:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Después de cambiar variables, generar un nuevo despliegue. En Supabase **Authentication → URL Configuration**, usar Site URL `https://torakku.cl` y permitir las rutas de recuperación `/gestion` del dominio y del proyecto Vercel. La guía de operación detalla los ajustes del panel.

La compilación excluye los PDF locales y el índice con nombres de clientes. Copia solo plantillas vacías e imágenes de referencia; requiere inicio de sesión y pertenencia a `staff_members` antes de mostrar la aplicación. Ninguna clave secreta es necesaria en el frontend ni en la API de catálogo.

Las URLs futuras del dominio se conservan como enlaces de administración. El dominio y los DNS no se modifican desde este proyecto.

## Verificación

```powershell
npm run build
node scripts/check-parts.mjs
node scripts/check-public.mjs
node scripts/check-archive-dates.mjs
node scripts/check-supabase.mjs
node scripts/check-routes.mjs
node scripts/check-security-headers.mjs
python scripts/check-backup.py
npm audit --audit-level=moderate
npx playwright install chromium
npx playwright test
```

Las pruebas de SQL usan PostgreSQL aislado con PGlite; no escriben datos en el proyecto remoto. La prueba de Excel verifica códigos como texto, importes, fórmulas y filtros.

Los datos y los documentos antiguos de navegador permanecen en el equipo. La nueva aplicación utiliza Supabase y no copia automáticamente pruebas locales ni conecta con Firebase.

## Seguridad y respaldos

Consultar [OPERACION.md](OPERACION.md) para el SQL incremental, recuperación, cuentas individuales y copias de seguridad. La administración requiere una base actualizada; la migración 005 deja el acceso con correo y contraseña. Las pruebas de navegador interceptan las APIs y no escriben en producción.

Las plantillas usan una copia local de html2pdf.js fijada por package-lock.json. Sus scripts y manejadores originales se autorizan con hashes CSP en vercel.json; modificar una plantilla requiere actualizar sus hashes y pasar las cuatro pruebas de descarga PDF. Se conserva su formato.

El exportador Excel genera OOXML con texto escapado, fórmulas controladas y resultados calculados. Los textos de proveedores y repuestos siempre son celdas de texto, incluso si comienzan con `=`.

## Modos de color

El botón de sol/luna alterna claro y oscuro tanto en catálogo como en gestión. La preferencia se guarda localmente en `torakku-theme` y se aplica antes de pintar la página con `theme-init.js`. No altera preferencias de otros usuarios ni cambia las plantillas de papel. Las etiquetas de stock diferencian existencias, cero y conteo pendiente; la ubicación lleva un pin azul.

Las plantillas y el motor PDF se sirven también con `npm run dev`. El servidor local usa una lista explícita de recursos permitidos y mantiene excluido el archivo privado de clientes. `node scripts/check-dev-assets.mjs` verifica estas rutas sobre un servidor de desarrollo real.

## Documentos

Los cuatro formatos originales abren directamente en otra pestaña. Cada cuadro tiene Abrir plantilla y Ver documentos generados. Al abrir desde gestión, Guardar documento genera el PDF y lo guarda sin cliente en el bucket privado; Descargar PDF continúa disponible. Hay que mantener abierta la pestaña de gestión hasta confirmar el guardado. Las plantillas abiertas por su URL directa conservan descarga PDF, pero no muestran el guardado sin una gestión autorizada vinculada.

Aplicar `supabase/migrations/202611270007_generated_documents.sql` en instalaciones existentes para habilitar registro y asignación. Los documentos generados no asignados solo aparecen en Documentos; al asignar un cliente aparecen también en Clientes, sin duplicar el PDF. Crear un cliente desde la asignación conserva abierto el listado para seleccionarlo después. El guardado utiliza UUID y reintentos idempotentes; la asignación comprueba cambios simultáneos. Los borradores no se guardan hasta pulsar Guardar documento. Volver a guardar contenido modificado conserva otra versión PDF.

La comunicación entre gestión y plantilla valida origen, ventana, sesión y solicitud; no se pasan credenciales a las plantillas. Estas usan scripts externos del propio sitio, sin manejadores inline. Tras editar sus scripts ejecutar `node scripts/update-template-versions.mjs`; las pruebas validan que el HTML referencia la versión correcta. Las plantillas se sirven sin caché para evitar código viejo. Un fallo PDF muestra un aviso y restaura los campos editables.

## Cantidades de bodega y Excel

En la ficha del repuesto, Cantidad total es la referencia deseada que Sandra define; Cantidad actual es `products.stock`, que conserva su valor existente. Reposición se calcula como `max(0, total - actual)`. Si falta cualquiera de las dos cantidades, queda sin calcular. La cantidad total se guarda como `source_data.cantidadTotal` con el mismo control de versiones de los repuestos; no necesita SQL adicional. No se infieren referencias a partir del stock ni se cambian conteos existentes.

Excel mantiene las columnas A–L y sus fórmulas y estilos. Agrega M: Cantidad total, N: Cantidad actual, O: Reposición, con fórmula que recalcula al editar las cantidades y queda vacía mientras falten datos. Los filtros y encabezados abarcan las 15 columnas.

## Vista en celular

Catálogo y gestión se comprueban en 320, 390 y 768 px. La navegación lateral se cierra con su botón, tocando el fondo o con Escape. Los campos móviles usan 16 px y los controles principales tienen al menos 44 px de alto. Las plantillas permiten ajustar la hoja a la pantalla o ampliarla con desplazamiento dentro de su visor; mantienen habilitado el zoom del navegador. La exportación PDF restaura temporalmente la escala original de la hoja, conserva sus cálculos y luego devuelve la vista del celular.

## Edición y versiones de documentos

Aplicar `supabase/migrations/202611270008_editable_documents.sql` después de la migración 007. Los documentos nuevos guardan sus campos y contenido enriquecido en `document_versions`, una tabla privada para personal autorizado. Los PDF anteriores a esta función conservan Abrir PDF y aparecen como Solo PDF; no se reconstruyen campos a partir de sus imágenes.

En Documentos generados → Editar se recupera la última versión de la plantilla, incluidas filas dinámicas, cantidades, descuentos, textos, fotografías y casillas. Guardar cambios conserva el documento y su cliente y crea un PDF nuevo con una versión creciente; no sobrescribe el archivo anterior. Versiones permite abrir los PDF anteriores. Las fechas de clasificación del documento original se conservan, mientras cada revisión registra la fecha de guardado.

Se valida origen/ventana/sesión en los mensajes, y el contenido enriquecido se reconstruye mediante nodos y atributos permitidos, sin interpretar HTML guardado. Las revisiones usan UUID idempotentes y bloqueo de versión para no pisar cambios de otro equipo. Los fallos de carga mantienen deshabilitada la edición para no guardar una plantilla vacía por error. Cerrar una plantilla con cambios pendientes avisa antes de perderlos.

La papelera conserva todas las revisiones mientras permita restaurar el documento. Al vaciarla se encolan todos sus PDF para borrado recuperable. El respaldo completo incluye las revisiones, sus campos y archivos; rechaza un respaldo si falta algún PDF histórico. Los respaldos previos que no incluían revisiones siguen siendo verificables. Al desplegar esta función se debe recargar la gestión y volver a abrir sus plantillas.

## Archivo histórico y contactos

Los originales completos se conservan en ArchivosTorakkus. El plan privado de migración se prepara con `python scripts/prepare-legacy-archive.py`; compara SHA-256 entre las carpetas mensuales y por cliente. Las cabeceras que son imágenes se leen localmente con `read-legacy-ocr.ps1 -Inventory <ruta a inventory.json>` (Windows OCR). Volver a preparar el plan después del OCR. Índices, cabeceras y reportes quedan únicamente en `app/reference/legacy-import`, excluido de Git y del sitio público.

`python scripts/migrate-legacy-gui.py` permite autenticar una cuenta autorizada sin compartir ni guardar la contraseña. Alternativamente usar `python scripts/migrate-client-documents.py` con contraseña oculta en terminal. La carga verifica hashes de los PDF remotos, es reintentable y no cambia los originales. Conserva los datos de contacto existentes y solo completa campos vacíos con datos inequívocos del archivo. Los nombres parecidos y RUT distintos no se fusionan. Los contactos ambiguos y asociaciones existentes que requieren revisión se consignan en el reporte privado; el estado no se marca completo si faltan asociaciones.

Los documentos sin fecha legible se incorporan en noviembre de 2026 con la referencia `sin-fecha/` y se muestran como Fecha por confirmar. Los PDF históricos permanecen de consulta, sin campos editables. Clientes separa Documentos (año/mes) y Contactos (fichas guardadas). No se publica la carpeta privada de PDF como archivos estáticos.
# Fichas compartidas de clientes

Produccion guarda clientes, vehiculos, asignaciones y documentos en Supabase. Antes de desplegar esta actualizacion, ejecutar completo `supabase/publish-shared-clients.sql` en SQL Editor. Incluye las migraciones 009 y 010 y conserva los datos existentes. Las operaciones requieren una cuenta autorizada y controlan cambios simultaneos y reintentos.

Clientes muestra fichas por nombre completo, con varios RUT y vehiculos. Los documentos historicos conservan sus PDF originales y no reciben vehiculos supuestos. Las cinco plantillas permiten guardar, asignar y versionar documentos editables; los PDF historicos siguen siendo de solo lectura. El respaldo incluye las nuevas asociaciones.

En desarrollo, el modo predeterminado conserva la prueba aislada en IndexedDB por usuario. No modifica Supabase ni transfiere automaticamente datos de prueba a produccion. Para probar el almacenamiento compartido, iniciar Vite con `VITE_SHARED_CLIENTS=1`. Los cambios oficiales se sincronizan al recuperar el foco y mediante consultas periodicas.

## Papelera de documentos y neto con descuento

Aplicar `supabase/migrations/202612150011_document_trash.sql` antes de desplegar esta version. Documentos generados permite mover PDF a la papelera, restaurarlos conservando versiones y asignaciones, y eliminarlos definitivamente con confirmacion. El borrado de archivos usa una cola durable con reintentos y limpia las asociaciones de documentos purgados. La orden de trabajo muestra subtotal, descuento, neto posterior al descuento, IVA y total.
