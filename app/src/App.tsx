import BrandEmblem from './BrandEmblem'
import { useState,useEffect,useRef } from 'react'
import { LayoutDashboard, Package, ShoppingBag, Users, Wallet, Files, Search, Plus, X, Check, MapPin, ChevronRight, Menu, FileText } from 'lucide-react'
import './App.css'
import ConnectedCatalog from './ConnectedCatalog'
import PartsCalculator from './PartsCalculator'
import Clients from './Clients'
import ClientWorkspacePreview from './ClientWorkspacePreview'
import GeneratedDocuments from './GeneratedDocuments'
import {useGeneratedTemplates} from './useGeneratedTemplates'
import {documentTemplates,type TemplateKey} from './documentTemplates'
import {useClientArchive} from './useClientArchive'
import {useCloudCustomers,useCloudMovements} from './useCloudCollections'
import {loadParts,calculatePrice} from './partsData'
import {PARTS_EVENT} from './events'
type Product = { id:number; name:string; code:string; model:string; location:string; stock:number; min:number; price:number }
const money=(n:number)=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n)
const today=()=>new Date().toLocaleDateString('es-CL',{timeZone:'America/Santiago'})
const useClientWorkspace=true
const nav=[{name:'Inicio',icon:LayoutDashboard},{name:'Repuestos',icon:Package},{name:'Clientes',icon:Users},{name:'Caja y cobros',icon:Wallet},{name:'Catálogo',icon:ShoppingBag},{name:'Documentos',icon:Files}]
export default function App(){
const [page,setPage]=useState('Inicio'),[query,setQuery]=useState(''),[mobile,setMobile]=useState(false),[modal,setModal]=useState(''),[notice,setNotice]=useState(''),[filter,setFilter]=useState('Todos')
const [clientWorkspaceOpened,setClientWorkspaceOpened]=useState(false)
const clientWorkspaceVisible=page==='Clientes'||page==='Documentos'
const [products,setProducts]=useState<Product[]>([]),[productError,setProductError]=useState(''),[formDirty,setFormDirty]=useState(false),[reversing,setReversing]=useState<number|null>(null)
useEffect(()=>{if(!mobile)return;const close=(event:KeyboardEvent)=>{if(event.key==='Escape')setMobile(false)};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close)},[mobile])
const record=useRef({id:Date.now(),requestId:crypto.randomUUID()})
useEffect(()=>{let active=true;const refresh=()=>{loadParts().then(result=>{if(active){setProductError('');setProducts(result.rows.map(({part:p},i)=>({id:i,name:p.repuesto,code:p.codigo,model:p.modelosCompatibles.join(' · '),location:String(p.ubicacion||''),stock:typeof p.stock==='number'?p.stock:-1,min:typeof p.minimo==='number'?p.minimo:0,price:Math.round(calculatePrice(p).saleWithTax)})))}}).catch(()=>{if(active)setProductError('No se pudieron cargar los repuestos. Actualiza antes de consultar el stock.')})};refresh();window.addEventListener(PARTS_EVENT,refresh);window.addEventListener('focus',refresh);return()=>{active=false;window.removeEventListener(PARTS_EVENT,refresh);window.removeEventListener('focus',refresh)}},[])
const [customers,setCustomers,customersError,customersReady]=useCloudCustomers()
const [movements,setMovements,movementsError,movementsReady,reverseMovement]=useCloudMovements()
const notify=(s:string)=>{setNotice(s);window.setTimeout(()=>setNotice(''),4500)}
const go=(s:string)=>{if(useClientWorkspace&&(s==='Clientes'||s==='Documentos'))setClientWorkspaceOpened(true);setPage(s);setQuery('');setFilter('Todos');setMobile(false)}
const open=(s:string)=>{record.current={id:Date.now(),requestId:crypto.randomUUID()};setFormDirty(false);setUploadName('');setModal(s)}
const archiveState=useClientArchive()
const [generatedTemplate,setGeneratedTemplate]=useState<TemplateKey|null>(null)
const openTemplate=useGeneratedTemplates(archiveState.saveEditable,archiveState.loadEditable)
const [uploadName,setUploadName]=useState('')
const [clientSaving,setClientSaving]=useState(false)
const closeModal=()=>{if(clientSaving)return;if(formDirty&&!window.confirm('¿Cerrar sin guardar los cambios?'))return;setModal('');setFormDirty(false)}
useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(formDirty||clientSaving){event.preventDefault();event.returnValue=''}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[formDirty,clientSaving])
const [clientPeriod,setClientPeriod]=useState<{year:string;month:number;version:number}|null>(null)
const low=products.filter(p=>p.stock===0)
const matches=(s:string)=>s.toLocaleLowerCase().includes(query.toLocaleLowerCase())
const descriptions:Record<string,string>={'Repuestos':'Administra los repuestos y precios del catálogo online actual.','Clientes':'Encuentra tus clientes y sus documentos.','Caja y cobros':'Registra los pagos recibidos fuera del sistema y tus gastos.','Documentos':'Tus formatos de siempre, disponibles cuando los necesitas.','Catálogo':'Consulta los productos, su disponibilidad y sus precios.'}
return <div className="app-shell">
<button className="sidebar-scrim" aria-label="Cerrar menú lateral" hidden={!mobile} style={{display:mobile?undefined:'none'}} onClick={()=>setMobile(false)}/>
<aside className={mobile?'sidebar visible':'sidebar'}><button className="icon-button sidebar-close" aria-label="Cerrar menú" onClick={()=>setMobile(false)}><X/></button><a className="brand" href="#" onClick={()=>go('Inicio')}>TOR<BrandEmblem/><span>KK</span>U<small>GESTIÓN DE NEGOCIO</small></a><p className="nav-label">TU ESPACIO DE TRABAJO</p><nav>{nav.map(n=><button key={n.name} className={page===n.name?'nav-item active':'nav-item'} onClick={()=>go(n.name)}><n.icon size={19}/>{n.name}</button>)}</nav><div className="sidebar-bottom"><div className="profile"><span className="avatar">T</span><div>Torakku<small>Administración</small></div></div></div></aside>
<div className="main-shell"><header className="topbar"><button className="icon-button mobile-menu" onClick={()=>setMobile(!mobile)} aria-label="Abrir menú"><Menu/></button><div className="breadcrumb">Mi espacio <ChevronRight size={14}/><strong>{page}</strong></div></header><main>
{!(useClientWorkspace&&clientWorkspaceVisible)&&<div className="page-heading"><div><div className="eyebrow">TORAKKU · ADMINISTRACIÓN</div>{page!=='Inicio'&&<><h1>{page}</h1><p>{descriptions[page]}</p></>}</div></div>}

