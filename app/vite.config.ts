import react from '@vitejs/plugin-react'
import {defineConfig,loadEnv} from 'vite'
import tailwindcss from '@tailwindcss/vite'
import {rename,cp,mkdir} from 'node:fs/promises'
import path from 'node:path'
import {publicProducts} from './api/catalog.ts'
export default defineConfig(({mode})=>{
 const env=loadEnv(mode,process.cwd(),'')
 return {plugins:[react(),tailwindcss(),{
  name:'torakku-public-catalog',
  configureServer(server){server.middlewares.use('/api/catalog',async(req,res)=>{if(req.method!=='GET'){res.statusCode=405;res.end();return}res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');try{res.end(JSON.stringify(await publicProducts({url:env.VITE_SUPABASE_URL,key:env.VITE_SUPABASE_PUBLISHABLE_KEY})))}catch{res.statusCode=502;res.end(JSON.stringify({error:'No se pudo cargar el catálogo.'}))}})},
  async closeBundle(){if(mode==='public'){await rename(path.resolve('dist-public/public.html'),path.resolve('dist-public/index.html'))}else{await mkdir('dist',{recursive:true});for(const file of ['plantillas','repuestos','favicon.svg','icons.svg'])await cp(path.resolve('public',file),path.resolve('dist',file),{recursive:true})}}
 }],publicDir:false,build:mode==='public'?{outDir:'dist-public',rollupOptions:{input:path.resolve('public.html')}}:undefined}
})
