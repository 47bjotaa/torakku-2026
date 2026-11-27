import assert from 'node:assert/strict'
import {unzipSync,strFromU8} from 'fflate'
import {calculatePrice,inventoryQuantities,normalizeParts,validatePart} from '../src/partCalculations.ts'
import {createPartsWorkbook} from '../src/partsExcel.ts'
const sample={id:1,proveedor:'Proveedor & taller',codigo:'00179',repuesto:'=HYPERLINK("https://example.com")',cantidad:1,valorSinDescuento:182501,descuento:20,porcentajeGanancia:45,imagenUrl:'',modelosCompatibles:['Actros'],extra:'conservar',cantidadTotal:10,stock:8}
const c=calculatePrice(sample);assert.equal(Math.round(c.saleWithTax),251924);assert.equal(Math.round(c.profit),65700);assert.equal(normalizeParts([sample])[0].part.extra,'conservar');assert.throws(()=>validatePart({...sample,descuento:101}))
const workbook=await createPartsWorkbook([sample],'Modelo: Actros'),bytes=await workbook.xlsx.writeBuffer(),zip=unzipSync(bytes),sheet=strFromU8(zip['xl/worksheets/sheet1.xml'])
assert.ok(sheet.includes('r="B5" s="3" t="inlineStr"><is><t xml:space="preserve">00179</t>'))
assert.ok(sheet.includes('<f>E5*(1-F5)</f>'));assert.ok(sheet.includes('<f>J5*1.19</f>'));assert.ok(sheet.includes('ref="A4:O5"'));assert.ok(sheet.includes('Proveedor &amp; taller'))
assert.ok(sheet.includes('=HYPERLINK(&quot;https://example.com&quot;)'));assert.equal((sheet.match(/<f>/g)||[]).length,6);assert.ok(!Object.keys(zip).some(k=>k.includes('externalLink')))
if(process.argv[2]){const {writeFile}=await import('node:fs/promises');await writeFile(process.argv[2],bytes)}
console.log('Excel verificado: ZIP válido, códigos como texto, IVA, fórmulas, estilos y texto sin inyección de fórmulas.')

for(const stock of [-1,1.5,2147483648])assert.throws(()=>validatePart({...sample,stock}));assert.equal(validatePart({...sample,stock:0}).stock,0);assert.equal(validatePart({...sample,stock:undefined}).stock,undefined);

assert.deepEqual(inventoryQuantities(sample),{total:10,current:8,replenishment:2});assert.equal(inventoryQuantities({...sample,stock:12}).replenishment,0);assert.equal(inventoryQuantities({...sample,stock:0}).replenishment,10);assert.equal(inventoryQuantities({...sample,cantidadTotal:undefined}).replenishment,undefined)
for(const quantity of [-1,1.5,2147483648])assert.throws(()=>validatePart({...sample,cantidadTotal:quantity}))
for(const label of ['Cantidad total','Cantidad actual','Reposición'])assert.ok(sheet.includes(label))
assert.ok(sheet.includes('r="M5" s="3"><v>10</v>'));assert.ok(sheet.includes('r="N5" s="3"><v>8</v>'));assert.ok(sheet.includes('MAX(0,M5-N5)'));assert.ok(sheet.includes('<v>2</v>'))
const blankBook=await createPartsWorkbook([{...sample,cantidadTotal:undefined,stock:undefined}],'Todos'),blankZip=unzipSync(await blankBook.xlsx.writeBuffer()),blankSheet=strFromU8(blankZip['xl/worksheets/sheet1.xml']);assert.ok(blankSheet.includes('r="O5" s="3" t="str"'));assert.ok(!blankSheet.includes('undefined'))
