import {supabase} from './lib/supabase'
import {emptyWorkspace,type Workspace,type DocumentLink} from './clientWorkspace'
import type {ArchiveFile} from './useClientArchive'
import type {TemplateKey} from './documentTemplates'
import type {EditableDocument,TemplateFormData} from './templateDraft'
import {chileDate} from './archiveDates'

export const localWorkspaceMode=import.meta.env.DEV&&import.meta.env.VITE_SHARED_CLIENTS!=='1'
const pendingWrites=new Map<string,string>()
const pendingFiles=new WeakMap<File,{id:string;path:string;uploaded:boolean}>()
const retryFiles=new Map<string,{id:string;path:string;uploaded:boolean}>()
const message=(error:{message?:string;code?:string}|null)=>error?.code==='PGRST202'?'Falta aplicar la actualización de fichas compartidas en Supabase.':error?.message?.includes('cambió')||error?.message?.includes('pertenece')||error?.message?.includes('repetid')?error.message:'No se pudo confirmar el guardado. Reintenta sin cerrar la ventana.'
const cleanLink=(link:DocumentLink)=>({groupKey:link.groupKey,vehicleId:link.vehicleId??null,billingId:link.billingId??null})
export async function readSharedWorkspace():Promise<Workspace>{
 if(!supabase)throw new Error('Falta configurar Supabase.')
 const result=await supabase.rpc('get_client_workspace')
 if(result.error)throw new Error(message(result.error))
 const row=result.data
 if(!row||!Number.isSafeInteger(row.revision)||!row.payload||!Array.isArray(row.payload.vehicles)||!Array.isArray(row.payload.deletedGroups)||typeof row.payload.links!=='object'||row.payload.links===null)throw new Error('No se pudo leer la ficha compartida.')
 return {...emptyWorkspace(),revision:row.revision,vehicles:row.payload.vehicles,deletedGroups:row.payload.deletedGroups,links:row.payload.links}
}
export async function writeSharedWorkspace(previous:Workspace,next:Workspace,documents:ArchiveFile[]){
 if(!supabase)throw new Error('Falta configurar Supabase.')
 const links=Object.fromEntries(Object.entries(next.links).map(([id,link])=>[id,cleanLink(link)])),expected:Record<string,unknown>={}
 for(const [id,link] of Object.entries(next.links))if(JSON.stringify(previous.links[id])!==JSON.stringify(link)){const file=documents.find(d=>d.id===id);if(!file)throw new Error('Actualiza antes de asignar el documento.');expected[id]={customerId:file.customerId??null,revision:file.revision}}
 const payload={vehicles:next.vehicles,links,deletedGroups:next.deletedGroups??[]}
 const customers=next.customers.map(c=>({id:c.id,name:c.name,rut:c.rut,phone:c.phone,plate:c.plate}))
 const key=JSON.stringify([payload,customers,expected]);let requestId=pendingWrites.get(key)
 if(!requestId){requestId=crypto.randomUUID();pendingWrites.set(key,requestId)}
 const result=await supabase.rpc('save_client_workspace',{p_expected_revision:previous.revision,p_payload:payload,p_customers:customers,p_document_versions:expected,p_request_id:requestId})
 if(result.error)throw new Error(message(result.error))
 const saved=await readSharedWorkspace();pendingWrites.delete(key)
 return saved
}
export async function saveSharedDocument(file:File,workspaceRevision:number,key?:TemplateKey,form?:TemplateFormData,editing?:EditableDocument,link?:DocumentLink){
 if(!supabase)throw new Error('Falta configurar Supabase.')
 if(file.size>25*1024*1024||file.name.length>255||await file.slice(0,5).text()!=='%PDF-')throw new Error('Selecciona un PDF válido de hasta 25 MB.')
 const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer()),hash=[...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('')
 const retryKey=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([hash,file.name,key,editing,link?cleanLink(link):null,form]))))].map(v=>v.toString(16).padStart(2,'0')).join('')
 let pending=pendingFiles.get(file)??retryFiles.get(retryKey)
 if(!pending){const id=crypto.randomUUID();pending={id,path:chileDate().slice(0,7).replace('-','/')+'/'+id+'.pdf',uploaded:false};pendingFiles.set(file,pending);retryFiles.set(retryKey,pending)}
 if(!pending.uploaded){
  const upload=await supabase.storage.from('client-documents').upload(pending.path,file,{contentType:'application/pdf',upsert:false})
  if(upload.error){const existing=await supabase.storage.from('client-documents').download(pending.path);if(existing.error||!existing.data||existing.data.size!==file.size)throw new Error('No se pudo confirmar la subida. Reintenta sin cerrar la ventana.');const original=await crypto.subtle.digest('SHA-256',await file.arrayBuffer()),stored=await crypto.subtle.digest('SHA-256',await existing.data.arrayBuffer());if(new Uint8Array(original).some((v,i)=>v!==new Uint8Array(stored)[i]))throw new Error('El PDF guardado no coincide con el original.')}
  pending.uploaded=true
 }
 const result=await supabase.rpc('save_workspace_document',{p_document:{id:pending.id,customer_name:'Documento sin asignar',filename:file.name,storage_path:pending.path,document_date:chileDate()},p_template_key:key??null,p_form_data:form??null,p_editing:editing??null,p_link:link?cleanLink(link):null,p_expected_workspace_revision:workspaceRevision,p_request_id:pending.id})
 if(result.error)throw new Error(message(result.error))
 if(!result.data?.document_id||!Number.isInteger(result.data.revision))throw new Error('No se pudo confirmar el documento. Reintenta sin cerrar la plantilla.')
 return {id:String(result.data.document_id),revision:Number(result.data.revision)}
}
