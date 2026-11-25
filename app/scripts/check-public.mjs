import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import {publicProducts} from '../api/catalog.ts'
import {orderText} from '../src/public-site/order.ts'
const sample=[{id:1,proveedor:'Privado',codigo:'17959',repuesto:'Bomba',valorSinDescuento:182501,descuento:20,porcentajeGanancia:45,imagenUrl:'https://example.com/bomba.png',modelosCompatibles:['Actros']}]
const products=await publicProducts(async()=>new Response(JSON.stringify(sample),{status:200}))
assert.deepEqual(Object.keys(products[0]).sort(),['id','name','code','models','image','price'].sort())
assert.equal(products[0].price,251924)
assert.ok(!JSON.stringify(products).includes('Privado'))
const text=orderText([{id:'0',quantity:2}],products,'Cliente ejemplo')
assert.ok(text.includes('503.848'))
assert.ok(text.includes('confirmar compatibilidad'))
assert.throws(()=>orderText([{id:'missing',quantity:1}],products,'Cliente'))
assert.throws(()=>orderText([{id:'0',quantity:-1}],products,'Cliente'))
const files=await readdir(new URL('../dist-public/',import.meta.url))
assert.ok(files.includes('index.html'))
assert.ok(!files.includes('archivo-clientes'))
assert.ok(!files.includes('plantillas'))
assert.ok(!files.includes('public.html'))
for(const file of await readdir(new URL('../dist-public/assets/',import.meta.url))){if(file.endsWith('.js')){const source=await readFile(new URL('../dist-public/assets/'+file,import.meta.url),'utf8');assert.ok(!source.includes('torakku-client-files'));assert.ok(!source.includes('torakku-parts-draft'));assert.ok(!source.includes('inventario/repuestosList.json'))}}
const live=await publicProducts();assert.equal(live.length,56)
console.log('Catálogo público: 56 productos. Comprobados precio, pedido, cantidades inválidas, campos públicos y compilación sin documentos ni gestión. Ninguna escritura ni envío a WhatsApp.')
