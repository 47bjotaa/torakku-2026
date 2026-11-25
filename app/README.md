# Torakku 2026

Aplicación de gestión y catálogo público con React, TypeScript, Vite y Tailwind CSS.

## Desarrollo local

Ejecutar `npm install` y `npm run dev` desde esta carpeta.

- Gestión y catálogo interno: http://localhost:5173/
- Catálogo público: http://localhost:5173/public.html
- Datos públicos: `/api/catalog` (middleware de Vite en desarrollo, función de Vercel en producción).

El catálogo interno conserva su implementación. El catálogo público es una entrada independiente. Las cotizaciones públicas abren WhatsApp con el pedido; el visitante confirma el envío allí. No hay pasarela de pago, reserva de existencias ni confirmación automática de venta.

## Compilaciones y dominios

Configurar dos proyectos Vercel con la misma carpeta raíz `app`:

| Proyecto | Comando de compilación | Directorio de salida | Dominio previsto |
| --- | --- | --- | --- |
| Catálogo público | `npm run build:public` | `dist-public` | `torakku.cl`, opcionalmente `www.torakku.cl` |
| Gestión | `npm run build` | `dist` | `gestion.torakku.cl` |

El build público desactiva `publicDir`: no copia las plantillas ni los documentos de clientes y no importa la aplicación de gestión. La función `/api/catalog` responde solo con nombre, código, modelos, imagen y precio final. Los costos y proveedores no forman parte de esa respuesta. La fuente Firebase existente sigue pendiente de revisión de permisos para producción.

La compra del dominio no configura estos proyectos ni DNS automáticamente. Cuando el dominio esté disponible, agregarlo al proyecto correspondiente en Vercel y copiar exactamente los registros DNS que Vercel indique al proveedor DNS que se utilice. Verificar HTTPS de ambas direcciones.

No se ha publicado ni cambiado el catálogo online existente. La gestión todavía necesita autenticación y permisos antes de publicarse con información real. Sus archivos nuevos, papelera y borradores continúan guardándose en el navegador; falta el almacenamiento compartido de Supabase.

## Verificación

- `npm run build`
- `npm run build:public`
- `node scripts/check-archive-dates.mjs`
- `node scripts/check-parts.mjs` (lectura real y escrituras simuladas)
- `node scripts/check-public.mjs` (después de compilar público; lectura real, sin enviar mensajes)

`node scripts/import-client-archive.mjs` vuelve a copiar e indexar las carpetas de documentos existentes sin modificar sus originales.
