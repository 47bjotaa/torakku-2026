import {useState} from 'react'
import {ArrowLeft,FileText,Users} from 'lucide-react'
import {documentTemplates,type TemplateKey} from './documentTemplates'
import type {useClientArchive} from './useClientArchive'
import type {CloudCustomer} from './useCloudCollections'
export default function GeneratedDocuments({templateKey,archiveState,customers,onBack,onNewCustomer}:{templateKey:TemplateKey;archiveState:ReturnType<typeof useClientArchive>;customers:CloudCustomer[];onBack:()=>void;onNewCustomer:()=>void}){
 const [assigning,setAssigning]=useState<string|null>(null),[selected,setSelected]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const files=archiveState.generated.filter(file=>file.templateKey===templateKey).slice().sort((a,b)=>(b.createdAt??b.date).localeCompare(a.createdAt??a.date))
 return <section className="panel generated-documents"><button className="button secondary" onClick={onBack}><ArrowLeft size={16}/>Volver a plantillas</button><h2>{documentTemplates.find(t=>t.key===templateKey)?.title} · Documentos generados</h2>
 {message&&<p className="parts-message" role="status">{message}</p>}{archiveState.error&&<p className="parts-error" role="alert">{archiveState.error}</p>}
 {!files.length&&<p>{archiveState.ready?'Todavía no hay documentos guardados de esta plantilla.':'Cargando documentos…'}</p>}
 {files.map(file=><article className="generated-document" key={file.id}><div className="generated-document-main"><FileText size={24}/><div className="grow"><strong>{file.filename}</strong><small>{file.date.split('-').reverse().join('/')} · {file.customerId?file.client:'Sin asignar a cliente'}</small></div><a className="button secondary" href={file.url} target="_blank" rel="noreferrer">Abrir PDF</a><button className="button secondary" disabled={busy} onClick={()=>{setAssigning(file.id);setSelected(String(file.customerId??''));setMessage('')}}><Users size={16}/>{file.customerId?'Cambiar cliente':'Asignar a cliente'}</button></div>
 {assigning===file.id&&<form className="generated-assignment" onSubmit={async e=>{e.preventDefault();if(busy||!selected)return;setBusy(true);setMessage('');try{await archiveState.assignGenerated(file.id,Number(selected));setAssigning(null);setMessage('Documento asignado. También está disponible en Clientes.')}catch(e){setMessage(e instanceof Error?e.message:'No se pudo asignar.')}finally{setBusy(false)}}}><label>Cliente<select aria-label="Cliente" required value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Selecciona un cliente</option>{customers.filter(c=>!c.deletedAt).map(c=><option key={c.id} value={c.id}>{c.name}{c.rut?' · '+c.rut:''}</option>)}</select></label><div className="generated-actions"><button type="button" className="button secondary" disabled={busy} onClick={onNewCustomer}>Nuevo cliente</button><button type="button" className="button secondary" disabled={busy} onClick={()=>setAssigning(null)}>Cancelar</button><button className="button primary" disabled={busy||!selected}>{busy?'Guardando…':'Confirmar asignación'}</button></div></form>}
 </article>)}
 </section>
}
