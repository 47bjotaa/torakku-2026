import {readFile,readdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const root=new URL('../',import.meta.url),config=JSON.parse(await readFile(new URL('vercel.json',root),'utf8'))
const header=(source,key)=>config.headers.find(entry=>entry.source===source)?.headers.find(h=>h.key===key)?.value
assert.equal(header('/(.*)','X-Content-Type-Options'),'nosniff')
assert.equal(header('/gestion/:path*','Cache-Control'),'private, no-store')
for(const source of ['/','/gestion/:path*']){const csp=header(source,'Content-Security-Policy');assert.ok(csp.includes("script-src 'self';"));assert.ok(csp.includes("object-src 'none'"));assert.ok(csp.includes("frame-ancestors 'none'"))}
const decode=value=>value.replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&')
for(const filename of (await readdir(new URL('public/plantillas/',root))).filter(f=>f.endsWith('.html'))){
 const content=(await readFile(new URL('public/plantillas/'+filename,root),'utf8')).replace(/^\uFEFF/,'').replace(/\r\n/g,'\n'),csp=header('/plantillas/'+filename,'Content-Security-Policy')
 if(filename.includes(' '))assert.equal(header('/plantillas/'+encodeURIComponent(filename),'Content-Security-Policy'),csp,'Falta la cabecera para el nombre con espacios codificado')
 assert.ok(csp.includes(filename==='Ot.html'?"frame-ancestors 'self'":"frame-ancestors 'none'"));assert.ok(csp&&!csp.includes("script-src 'self' 'unsafe-inline'"));assert.ok(!content.includes('cdnjs.cloudflare.com'));assert.ok(content.includes('/vendor/html2pdf.bundle.min.js'))
 const scripts=[...content.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).filter(value=>value.trim())
 const handlers=[...content.matchAll(/\bon\w+\s*=\s*(["'])(.*?)\1/gis)].map(m=>decode(m[2]))
 for(const source of [...scripts,...handlers])assert.ok(csp.includes("'sha256-"+createHash('sha256').update(source).digest('base64')+"'"),'Falta actualizar un hash CSP: '+filename)
}
const report=await readFile(new URL('public/plantillas/informe tecnico.html',root),'utf8');assert.ok(report.includes('div.textContent = t.value'));assert.ok(!report.includes('div.innerHTML = t.value'))
console.log('Cabeceras verificadas: administración sin caché, scripts restringidos, hashes de cuatro plantillas y texto sin interpretar HTML.')
