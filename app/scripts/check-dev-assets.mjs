import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
const root=fileURLToPath(new URL('../',import.meta.url));process.chdir(root)
const server=await createServer({root,configFile:path.join(root,'vite.config.ts'),server:{host:'127.0.0.1',port:0,strictPort:true}})
try{
 await server.listen()
 const base=`http://127.0.0.1:${server.httpServer.address().port}`
 for(const name of ['Ot.html','OT para Imprimir.html','informe tecnico.html','peritaje_tecnico.html','cotizacion_torakku.html']){
  const response=await fetch(base+'/plantillas/'+encodeURIComponent(name));assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/text\/html/);assert.match(response.headers.get('content-security-policy'),/script-src 'self'/)
  const content=await response.text();assert.ok(content.includes('id="download-btn"'));assert.ok(!content.includes('/src/main.tsx'));assert.ok(content.includes('/vendor/html2pdf.bundle.min.js'))
 }
 for(const url of ['/vendor/html2pdf.bundle.min.js','/theme-init.js']){const response=await fetch(base+url);assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/javascript/)}
 const image=await fetch(base+'/repuestos/producto-1.png');assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/png')
 assert.equal((await fetch(base+'/plantillas/Ot.html',{method:'HEAD'})).status,200)
 assert.equal((await fetch(base+'/plantillas/Ot.html',{method:'POST'})).status,405)
 for(const url of ['/plantillas/no-existe.html','/archivo-clientes/privado.pdf','/public/archivo-clientes/privado.pdf'])assert.equal((await fetch(base+url)).status,404)
 console.log('Desarrollo local: cinco plantillas HTML, motor PDF e imágenes autorizadas; rutas privadas no servidas.')
}finally{await server.close()}
