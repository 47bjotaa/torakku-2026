export function chileDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone:'America/Santiago', year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(now)
  const part = (type: string) => parts.find(p => p.type === type)!.value
  return `${part('year')}-${part('month')}-${part('day')}`
}
export function archivePeriod(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Selecciona una fecha válida.')
  const parsed = new Date(`${date}T12:00:00Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0,10) !== date) throw new Error('Selecciona una fecha válida.')
  return { year:date.slice(0,4), month:Number(date.slice(5,7)) }
}
export function archiveYears(recordYears: string[], currentYear: string) {
  const first = Math.min(Number(currentYear), ...recordYears.map(Number).filter(Number.isFinite))
  return [...new Set([...recordYears, ...Array.from({length:Number(currentYear)-first+1},(_,i)=>String(first+i))])].sort((a,b)=>Number(b)-Number(a))
}
