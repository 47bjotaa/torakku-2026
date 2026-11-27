import {useEffect,useRef,useState} from 'react'
import {supabase} from './lib/supabase'
import {archivePeriod,chileDate} from './archiveDates'
import type {TemplateKey} from './documentTemplates'
type CloudDocument={created_at?:string;template_key?:TemplateKey;id:string;customer_name:string;customer_id:number|null;filename:string;storage_path:string;document_date:string;deleted_at:string|null}
type ArchiveFile={createdAt?:string;date:string;templateKey?:TemplateKey;id:string;year:string;month:number;client:string;customerId?:number;filename:string;url:string;path:string;deleted:boolean}
type Uploaded={id:string;customer_name:string;customer_id?:number;filename:string;storage_path:string;document_date:string}
export function useClientArchive(){
 const[files,setFiles]=useState<ArchiveFile[]>([]),[ready,setReady]=useState(false),[error,setError]=useState(''),[currentDate,setCurrentDate]=useState(chileDate),[pendingPurges,setPendingPurges]=useState(0)
 const pending=useRef<{key:string;rows:Uploaded[];uploaded:Set<string>}|null>(null),writing=useRef(false),generation=useRef(0)
 const signedCache=useRef<{key:string;urls:Record<string,string>;at:number}>({key:"",urls:{},at:0})
 async function refresh(){
  if(!supabase)throw new Error('Falta configurar Supabase.')
  const current=++generation.current,rows:CloudDocument[]=[]
  for(let offset=0;;offset+=500){const result=await supabase.from('documents').select('*').order('id').range(offset,offset+499);if(result.error)throw new Error('No se pudieron cargar los documentos.');rows.push(...result.data as CloudDocument[]);if(result.data.length<500)break}
  const key=JSON.stringify(rows.map(r=>r.storage_path)),reuse=signedCache.current.key===key&&Date.now()-signedCache.current.at<1200000
  const urls:Record<string,string>=reuse?signedCache.current.urls:{}
  for(let offset=0;!reuse&&offset<rows.length;offset+=100){const signed=await supabase.storage.from('client-documents').createSignedUrls(rows.slice(offset,offset+100).map(r=>r.storage_path),3600);if(signed.error)throw new Error('No se pudieron abrir los documentos privados.');for(const entry of signed.data??[])if(entry.path&&entry.signedUrl)urls[entry.path]=entry.signedUrl}
  const jobs=await supabase.from('document_purge_jobs').select('id',{count:'exact',head:true})
  if(jobs.error)throw new Error('Falta aplicar la actualización de seguridad en Supabase.')
  if(current!==generation.current)return
  signedCache.current={key,urls,at:reuse?signedCache.current.at:Date.now()};setPendingPurges(jobs.count??0);setFiles(rows.map(r=>({id:r.id,date:r.document_date,createdAt:r.created_at,templateKey:r.template_key,...archivePeriod(r.document_date),client:r.customer_name,customerId:r.customer_id??undefined,filename:r.filename,url:urls[r.storage_path]??'',path:r.storage_path,deleted:Boolean(r.deleted_at)})));setReady(true);setError('')
 }
 useEffect(()=>{let active=true;const update=()=>{setCurrentDate(chileDate());if(!writing.current)void refresh().catch(e=>{if(active)setError(e.message)})};update();const timer=window.setInterval(update,30000);window.addEventListener('focus',update);return()=>{active=false;generation.current++;window.clearInterval(timer);window.removeEventListener('focus',update)}},[])
 async function addFiles(incoming:File[],date:string,client:string,customerId?:number,templateKey?:TemplateKey){
  if(!supabase||!ready||writing.current)throw new Error('Espera a que el archivo está disponible.')
  if(date!==chileDate())throw new Error('Solo se permite la fecha actual de Chile.')
  if(!client.trim()||client.trim().length>180||!incoming.length||incoming.length>30)throw new Error('Indica el cliente y selecciona hasta 30 PDF.')
  for(const file of incoming){if(file.name.length>255||file.size>25*1024*1024)throw new Error(file.name+': el máximo es 25 MB y 255 caracteres.');if(await file.slice(0,5).text()!=='%PDF-')throw new Error(file.name+' no es un PDF válido.')}
  writing.current=true;generation.current++
  const period=archivePeriod(date),key=JSON.stringify([date,client.trim(),customerId,templateKey,incoming.map(f=>[f.name,f.size,f.lastModified])])
  if(pending.current?.key!==key)pending.current={key,uploaded:new Set(),rows:incoming.map(file=>{const id=crypto.randomUUID();return {id,customer_id:customerId,customer_name:client.trim(),filename:file.name,storage_path:period.year+'/'+String(period.month).padStart(2,'0')+'/'+id+'.pdf',document_date:date}})}
  try{
   for(let i=0;i<incoming.length;i++){
    const file=incoming[i],row=pending.current.rows[i]
    if(pending.current.uploaded.has(row.id))continue
    const result=await supabase.storage.from('client-documents').upload(row.storage_path,file,{contentType:'application/pdf',upsert:false})
    if(result.error){
     const existing=await supabase.storage.from('client-documents').download(row.storage_path)
     if(existing.error||!existing.data||existing.data.size!==file.size)throw new Error('No se pudo confirmar la subida de '+file.name+'. Intenta nuevamente.')
     const original=await crypto.subtle.digest('SHA-256',await file.arrayBuffer()),stored=await crypto.subtle.digest('SHA-256',await existing.data.arrayBuffer())
     if(new Uint8Array(original).some((value,index)=>value!==new Uint8Array(stored)[index]))throw new Error('El archivo subido no coincide. No se registró el documento.')
    }
    pending.current.uploaded.add(row.id)
   }
   if(templateKey&&pending.current.rows.length!==1)throw new Error('Guarda un documento a la vez.')
   const result=templateKey?await supabase.rpc('register_generated_document',{p_document:pending.current.rows[0],p_template_key:templateKey}):await supabase.rpc('register_documents',{p_documents:pending.current.rows})
   // No borrar objetos ante respuestas ambiguas: la transacción pudo confirmarse.
   if(result.error)throw new Error(result.error.code==='PGRST202'?'Falta aplicar la actualización de documentos generados en Supabase.':'No se pudo confirmar el registro de los PDF. Reintenta sin cerrar esta ventana; no se duplicarán.')
   pending.current=null
   try{await refresh()}catch{setError('Documentos guardados. Actualiza para verlos.')}
   return period
  }finally{writing.current=false}
 }
 async function assignGenerated(id:string,customerId:number){
  if(!supabase||writing.current)throw new Error('Espera a que termine el guardado anterior.')
  const doc=files.find(file=>file.id===id&&!file.deleted&&file.templateKey)
  if(!doc)throw new Error('Documento no disponible.')
  writing.current=true;generation.current++
  try{const result=await supabase.rpc('assign_generated_document',{p_id:id,p_customer_id:customerId,p_expected_customer_id:doc.customerId??null});if(result.error)throw new Error(result.error.message.includes('cambió')?result.error.message:'No se pudo asignar el documento. Revisa la actualización de Supabase.');await refresh()}finally{writing.current=false}
 }
 async function setDeleted(id:string,deleted:boolean){
  if(!supabase||writing.current)throw new Error('Espera a que termine la operación anterior.')
  writing.current=true;generation.current++
  try{const result=await supabase.from('documents').update({deleted_at:deleted?new Date().toISOString():null}).eq('id',id).select('id').single();if(result.error)throw new Error('El documento cambió o no se pudo actualizar. Actualiza el archivo.');setFiles(previous=>previous.map(file=>file.id===id?{...file,deleted}:file))}finally{writing.current=false}
 }
 async function emptyTrash(){
  if(!supabase||!ready||writing.current)throw new Error('El archivo no está disponible.')
  writing.current=true;generation.current++
  try{
   const queued=await supabase.rpc('queue_document_purge',{p_ids:files.filter(f=>f.deleted).map(f=>f.id)})
   if(queued.error)throw new Error('La papelera cambió o no se pudo preparar el vaciado. Actualiza antes de reintentar.')
   const jobs=(queued.data??[]) as {id:string;storage_path:string}[]
   setFiles(previous=>previous.filter(file=>!jobs.some(job=>job.id===file.id)));setPendingPurges(jobs.length)
   for(let offset=0;offset<jobs.length;offset+=100){const batch=jobs.slice(offset,offset+100);const removed=await supabase.storage.from('client-documents').remove(batch.map(j=>j.storage_path));if(removed.error)throw new Error('El vaciado quedó pendiente. Pulsa Vaciar papelera para completarlo.');const completed=await supabase.rpc('complete_document_purge',{p_ids:batch.map(j=>j.id)});if(completed.error)throw new Error('Hay borrados pendientes de confirmar. Puedes reintentar de forma segura.');setPendingPurges(previous=>Math.max(0,previous-batch.length))}
   try{await refresh()}catch{setError('Papelera vaciada. Actualiza el archivo.')}
  }finally{writing.current=false}
 }
 return {assignGenerated,generated:files.filter(file=>!file.deleted&&file.templateKey),emptyTrash,pendingPurges,archive:files.filter(file=>!file.deleted&&(!file.templateKey||file.customerId)),trash:files.filter(file=>file.deleted),moveToTrash:(id:string)=>setDeleted(id,true),restoreFile:(id:string)=>setDeleted(id,false),currentDate,ready,error,addFiles}
}
