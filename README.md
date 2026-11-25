# Torakku 2026

Sistema de gestión privado y catálogo público de Torakku con React, TypeScript, Vite, Tailwind CSS y Supabase.

El código y las instrucciones están en [`app`](app/README.md).

```powershell
cd app
npm ci
npm run dev
```

- Gestión: `http://localhost:5173/`
- Catálogo público: `http://localhost:5173/public.html`

La configuración de Supabase se realiza con `app/supabase/setup.sql`. La gestión requiere una cuenta autorizada; no hay registro público de administradores.

## Vercel

Usar dos proyectos con Root Directory `app`, Framework Vite y las variables públicas de Supabase:

| Sitio | Build Command | Output Directory |
| --- | --- | --- |
| Catálogo | `npm run build:public` | `dist-public` |
| Gestión | `npm run build` | `dist` |

Dominio futuro del catálogo: `torakku.cl`. Dominio futuro de gestión: `gestion.torakku.cl`. Se puede probar primero con las direcciones que asigna Vercel.

Los originales de clientes, índices privados, copias de costos y credenciales no se incluyen en Git. Las plantillas vacías y las migraciones sí se versionan. Consulta el README de la aplicación antes de importar datos o desplegar.
