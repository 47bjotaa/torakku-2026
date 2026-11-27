import {readFileSync,readdirSync} from 'node:fs'
import path from 'node:path'
import type {IncomingMessage,ServerResponse} from 'node:http'

type HeaderRule={source:string;headers:{key:string;value:string}[]}
export function developmentPublicAssets(root:string,headers:HeaderRule[]){
 const assets=new Map<string,{file:string;type:string}>()
 const add=(url:string,file:string,type:string)=>assets.set(url,{file:path.resolve(root,file),type})
 for(const name of ['Ot.html','OT para Imprimir.html','informe tecnico.html','peritaje_tecnico.html','cotizacion_torakku.html'])add('/plantillas/'+name,'public/plantillas/'+name,'text/html; charset=utf-8')
 for(const name of ['template-state.js','template-common.js','orden-trabajo.js','orden-imprimir.js','informe-tecnico.js','peritaje-tecnico.js','cotizacion.js'])add('/plantillas/'+name,'public/plantillas/'+name,'text/javascript; charset=utf-8')
 for(const name of readdirSync(path.resolve(root,'public/repuestos'))){
  if(/\.(png|jpe?g|webp)$/i.test(name))add('/repuestos/'+name,'public/repuestos/'+name,/\.png$/i.test(name)?'image/png':/\.webp$/i.test(name)?'image/webp':'image/jpeg')
 }
 for(const name of ['favicon.svg','icons.svg','brand-star.svg'])add('/'+name,'public/'+name,'image/svg+xml')
 add('/favicon-tk.png','public/favicon-tk.png','image/png')
 add('/favicon.ico','public/favicon.ico','image/x-icon')
 add('/brand-emblem.css','public/brand-emblem.css','text/css; charset=utf-8')
 add('/theme-init.js','public/theme-init.js','text/javascript; charset=utf-8')
 add('/vendor/html2pdf.bundle.min.js','node_modules/html2pdf.js/dist/html2pdf.bundle.min.js','text/javascript; charset=utf-8')
 return (req:IncomingMessage,res:ServerResponse,next:()=>void)=>{
  let pathname:string
  try{pathname=decodeURIComponent(new URL(req.url??'/','http://localhost').pathname)}catch{res.statusCode=400;res.end('Ruta inválida');return}
  const asset=assets.get(pathname)
  if(!asset){
   if(['/plantillas/','/repuestos/','/vendor/','/archivo-clientes/','/public/archivo-clientes/'].some(prefix=>pathname.startsWith(prefix))){res.statusCode=404;res.end('Archivo no disponible');return}
   next();return
  }
  if(req.method!=='GET'&&req.method!=='HEAD'){res.statusCode=405;res.setHeader('Allow','GET, HEAD');res.end();return}
  try{
   const content=readFileSync(asset.file)
   res.setHeader('Content-Type',asset.type);res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff')
   if(pathname.startsWith('/plantillas/'))for(const rule of headers)if(rule.source===pathname)for(const header of rule.headers)res.setHeader(header.key,header.value)
   res.end(req.method==='HEAD'?undefined:content)
  }catch{res.statusCode=404;res.end('Archivo no disponible')}
 }
}
