import react from '@vitejs/plugin-react'
import {defineConfig,loadEnv} from 'vite'
import tailwindcss from '@tailwindcss/vite'
import {cp,mkdir} from 'node:fs/promises'
import {readFileSync} from 'node:fs'
import path from 'node:path'
import {publicProducts} from './api/catalog.ts'
import {developmentPublicAssets} from './dev-public-assets.ts'
export default defineConfig(({mode})=>{
 const env=loadEnv(mode,process.cwd(),'')
 const headers=JSON.parse(readFileSync('vercel.json','utf8')).headers as {source:string;headers:{key:string;value:string}[]}[]
 return {plugins:[react(),tailwindcss(),{
  name:'torakku-catalog',
  configurePreviewServer(server){server.middlewares.use((req,res,next)=>{const pathname=decodeURIComponent(new URL(req.url??'/', 'http://localhost').pathname);for(const entry of headers){const base=entry.source.replace('/:path*','');const matches=entry.source==='/(.*)'||entry.source===pathname||(entry.source.endsWith('/:path*')&&(pathname===base||pathname.startsWith(base+'/')));if(matches)for(const header of entry.headers)res.setHeader(header.key,header.value)}next()})},
  configureServer(server){server.middlewares.use(developmentPublicAssets(server.config.root,headers));server.middlewares.use('/api/catalog',async(req,res)=>{if(req.method!=='GET'){res.statusCode=405;res.end();return}res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');try{res.end(JSON.stringify(await publicProducts({url:env.VITE_SUPABASE_URL,key:env.VITE_SUPABASE_PUBLISHABLE_KEY})))}catch{res.statusCode=502;res.end(JSON.stringify({error:'No se pudo cargar el catálogo.'}))}})},
  async closeBundle(){await mkdir('dist/vendor',{recursive:true});await cp('node_modules/html2pdf.js/dist/html2pdf.bundle.min.js','dist/vendor/html2pdf.bundle.min.js');for(const file of ['plantillas','repuestos','brand-star.svg','brand-emblem.css','favicon.svg','favicon-tk.png','favicon.ico','icons.svg','theme-init.js'])await cp(path.resolve('public',file),path.resolve('dist',file),{recursive:true})}
 }],publicDir:false}
})
