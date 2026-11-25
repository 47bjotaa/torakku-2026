import { readdir, mkdir, copyFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
const root = path.resolve(import.meta.dirname, '../../ArchivosTorakkus/ot de taller por mes')
const publicRoot = path.resolve(import.meta.dirname, '../public/archivo-clientes')
const months = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE']
const records = []
async function walk(dir) {
  for (const file of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, file.name)
    if (file.isDirectory()) { await walk(full); continue }
    if (path.extname(file.name).toLowerCase() !== '.pdf') continue
    const relative = path.relative(root, full)
    const folders = relative.split(path.sep).slice(0, -1)
    const year = folders.join(' ').match(/\b20\d{2}\b/)?.[0] ?? (folders[0] === 'MES DE NOVIEMBRE' ? '2026' : 'Sin año')
    const month = months.findIndex(m => folders.some(folder => folder.toUpperCase().includes(m))) + 1
    const stem = path.basename(file.name, path.extname(file.name))
    const client = stem.replace(/(?:\s+|^)(?:PRESS|PRESUPUESTO|PRESU.PUESTO|PRES)(?:\s|\d).*$/i, '').replace(/^OT[_\s-]*\d+\s*/i, '').trim() || stem
    const dest = path.join(publicRoot, relative)
    await mkdir(path.dirname(dest), { recursive: true })
    await copyFile(full, dest)
    records.push({ id: relative.split(path.sep).join('/'), year, month, client, filename: file.name, url: '/archivo-clientes/' + relative.split(path.sep).map(encodeURIComponent).join('/') })
  }
}
await walk(root)
records.sort((a,b) => a.year.localeCompare(b.year) || a.month-b.month || a.filename.localeCompare(b.filename,'es'))
await mkdir(path.resolve(import.meta.dirname, '../src/data'), { recursive:true })
await writeFile(path.resolve(import.meta.dirname, '../src/data/client-archive.json'), JSON.stringify(records,null,2)+'\n')
console.log(`${records.length} documentos copiados e indexados. Sin año explícito: ${records.filter(r=>r.year==='Sin año').length}. Agosto 2025: ${records.filter(r=>r.year==='2025'&&r.month===8).length}.`)
