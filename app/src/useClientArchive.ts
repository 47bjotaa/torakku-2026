import { useEffect, useState } from 'react'
import initialArchive from './data/client-archive'
import { archivePeriod, chileDate } from './archiveDates'
type SavedFile = { id:string; year:string; month:number; client:string; filename:string; date:string; blob:Blob }
type ArchiveFile = (typeof initialArchive)[number]
function database():Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const request = indexedDB.open('torakku-client-files',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('files',{keyPath:'id'})
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(new Error('No se pudo abrir el archivo local.'))
  })
}
export function useClientArchive() {
  const [deletedIds,setDeletedIds]=useState<string[]>(()=>{try{const stored=JSON.parse(localStorage.getItem('torakku-archive-trash-v1')||'[]');return Array.isArray(stored)?stored.filter((id):id is string=>typeof id==='string'):[]}catch{return []}})
  const [files,setFiles]=useState<ArchiveFile[]>([])
  const [ready,setReady]=useState(false)
  const [error,setError]=useState('')
  const [currentDate,setCurrentDate]=useState(()=>chileDate())
  useEffect(()=>{
    const refresh=()=>setCurrentDate(chileDate())
    const timer=window.setInterval(refresh,30000)
    window.addEventListener('focus',refresh)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}
  },[])
  useEffect(()=>{
    let active=true
    const urls:string[]=[]
    database().then(db=>{
      const tx=db.transaction('files','readonly')
      const request=tx.objectStore('files').getAll()
      request.onsuccess=()=>{
        if(!active)return
        setFiles((request.result as SavedFile[]).map(file=>{const url=URL.createObjectURL(file.blob);urls.push(url);return {...file,url}}))
        setReady(true)
      }
      request.onerror=()=>{if(active)setError('No se pudieron recuperar los PDF guardados en este navegador.')}
      tx.oncomplete=()=>db.close()
    }).catch(e=>{if(active)setError(e.message)})
    return ()=>{active=false;urls.forEach(URL.revokeObjectURL)}
  },[])
  async function addFiles(incoming:File[],date:string,client:string) {
    if(!ready)throw new Error('El archivo local todavía no está disponible.')
    if(date!==chileDate())throw new Error('Solo puedes guardar documentos con la fecha de hoy en Chile.')
    const period=archivePeriod(date)
    if(!incoming.length)throw new Error('Selecciona al menos un PDF.')
    for(const file of incoming){
      if(file.size>25*1024*1024)throw new Error(`${file.name}: el máximo es 25 MB por archivo.`)
      const header=await file.slice(0,5).text()
      if(header!=='%PDF-')throw new Error(`${file.name} no es un PDF válido.`)
    }
    const saved:SavedFile[]=incoming.map(file=>({id:crypto.randomUUID(),...period,client:client.trim(),filename:file.name,date,blob:file}))
    const db=await database()
    try {
      await new Promise<void>((resolve,reject)=>{
        const tx=db.transaction('files','readwrite')
        saved.forEach(file=>tx.objectStore('files').put(file))
        tx.oncomplete=()=>resolve()
        tx.onerror=()=>reject(new Error('No se guardaron los archivos. Revisa el espacio disponible en el navegador.'))
        tx.onabort=()=>reject(new Error('Se canceló el guardado. Vuelve a intentarlo.'))
      })
      setFiles(previous=>[...previous,...saved.map(file=>({...file,url:URL.createObjectURL(file.blob)}))])
    }finally{db.close()}
    return period
  }
  const allFiles=[...initialArchive,...files]
  function setDeleted(id:string,deleted:boolean) {
    const next=deleted?[...new Set([...deletedIds,id])]:deletedIds.filter(existing=>existing!==id)
    try{localStorage.setItem('torakku-archive-trash-v1',JSON.stringify(next))}catch{throw new Error('No se pudo guardar el cambio en este navegador. Inténtalo nuevamente.')}
    setDeletedIds(next)
  }
  return {archive:allFiles.filter(file=>!deletedIds.includes(file.id)),trash:allFiles.filter(file=>deletedIds.includes(file.id)),moveToTrash:(id:string)=>setDeleted(id,true),restoreFile:(id:string)=>setDeleted(id,false),currentDate,ready,error,addFiles}
}


