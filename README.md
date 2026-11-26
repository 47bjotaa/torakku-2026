# Torakku 2026

Sistema de gestión privado y catálogo público de Torakku con React, TypeScript, Vite, Tailwind CSS y Supabase.

El código y las instrucciones están en [`app`](app/README.md).

```powershell
cd app
npm ci
npm run dev
```

- Gestión: `http://localhost:5173/gestion`
- Catálogo público: `http://localhost:5173/`

La configuración de Supabase se realiza con `app/supabase/setup.sql`. La gestión requiere una cuenta autorizada; no hay registro público de administradores.

## Vercel

Un solo proyecto con Root Directory `app`, Framework Vite, Build Command `npm run build` y Output Directory `dist`.

- `/`: catálogo público.
- `/gestion`: gestión privada con inicio de sesión.

Direcciones previstas: `https://torakku.cl` y `https://torakku.cl/gestion`. Antes de comprar el dominio se pueden probar ambas rutas bajo la misma dirección `.vercel.app`.

Los originales de clientes, índices privados, copias de costos y credenciales no se incluyen en Git. Las plantillas vacías y las migraciones sí se versionan. Consulta el README de la aplicación antes de importar datos o desplegar.
