import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {siteSurface} from '../src/siteRoutes.ts'
assert.equal(siteSurface('/'),'public')
for(const path of ['/gestion','/gestion/','/gestion/repuestos'])assert.equal(siteSurface(path),'management')
for(const path of ['/gestion-otro','/gestionmal','/otra'])assert.equal(siteSurface(path),'not-found')
const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'))
assert.equal(config.trailingSlash,false)
assert.ok(config.rewrites.some(r=>r.source==='/gestion'&&r.destination==='/index.html'))
assert.ok(config.rewrites.some(r=>r.source==='/gestion/:path*'&&r.destination==='/index.html'))
assert.ok(!config.rewrites.some(r=>r.source.includes('api')))
const publicSource=await readFile(new URL('../src/public-site/PublicCatalog.tsx',import.meta.url),'utf8');assert.ok(publicSource.includes('href="/gestion"'));assert.ok(!publicSource.includes('gestion.torakku.cl'))
const entry=await readFile(new URL('../src/ManagementEntry.tsx',import.meta.url),'utf8');assert.ok(entry.includes('<ManagementGate>'));assert.ok(entry.includes('lazy(()=>import(\'./App\'))'))
const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');assert.ok(html.includes('Repuestos Mercedes-Benz'));const files=await readdir(new URL('../dist/assets/',import.meta.url));assert.ok(files.some(f=>/^ManagementEntry-.*\.js$/.test(f)));assert.ok(files.some(f=>/^Entry-.*\.js$/.test(f)))
console.log('Rutas verificadas: catálogo /, gestión /gestion y subrutas, enlace relativo, acceso protegido y una sola compilación.')
