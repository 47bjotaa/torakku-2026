import assert from 'node:assert/strict'
import {readdir,readFile} from 'node:fs/promises'
import {publicProducts} from '../api/catalog.ts'
import {orderText} from '../src/public-site/order.ts'
const sample=[{id:'0',name:'Bomba',code:'17959',models:['Actros'],image:'',price:251924}]
const products=await publicProducts({url:'https://example.supabase.co',key:'public-test'},async()=>new Response(JSON.stringify(sample),{status:200}))
assert.deepEqual(Object.keys(products[0]).sort(),['id','name','code','models','image','price'].sort())
const text=orderText([{id:'0',quantity:2}],products,'Cliente ejemplo',{phone:'+56 9 1234 5678',email:'test@example.com'})
assert.ok(text.includes('503.848'));assert.ok(text.includes('confirmar compatibilidad'));assert.ok(text.includes('test@example.com'))
assert.throws(()=>orderText([{id:'missing',quantity:1}],products,'Cliente'));assert.throws(()=>orderText([{id:'0',quantity:-1}],products,'Cliente'))
const files=await readdir(new URL('../dist-public/',import.meta.url));assert.ok(files.includes('index.html'));assert.ok(!files.includes('archivo-clientes'));assert.ok(!files.includes('plantillas'));assert.ok(!files.includes('public.html'))
for(const file of await readdir(new URL('../dist-public/assets/',import.meta.url))){if(file.endsWith('.js')){const source=await readFile(new URL('../dist-public/assets/'+file,import.meta.url),'utf8');for(const privateValue of ['torakku-client-files','torakku-parts-draft','inventario/repuestosList.json','staff_members','base_cost'])assert.ok(!source.includes(privateValue))}}
const managementFiles=await readdir(new URL('../dist/',import.meta.url));assert.ok(!managementFiles.includes('archivo-clientes'))
console.log('Catálogo público y builds aislados verificados. Pedido y contactos correctos. Sin peticiones a datos reales ni envío de mensajes.')
