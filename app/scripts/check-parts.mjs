import assert from 'node:assert/strict'
import {calculatePrice,normalizeParts,validatePart} from '../src/partCalculations.ts'
import {createPartsWorkbook} from '../src/partsExcel.ts'
import ExcelJS from 'exceljs'
const sample={id:1,proveedor:'Proveedor',codigo:'00179',repuesto:'Bomba',cantidad:1,valorSinDescuento:182501,descuento:20,porcentajeGanancia:45,imagenUrl:'',modelosCompatibles:['Actros'],extra:'conservar'}
const c=calculatePrice(sample);assert.equal(Math.round(c.saleWithTax),251924);assert.equal(Math.round(c.profit),65700);assert.equal(normalizeParts([sample])[0].part.extra,'conservar');assert.throws(()=>validatePart({...sample,descuento:101}))
const workbook=await createPartsWorkbook([sample],'Modelo: Actros');const bytes=await workbook.xlsx.writeBuffer();const read=new ExcelJS.Workbook();await read.xlsx.load(bytes);const sheet=read.getWorksheet('Repuestos');assert.equal(sheet.getCell('B5').value,'00179');assert.equal(sheet.getCell('G5').value.formula,'E5*(1-F5)');assert.equal(sheet.getCell('K5').value.formula,'J5*1.19');assert.equal(Math.round(sheet.getCell('K5').value.result),251924);assert.equal(sheet.rowCount,5);assert.equal(sheet.autoFilter,'A4:L5')
console.log('Verificados cálculos y Excel con códigos, importes y fórmulas. Sin escrituras en bases externas.')
