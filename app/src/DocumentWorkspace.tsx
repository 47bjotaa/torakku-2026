import {useEffect,useRef,useState} from 'react'
import {ArrowLeft,Check,Download,FileText,Save,Users} from 'lucide-react'
import type {CloudCustomer} from './useCloudCollections'
import {chileDate} from './archiveDates'

type Props={customers:CloudCustomer[];ready:boolean;onCreate:(customer:CloudCustomer)=>Promise<void>;onSave:(file:File,customer:CloudCustomer)=>Promise<unknown>;onBack:()=>void;onDirty:(dirty:boolean)=>void;onBusy:(busy:boolean)=>void;onView:(customer:CloudCustomer)=>void}
export default function DocumentWorkspace({customers,ready,onCreate,onSave,onBack,onDirty,onBusy,onView}:Props){
 const [customer,setCustomer]=useState<CloudCustomer|null>(null),[search,setSearch]=useState(''),[creating,setCreating]=useState(false),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false)
 const [session]=useState(()=>crypto.randomUUID()),[newId]=useState(()=>Date.now())
 const frame=useRef<HTMLIFrameElement>(null),revision=useRef(0),cache=useRef<{revision:number;file:File}|null>(null),active=useRef(true),locked=useRef(false)
 const pending=useRef<{id:string;resolve:(file:File)=>void;reject:(error:Error)=>void;timer:number}|null>(null)
 const dirtyCallback=useRef(onDirty);useEffect(()=>{dirtyCallback.current=onDirty},[onDirty])
 useEffect(()=>{active.current=true;return()=>{active.current=false;if(pending.current){window.clearTimeout(pending.current.timer);pending.current.reject(new Error('Se cerró la plantilla.'));pending.current=null}}},[])
 useEffect(()=>{
  const receive=(event:MessageEvent)=>{
   if(event.origin!==location.origin||event.source!==frame.current?.contentWindow||event.data?.session!==session)return
   const data=event.data
   if(data.type==='torakku-order-ready'){setLoaded(true);setError('');return}
   if(data.type==='torakku-order-dirty'&&!locked.current){revision.current++;cache.current=null;setSaved(false);dirtyCallback.current(true);return}
   const request=pending.current
   if(!request||data.requestId!==request.id)return
   if(data.type==='torakku-order-error'){window.clearTimeout(request.timer);pending.current=null;request.reject(new Error(typeof data.message==='string'?data.message:'No se pudo generar el PDF.'));return}
   if(data.type==='torakku-order-result'){
    window.clearTimeout(request.timer);pending.current=null
    if(!(data.bytes instanceof ArrayBuffer)||data.bytes.byteLength>25*1024*1024||new TextDecoder().decode(data.bytes.slice(0,5))!=='%PDF-'){request.reject(new Error('No se pudo validar el PDF generado.'));return}
    const filename=typeof data.filename==='string'?data.filename.replace(/[^a-zA-Z0-9_.-]/g,'_').slice(0,100):'Orden_de_trabajo.pdf'
    request.resolve(new File([data.bytes],filename,{type:'application/pdf'}))
   }
  }
  window.addEventListener('message',receive);return()=>window.removeEventListener('message',receive)
 },[session])
 async function pdf(){
  if(cache.current?.revision===revision.current)return cache.current.file
  const file=await new Promise<File>((resolve,reject)=>{
   const id=crypto.randomUUID(),timer=window.setTimeout(()=>{pending.current=null;reject(new Error('La generación demoró demasiado. Tus datos se conservan; vuelve a intentarlo.'))},90000)
   pending.current={id,resolve,reject,timer};frame.current?.contentWindow?.postMessage({type:'torakku-order-pdf',session:session,requestId:id},location.origin)
  })
  cache.current={revision:revision.current,file};return file
 }
 async function generate(save:boolean){
  if(locked.current||!loaded||!customer)return
  locked.current=true;setBusy(true);onBusy(true);setError('')
  try{
   const file=await pdf()
   if(save){await onSave(file,customer);if(active.current){setSaved(true);onDirty(false)}}
   else{const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),30000)}
  }catch(e){if(active.current)setError(e instanceof Error?e.message:'No se pudo guardar. Tus datos se conservan.')}
  finally{locked.current=false;if(active.current){setBusy(false);onBusy(false)}}
 }
 const available=customers.filter(c=>!c.deletedAt&&`${c.name} ${c.rut} ${c.plate}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()))
 return <section className="order-workspace">
  <div className="order-heading"><button className="button secondary" disabled={busy} onClick={onBack}><ArrowLeft size={17}/>Volver a documentos</button><h2>Orden de trabajo</h2></div>
  {!customer?<section className="panel order-customer-picker"><span className="action-icon red"><Users size={24}/></span><h2>¿Para qué cliente?</h2><p>La orden se guardará directamente en su archivo.</p>
   <div className="order-actions"><button className="button secondary" disabled={busy} onClick={()=>setCreating(!creating)}>{creating?'Elegir cliente registrado':'Nuevo cliente'}</button></div>
   {creating?<form onSubmit={async event=>{event.preventDefault();if(locked.current)return;const form=new FormData(event.currentTarget),record:CloudCustomer={id:newId,name:String(form.get('name')).trim(),rut:String(form.get('rut')).trim(),phone:String(form.get('phone')).trim(),plate:String(form.get('plate')).trim(),createdAt:new Date().toISOString()};locked.current=true;setBusy(true);onBusy(true);setError('');try{await onCreate(record);setCustomer(record);onDirty(true)}catch(e){setError(e instanceof Error?e.message:'No se pudo crear el cliente.')}finally{locked.current=false;setBusy(false);onBusy(false)}}} onChange={()=>onDirty(true)}>
    <label>Cliente o empresa<input name="name" required maxLength={180}/></label><div className="form-grid"><label>RUT<input name="rut" maxLength={20}/></label><label>Teléfono<input name="phone" type="tel" maxLength={30}/></label></div><label>Patente de referencia<input name="plate" maxLength={20}/></label><button className="button primary" disabled={!ready||busy}>{busy?'Guardando…':'Crear cliente y continuar'}</button>
   </form>:<><label>Buscar cliente<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nombre, RUT o patente"/></label><div className="order-customer-list">{available.map(c=><button className="button secondary" key={c.id} disabled={!ready} onClick={()=>{setCustomer({...c});onDirty(true)}}><Users size={18}/><span><strong>{c.name}</strong><small>{[c.rut,c.plate].filter(Boolean).join(' · ')||'Cliente registrado'}</small></span><FileText size={18}/></button>)}{ready&&!available.length&&<p>No hay clientes que coincidan. Puedes crear uno arriba.</p>}{!ready&&<p>Cargando clientes…</p>}</div></>}
  </section>:<>
   <div className="panel order-save-bar"><div><strong>{customer.name}</strong><p>{customer.rut||'Orden de trabajo'}{customer.plate?` · ${customer.plate}`:''}</p></div><div className="order-actions"><button className="button secondary" disabled={busy||!loaded} onClick={()=>void generate(false)}><Download size={17}/>Descargar PDF</button><button className="button primary" disabled={busy||!loaded||saved||!ready} onClick={()=>void generate(true)}><Save size={17}/>{busy?'Procesando…':saved?'Guardado':'Guardar en el sistema'}</button></div></div>
   {saved&&<div className="order-saved" role="status"><Check size={21}/><span>Guardado en Clientes. Ya se puede consultar desde otros equipos.</span><button className="button secondary" onClick={()=>onView(customer)}>Ver en Clientes</button></div>}
   {!loaded&&<p role="status">Cargando la plantilla…</p>}
   <div className="order-paper" inert={busy}><iframe ref={frame} title="Plantilla de orden de trabajo" src="/plantillas/Ot.html?integrated=1" onLoad={()=>{frame.current?.contentWindow?.postMessage({type:'torakku-order-init',session:session,customer,date:chileDate().split('-').reverse().join('/')},location.origin)}}/></div>
  </>}
  {error&&<p className="parts-error" role="alert">{error}</p>}
 </section>
}
