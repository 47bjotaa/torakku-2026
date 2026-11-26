import assert from 'node:assert/strict'
import {unzipSync,strFromU8} from 'fflate'
import {calculatePrice,normalizeParts,validatePart} from '../src/partCalculations.ts'
import {createPartsWorkbook} from '../src/partsExcel.ts'
const sample={id:1,proveedor:'Proveedor & taller',codigo:'00179',repuesto:'=HYPERLINK("https://example.com")',cantidad:1,valorSinDescuento:182501,descuento:20,porcentajeGanancia:45,imagenUrl:'',modelosCompatibles:['Actros'],extra:'conservar'}
const c=calculatePrice(sample);assert.equal(Math.round(c.saleWithTax),251924);assert.equal(Math.round(c.profit),65700);assert.equal(normalizeParts([sample])[0].part.extra,'conservar');assert.throws(()=>validatePart({...sample,descuento:101}))
const workbook=await createPartsWorkbook([sample],'Modelo: Actros'),bytes=await workbook.xlsx.writeBuffer(),zip=unzipSync(bytes),sheet=strFromU8(zip['xl/worksheets/sheet1.xml'])
assert.ok(sheet.includes('r="B5" s="3" t="inlineStr"><is><t xml:space="preserve">00179</t>'))
assert.ok(sheet.includes('<f>E5*(1-F5)</f>'));assert.ok(sheet.includes('<f>J5*1.19</f>'));assert.ok(sheet.includes('ref="A4:L5"'));assert.ok(sheet.includes('Proveedor &amp; taller'))
assert.ok(sheet.includes('=HYPERLINK(&quot;https://example.com&quot;)'));assert.equal((sheet.match(/<f>/g)||[]).length,5);assert.ok(!Object.keys(zip).some(k=>k.includes('externalLink')))
if(process.argv[2]){const {writeFile}=await import('node:fs/promises');await writeFile(process.argv[2],bytes)}
console.log('Excel verificado: ZIP válido, códigos como texto, IVA, fórmulas, estilos y texto sin inyección de fórmulas.')

for(const stock of [-1,1.5,2147483648])assert.throws(()=>validatePart({...sample,stock}));assert.equal(validatePart({...sample,stock:0}).stock,0);assert.equal(validatePart({...sample,stock:undefined}).stock,undefined);
