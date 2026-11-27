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

## Orden de trabajo vinculada al cliente

En Documentos → Crear orden, elegir un cliente o crearlo antes de completar la plantilla original. El nombre queda asociado al contacto y se precargan RUT, teléfono, patente y fecha de Chile. Escribir número de orden y completar los trabajos. Guardar en el sistema genera el PDF y lo registra en `client-documents` privado mediante `register_documents`, con `customer_id` y carpeta del año/mes actuales. No requiere una migración adicional ni cambia los otros tres formatos.

Descargar PDF sigue disponible. Un guardado confirmado se muestra con Ver en Clientes. Al editar y volver a guardar se conserva otro PDF; los anteriores no se sobrescriben. Los borradores solo viven en la pestaña hasta guardarlos: la navegación avisa antes de descartarlos. No generan ventas ni modifican stock o caja.

Clientes actualiza el archivo al volver a la ventana y cada 30 segundos. Las URL firmadas se reutilizan y renuevan cada 20 minutos. Carlos necesita conexión y una cuenta autorizada para abrir los documentos. La plantilla intercambia el PDF con su iframe padre del mismo origen, con sesión y petición verificadas; nunca recibe credenciales de Supabase. Solo la plantilla OT permite ser enmarcada por el propio sitio; las demás rutas mantienen la restricción correspondiente.

## Cantidades de bodega y Excel

En la ficha del repuesto, Cantidad total es la referencia deseada que Sandra define; Cantidad actual es `products.stock`, que conserva su valor existente. Reposición se calcula como `max(0, total - actual)`. Si falta cualquiera de las dos cantidades, queda sin calcular. La cantidad total se guarda como `source_data.cantidadTotal` con el mismo control de versiones de los repuestos; no necesita SQL adicional. No se infieren referencias a partir del stock ni se cambian conteos existentes.

Excel mantiene las columnas A–L y sus fórmulas y estilos. Agrega M: Cantidad total, N: Cantidad actual, O: Reposición, con fórmula que recalcula al editar las cantidades y queda vacía mientras falten datos. Los filtros y encabezados abarcan las 15 columnas.