{(customersError||movementsError||productError)&&<p className="parts-error" role="alert">{customersError||movementsError||productError}</p>}
{page==='Inicio'?<>
<section className="quick-grid">{[{name:'Consultar repuestos',detail:'Stock y ubicaciones de bodega',icon:Package,page:'Repuestos'},{name:'Buscar cliente',detail:'Datos de contacto a mano',icon:Users,page:'Clientes'},{name:'Caja y cobros',detail:'Registra ingresos y gastos',icon:Wallet,page:'Caja y cobros'},{name:'Ver catálogo',detail:'Productos y precios disponibles',icon:ShoppingBag,page:'Catálogo'}].map(a=><button className="quick-card" key={a.name} onClick={()=>go(a.page)}><span className="action-icon red"><a.icon size={23}/></span><strong>{a.name}</strong><span>{a.detail}</span><ChevronRight className="quick-plus" size={17}/></button>)}</section>
<section className="stats-grid"><div className="stat"><span>Repuestos registrados</span><strong>{products.length}</strong><small>Productos en inventario</small></div><div className="stat"><span>Repuestos sin stock</span><strong>{low.length}</strong><small>Productos agotados</small></div><div className="stat"><span>Clientes registrados</span><strong>{customers.filter(c=>!c.deletedAt).length}</strong><small>Contactos de tu negocio</small></div><div className="stat"><span>Saldo de caja registrado</span><strong>{money(movements.reduce((s,m)=>s+m.amount,0))}</strong><small>Ingresos menos gastos registrados</small></div></section>
<section className="panel"><div className="panel-heading"><div><h2>Atención en bodega</h2><p>Repuestos sin existencias</p></div><span className="badge amber">{low.length} alertas</span></div>{low.map(p=><div className="stock-preview" key={p.id}><span className="part-icon"><Package size={19}/></span><div><strong>{p.name}</strong><small><MapPin size={12}/>{p.location} · Cód. {p.code}</small></div><span className={p.stock===0?'stock-number danger':'stock-number'}>{p.stock}<small>unidades</small></span></div>)}{!low.length&&!productError&&<p className="empty compact">{products.some(p=>p.stock>=0)?'No hay repuestos agotados.':'Registra el conteo inicial en Repuestos.'}</p>}<button className="panel-link" onClick={()=>go('Repuestos')}>Consultar inventario <ChevronRight size={16}/></button></section>

</>:<>
{page!=='Documentos'&&page!=='Repuestos'&&!(useClientWorkspace&&page==='Clientes')&&<div className="toolbar"><label className="search"><Search size={18}/><input aria-label="Buscar" placeholder={page==='Repuestos'||page==='Catálogo'?'Buscar por repuesto, código, modelo o ubicación…':page==='Caja y cobros'?'Buscar movimiento por descripción…':'Buscar por nombre, RUT o patente…'} value={query} onChange={e=>setQuery(e.target.value)}/></label>{(page==='Repuestos'||page==='Catálogo')&&<select aria-label="Filtrar stock" value={filter} onChange={e=>setFilter(e.target.value)}><option>Todos</option><option>Sin stock</option><option>Disponibles</option></select>}{page!=='Catálogo'&&<button className="button primary" onClick={()=>open(({'Repuestos':'product','Clientes':'customer','Caja y cobros':'cash'} as Record<string,string>)[page])}><Plus size={17}/>{({'Repuestos':'Nuevo repuesto','Clientes':'Nuevo cliente','Caja y cobros':'Nuevo movimiento'} as Record<string,string>)[page]}</button>}</div>}
{page==='Repuestos'&&<PartsCalculator/>}
{page==='Catálogo'&&<ConnectedCatalog query={query} filter={filter}/>}
{page==='Clientes'&&!useClientWorkspace&&<Clients query={query} customers={customers} archiveState={archiveState} focusPeriod={clientPeriod} onDeleteCustomer={async id=>setCustomers(customers.map(c=>c.id===id?{...c,deletedAt:new Date().toISOString()}:c))} onRestoreCustomer={async id=>setCustomers(customers.map(c=>c.id===id?{...c,deletedAt:undefined}:c))} onPurgeCustomers={async()=>setCustomers(customers.filter(c=>!c.deletedAt))} onUpload={name=>{setFormDirty(false);setUploadName(name);setModal('document')}}/>}
{page==='Caja y cobros'&&<><div className="stats-grid cash-stats"><div className="stat"><span>Saldo de movimientos registrados</span><strong>{money(movements.reduce((s,m)=>s+m.amount,0))}</strong><small>No representa utilidad del negocio</small></div><div className="stat"><span>Ingresos registrados</span><strong>{money(movements.filter(m=>m.amount>0).reduce((s,m)=>s+m.amount,0))}</strong><small>Pagos e ingresos anotados manualmente</small></div><div className="stat"><span>Gastos registrados</span><strong>{money(-movements.filter(m=>m.amount<0).reduce((s,m)=>s+m.amount,0))}</strong><small>Salidas de caja</small></div></div><section className="panel"><div className="panel-heading"><h2>Movimientos de caja</h2></div>{movements.filter(m=>matches(m.detail)).slice().reverse().map(m=><div className="record-row" key={m.id}><div className="grow"><strong>{m.detail}</strong><small>{m.date}</small></div><strong className={m.amount>0?'text-green':'text-red'}>{m.amount>0?'+':''}{money(m.amount)}</strong>{!m.reversesId&&!movements.some(other=>other.reversesId===m.id)&&<button className="button secondary" disabled={reversing!==null} onClick={async()=>{if(!window.confirm('¿Anular este movimiento? El original se conservará y se registrará el importe opuesto.'))return;setReversing(m.id);try{await reverseMovement(m.id);notify('Movimiento anulado. El original se conserva.')}catch(e){notify(e instanceof Error?e.message:'No se pudo anular.')}finally{setReversing(null)}}}>{reversing===m.id?'Anulando…':'Anular'}</button>}{movements.some(other=>other.reversesId===m.id)&&<small>Anulado</small>}</div>)}{!movements.filter(m=>matches(m.detail)).length&&<p className="empty compact">{query?'No hay movimientos que coincidan con tu búsqueda.':'Los ingresos y gastos que registres aparecerán aquí.'}</p>}</section></>}
{page==='Documentos'&&!useClientWorkspace&&(generatedTemplate?<GeneratedDocuments templateKey={generatedTemplate} archiveState={archiveState} customers={customers} onEdit={file=>openTemplate(file.templateKey!,{id:file.id,revision:file.revision})} onBack={()=>setGeneratedTemplate(null)} onNewCustomer={()=>open('customer')}/>:<div className="document-grid">{documentTemplates.map(d=><section className="panel document-card" key={d.key}><span className="action-icon red"><FileText size={25}/></span><h2>{d.title}</h2><p>{d.text}</p><div className="generated-actions"><a className="button secondary" target="_blank" href={`/plantillas/${encodeURIComponent(d.file)}`} onClick={event=>{event.preventDefault();openTemplate(d.key)}}>Abrir plantilla <ChevronRight size={16}/></a><button className="button secondary" onClick={()=>setGeneratedTemplate(d.key)}>Ver documentos generados <span>({archiveState.generated.filter(file=>file.templateKey===d.key).length})</span></button></div></section>)}</div>)}
</>}
{clientWorkspaceOpened&&<ClientWorkspacePreview embedded visible={clientWorkspaceVisible} documentsOnly={page==='Documentos'}/>}
</main></div>
{notice&&<div className="toast" role="status"><Check size={19}/>{notice}<button aria-label="Cerrar aviso" onClick={()=>setNotice('')}><X size={16}/></button></div>}
{modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)closeModal()}}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-heading"><div><div className="eyebrow">TORAKKU · NUEVO REGISTRO</div><h2 id="modal-title">{({customer:'Nuevo cliente',document:'Subir documento',cash:'Registrar movimiento'} as Record<string,string>)[modal]}</h2></div><button className="icon-button" aria-label="Cerrar" onClick={closeModal}><X/></button></div>
{<form onChange={()=>setFormDirty(true)} onSubmit={async e=>{
 e.preventDefault();if(clientSaving)return
 const f=new FormData(e.currentTarget),v=(key:string)=>String(f.get(key)||'').trim()
 setClientSaving(true)
 try{
  if(modal==='customer'||modal==='document'){
   if(!v('name'))throw new Error('Escribe el nombre del cliente.')
   const pdfs=f.getAll('pdf').filter((file):file is File=>file instanceof File&&file.size>0)
   if(modal==='document'&&!pdfs.length)throw new Error('Selecciona un documento PDF.')
   if(modal==='customer')await setCustomers([...customers.filter(c=>c.id!==record.current.id),{id:record.current.id,name:v('name'),rut:v('rut'),phone:v('phone'),plate:v('plate').toUpperCase(),createdAt:customers.find(c=>c.id===record.current.id)?.createdAt}])
   if(pdfs.length){const period=await archiveState.addFiles(pdfs,archiveState.currentDate,v('name'),modal==='customer'?record.current.id:customers.find(c=>c.name===v('name'))?.id);setClientPeriod({...period,version:Date.now()});setQuery('')}
   notify(modal==='document'?'Documentos guardados.':pdfs.length?'Cliente y documentos guardados.':'Cliente guardado.')
  }else if(modal==='cash'){
   await setMovements([...movements,{id:record.current.id,requestId:record.current.requestId,detail:v('detail'),amount:Number(v('amount'))*(v('type')==='Gasto'?-1:1),date:today()}]);notify('Movimiento guardado.')
  }
  setFormDirty(false);setModal('')
 }catch(error){notify(error instanceof Error?error.message:'No se pudo guardar.')}finally{setClientSaving(false)}
}}>
{(modal==='customer'||modal==='document')&&<label>Cliente o empresa<input name="name" required maxLength={180} defaultValue={uploadName} readOnly={modal==='document'}/></label>}
{modal==='customer'&&<><div className="form-grid"><label>RUT<input name="rut" placeholder="12.345.678-9"/></label><label>Teléfono<input name="phone" type="tel"/></label></div><label>Patente de referencia<input name="plate" maxLength={10}/></label></>}
{(modal==='customer'||modal==='document')&&<div className="customer-upload"><label>Subir documento {modal==='customer'&&<span>(opcional)</span>}<input name="pdf" type="file" accept="application/pdf,.pdf" multiple required={modal==='document'} disabled={clientSaving||!archiveState.ready}/></label><small>PDF · Máximo 25 MB por archivo. Se guardará con la fecha de hoy: {archiveState.currentDate.split('-').reverse().join('/')}.</small>{!archiveState.ready&&<p className="form-note">{archiveState.error||'Preparando el archivo de documentos…'}</p>}</div>}
{modal==='cash'&&<><label>Tipo de movimiento<select name="type"><option>Ingreso</option><option>Gasto</option></select></label><label>Descripción<input name="detail" maxLength={500} required placeholder="Ej. gasto de transporte"/></label><label>Monto<input name="amount" type="number" max="999999999999" min="1" step="1" required/></label><p className="form-note">Registra aquí los pagos recibidos y otros movimientos de caja. El cobro se realiza fuera del sistema.</p></>}
<div className="modal-actions"><button type="button" className="button secondary" onClick={closeModal}>Cancelar</button><button type="submit" className="button primary" disabled={clientSaving||(modal==='document'&&!archiveState.ready)||(modal==='customer'&&!customersReady)||(modal==='cash'&&!movementsReady)}>{clientSaving?'Guardando…':'Guardar registro'}</button></div></form>}
</section></div>}
</div>}
