# Torakku 2026

Sistema de gestión y catálogo público de Torakku, desarrollado con React, TypeScript, Vite y Tailwind CSS.

El código está en [`app`](app). Consulta las [instrucciones de desarrollo y Vercel](app/README.md).

## Arranque local

```powershell
cd app
npm ci
npm run dev
```

- Gestión: `http://localhost:5173/`
- Catálogo público: `http://localhost:5173/public.html`

## Vercel

Crear dos proyectos con Root Directory `app`:

| Sitio | Build Command | Output Directory | Dominio previsto |
| --- | --- | --- | --- |
| Catálogo público | `npm run build:public` | `dist-public` | `torakku.cl` |
| Gestión | `npm run build` | `dist` | `gestion.torakku.cl` |

Los dominios y el despliegue se configuran por separado. La gestión requiere autenticación y permisos antes de publicarse con datos reales.

## Documentos de clientes

Los PDF y su índice con nombres de clientes se excluyen del repositorio. El proyecto compila con un archivo de clientes vacío si el índice local no está presente. Las plantillas vacías sí se conservan.

Para generar el archivo local cuando se dispone de la carpeta original, ejecutar `node app/scripts/import-client-archive.mjs` desde la raíz del repositorio. Esto no modifica los originales.
