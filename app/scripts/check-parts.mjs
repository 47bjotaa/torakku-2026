import assert from 'node:assert/strict'
import { calculatePrice, normalizeParts, validatePart, loadParts, publishParts } from '../src/partsData.ts'
const sample={id:1,proveedor:'JORMAT',codigo:'17959',repuesto:'Bomba',cantidad:1,valorSinDescuento:'182501',descuento:'20',porcentajeGanancia:'45',imagenUrl:'',modelosCompatibles:['Actros'],extra:'preservar'}
const c=calculatePrice(sample)
assert.equal(Math.round(c.netCost),146001)
assert.equal(Math.round(c.netSale),211701)
assert.equal(Math.round(c.saleWithTax),251924)
assert.equal(Math.round(c.profit),65700)
assert.equal(normalizeParts([sample])[0].part.extra,'preservar')
assert.throws(()=>validatePart({...sample,descuento:101}))
assert.throws(()=>normalizeParts([{foo:'bar'}]))
let sent
await publishParts([sample],'"v1"',async (url,options)=>{sent={url,options};return new Response('null',{status:200,headers:{etag:'"v2"'}})})
assert.equal(sent.options.headers['if-match'],'"v1"')
assert.equal(JSON.parse(sent.options.body)[0].extra,'preservar')
await assert.rejects(()=>publishParts([sample],'"old"',async()=>new Response('',{status:412})),/cambió/)
await assert.rejects(()=>publishParts([sample],'"v1"',async()=>new Response('',{status:403})),/No se pudieron publicar/)
await assert.rejects(()=>publishParts([],'"v1"'),/vacío/)
const live=await loadParts()
assert.equal(live.rows.length,56)
assert.ok(live.etag)
for(const row of live.rows){const result=calculatePrice(row.part);assert.ok(Number.isFinite(result.saleWithTax));assert.ok(result.saleWithTax>=0)}
console.log('Verificados cálculos originales, importación, campos conservados y conflictos de publicación con solicitudes simuladas. Lectura real: '+live.rows.length+' repuestos. Cero escrituras reales.')
