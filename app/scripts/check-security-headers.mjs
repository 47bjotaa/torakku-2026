import {readFile,readdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const root=new URL('../',import.meta.url),config=JSON.parse(await readFile(new URL('vercel.json',root),'utf8'))
const header=(source,key)=>config.headers.find(entry=>entry.source===source)?.headers.find(h=>h.key===key)?.value
assert.equal(header('/(.*)','X-Content-Type-Options'),'nosniff')
assert.equal(header('/gestion/:path*','Cache-Control'),'private, no-store')
for(const source of ['/','/gestion/:path*']){const csp=header(source,'Content-Security-Policy');assert.ok(csp.includes("script-src 'self';"));assert.ok(csp.includes("object-src 'none'"));assert.ok(csp.includes("frame-ancestors 'none'"))}
for(const filename of (await readdir(new URL('public/plantillas/',root))).filter(f=>f.endsWith('.html'))){
 const content=(await readFile(new URL('public/plantillas/'+filename,root),'utf8')).replace(/^\uFEFF/,'').replace(/\r\n/g,'\n'),csp=header('/plantillas/'+filename,'Content-Security-Policy')
 if(filename.includes(' '))assert.equal(header('/plantillas/'+encodeURIComponent(filename),'Content-Security-Policy'),csp,'Falta la cabecera para el nombre con espacios codificado')
 assert.ok(csp.includes("frame-ancestors 'none'"));assert.ok(csp&&!csp.includes("script-src 'self' 'unsafe-inline'"));assert.ok(!content.includes('cdnjs.cloudflare.com'));assert.ok(content.includes('/vendor/html2pdf.bundle.min.js'))
 assert.ok(!/<script(?![^>]*src=)[^>]*>\s*\S/.test(content),'No deben quedar scripts inline')
 assert.ok(!/\bon(?:input|click)\s*=/.test(content),'No deben quedar manejadores inline')
 for(const match of content.matchAll(/<script src="(\/plantillas\/[^"?]+)\?v=([a-f0-9]+)"/g)){
  const script=(await readFile(new URL('public'+match[1],root),'utf8')).replace(/\r\n/g,'\n')
  assert.equal(createHash('sha256').update(script).digest('hex').slice(0,12),match[2],'Actualizar versión del script '+filename)
 }
}
const report=await readFile(new URL('public/plantillas/informe-tecnico.js',root),'utf8');assert.ok(report.includes('div.textContent = t.value'));assert.ok(!report.includes('div.innerHTML = t.value'))
console.log('Cabeceras verificadas: administración sin caché, scripts restringidos, scripts externos versionados de cuatro plantillas y texto sin interpretar HTML.')
