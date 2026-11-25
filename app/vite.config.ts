import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { rename } from 'node:fs/promises'
import path from 'node:path'
import { publicProducts } from './api/catalog.ts'
export default defineConfig(({mode})=>({
 plugins:[react(),tailwindcss(),{
  name:'torakku-public-catalog',
  configureServer(server){server.middlewares.use('/api/catalog',async(req,res)=>{if(req.method!=='GET'){res.statusCode=405;res.end();return}res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');try{res.end(JSON.stringify(await publicProducts()))}catch{res.statusCode=502;res.end(JSON.stringify({error:'No se pudo cargar el catálogo.'}))}})},
  async closeBundle(){if(mode==='public')await rename(path.resolve('dist-public/public.html'),path.resolve('dist-public/index.html'))}
 }],
 publicDir:mode==='public'?false:'public',
 build:mode==='public'?{outDir:'dist-public',rollupOptions:{input:path.resolve('public.html')}}:undefined
}))

