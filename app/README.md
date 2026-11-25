# Torakku 2026

React + TypeScript + Vite + Tailwind CSS + Supabase. Dos entradas separadas: gestión privada y catálogo público. El catálogo interno conserva su diseño.

## Desarrollo

```powershell
npm ci
npm run dev
```

Copiar `.env.example` a `.env.local` y completar la URL y clave pública de Supabase. No colocar claves secretas en variables `VITE_`.

- Gestión: http://localhost:5173/
- Catálogo público: http://localhost:5173/public.html

## Preparación de Supabase

1. Ejecutar `supabase/setup.sql` completo en SQL Editor. Es repetible y contiene las migraciones de esquema, permisos, proyección pública y guardado transaccional.
2. Crear `torakku.servicios@gmail.com` en **Authentication → Users → Add user**. Definir la contraseña allí y confirmar el correo al crear la cuenta.
3. Ejecutar `supabase/authorize-admin.sql` para autorizar esa cuenta.
4. En el equipo que contiene los originales, ejecutar `supabase/local-import.sql` para importar los 56 repuestos existentes. Este archivo privado se excluye de Git.
5. Para importar los PDF originales, ejecutar desde la raíz del repositorio `python app/scripts/migrate-client-documents.py`. Solicita la contraseña de manera oculta, no la guarda y omite los archivos ya registrados. Requiere `.env.local` e índice local `src/data/client-archive.json`.

La importación histórica preserva el año y mes de la carpeta con `date_precision = month`; no atribuye un día de atención real. Los nuevos documentos solo permiten la fecha actual de Chile.

Las políticas RLS restringen clientes, documentos, costos y caja al personal autorizado. El catálogo público consulta únicamente `catalog_products`; un trigger actualiza sus precios e imágenes cuando se guarda un repuesto. La publicación Realtime contiene solo esta tabla pública. Los PDF usan el bucket privado `client-documents` y enlaces firmados; las nuevas fotos se cargan en `product-images`.

## Vercel

Crear dos proyectos desde `47bjotaa/torakku-2026` con **Root Directory `app`** y **Framework Vite**:

| Proyecto | Build Command | Output Directory | Dominio futuro |
| --- | --- | --- | --- |
| Catálogo público | `npm run build:public` | `dist-public` | `torakku.cl` |
| Gestión | `npm run build` | `dist` | `gestion.torakku.cl` |

En ambos proyectos agregar estas variables a Production y Preview antes de desplegar:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Después de cambiar variables, generar un nuevo despliegue. En Supabase **Authentication → URL Configuration**, usar como Site URL la URL de gestión de Vercel y, cuando exista, el dominio definitivo. No se necesita el dominio para probar con las URLs `.vercel.app`.

Los dos builds excluyen los PDF locales y el índice con nombres de clientes. El build de gestión copia solo plantillas vacías e imágenes de referencia; requiere inicio de sesión y pertenencia a `staff_members` antes de mostrar la aplicación. Ninguna clave secreta es necesaria en el frontend ni en la API de catálogo.

Las URLs futuras del dominio se conservan como enlaces de administración. El dominio y los DNS no se modifican desde este proyecto.

## Verificación

```powershell
npm run build
npm run build:public
node scripts/check-parts.mjs
node scripts/check-public.mjs
node scripts/check-archive-dates.mjs
node scripts/check-supabase.mjs
```

Las pruebas de SQL usan PostgreSQL aislado con PGlite; no escriben datos en el proyecto remoto. La prueba de Excel verifica códigos como texto, importes, fórmulas y filtros.

Los datos y los documentos antiguos de navegador permanecen en el equipo. La nueva aplicación utiliza Supabase y no copia automáticamente pruebas locales ni conecta con Firebase.
