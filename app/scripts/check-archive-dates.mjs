import assert from 'node:assert/strict'
import { chileDate,archivePeriod,archiveYears } from '../src/archiveDates.ts'
assert.equal(chileDate(new Date('2027-01-01T02:59:59Z')),'2026-12-31')
assert.equal(chileDate(new Date('2027-01-01T03:00:00Z')),'2027-01-01')
assert.deepEqual(archiveYears(['2025','2026'],'2026'),['2026','2025'])
assert.deepEqual(archiveYears(['2025','2026'],'2027'),['2027','2026','2025'])
assert.deepEqual(archiveYears(['2025','2026'],'2029'),['2029','2028','2027','2026','2025'])
assert.deepEqual(archivePeriod('2027-08-15'),{year:'2027',month:8})
assert.deepEqual(archivePeriod('2026-11-25'),{year:'2026',month:11})
assert.throws(()=>archivePeriod('2027-02-30'))
console.log('8 comprobaciones correctas: cambio de año en Chile, años conservados, clasificación y fecha inválida.')

