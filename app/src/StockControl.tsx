import {useEffect,useRef,useState} from 'react'
import {Plus,Minus,X,History,Package} from 'lucide-react'
import {supabase} from './lib/supabase'
type Kind='entry'|'exit'|'adjustment'
type Movement={id:string;kind:Kind;quantity:number|null;before_stock:number|null;after_stock:number|null;created_at:string}
type Result={stock:number;version:string}
const titles={entry:'Ingresar stock',exit:'Registrar salida',adjustment:'Ajustar cantidad'}
const labels={entry:'Ingreso',exit:'Salida',adjustment:'Conteo'}
export default function StockControl({id,name,stock,version,disabled,onSaved}:{id:string;name:string;stock?:number;version:string;disabled:boolean;onSaved:(result:Result)=>Promise<void>}){
 const[mode,setMode]=useState<Kind|'history'|null>(null),[quantity,setQuantity]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[history,setHistory]=useState<Movement[]>([]),[historyLoading,setHistoryLoading]=useState(false)
 const dialog=useRef<HTMLDialogElement>(null),request=useRef(''),submitting=useRef(false)
 const known=typeof stock==='number',value=quantity===''?null:Number(quantity)
 const next=value===null?null:mode==='entry'?(stock??0)+value:mode==='exit'?(stock??0)-value:value
 const valid=value!==null&&Number.isInteger(value)&&value>=(mode==='adjustment'?0:1)&&next!==null&&next>=0&&next<=2147483647
 const open=(kind:Kind|'history')=>{setQuantity('');setError('');setHistory([]);request.current=crypto.randomUUID();setMode(kind)}
 useEffect(()=>{if(mode)dialog.current?.showModal();else dialog.current?.close()},[mode])
 useEffect(()=>{if(mode!=='history'||!supabase)return;let active=true;setHistoryLoading(true);void supabase.from('product_stock_movements').select('id,kind,quantity,before_stock,after_stock,created_at').eq('product_key',id).order('created_at',{ascending:false}).order('id').limit(30).then(result=>{if(!active)return;if(result.error)setError('No se pudo cargar el historial. Revisa la actualización de stock de Supabase.');else setHistory(result.data as Movement[]);setHistoryLoading(false)});return()=>{active=false}},[mode,id])
 return <div className="stock-control"><span className="stock-control-label">Stock actual</span><strong>{known?<>{stock}<small> unidades</small></>:'Sin contar'}</strong><div className="stock-control-actions"><button type="button" disabled={disabled||!known} onClick={()=>open('entry')}><Plus size={15}/>Ingresar</button><button type="button" disabled={disabled||!known||stock===0} onClick={()=>open('exit')}><Minus size={15}/>Registrar salida</button></div><div className="stock-control-links"><button type="button" disabled={disabled} onClick={()=>open('adjustment')}>{known?'Ajustar cantidad':'Contar stock'}</button><button type="button" disabled={disabled} onClick={()=>open('history')} aria-label={`Historial de stock de ${name}`}><History size={13}/>Historial</button></div>
 <dialog className="stock-movement-dialog" ref={dialog} aria-labelledby={`stock-title-${id}`} onCancel={event=>{event.preventDefault();if(!busy)setMode(null)}}><div className="modal-heading"><h2 id={`stock-title-${id}`}>{mode==='history'?'Historial de stock':mode?titles[mode]:''}</h2><button className="icon-button" type="button" aria-label="Cerrar stock" disabled={busy} onClick={()=>setMode(null)}><X size={20}/></button></div><p className="stock-product-name">{name}</p>
 {error&&<p className="parts-error" role="alert">{error}</p>}
 {mode==='history'?<div className="stock-history">{historyLoading?<p role="status">Cargando…</p>:history.length?history.map(item=><div className="stock-history-row" key={item.id}><div><strong>{labels[item.kind]}</strong><small>{new Date(item.created_at).toLocaleString('es-CL',{timeZone:'America/Santiago'})}</small></div><span>{item.before_stock??'Sin contar'} → <b>{item.after_stock??'Sin contar'}</b></span></div>):!error&&<p>No hay movimientos registrados.</p>}</div>:mode&&<form onSubmit={async event=>{event.preventDefault();if(!supabase||!valid||submitting.current)return;submitting.current=true;setBusy(true);setError('');try{const result=await supabase.rpc('move_product_stock',{p_product_id:id,p_kind:mode,p_quantity:value,p_request_id:request.current,p_expected_version:version});if(result.error)throw new Error(result.error.message.includes('stock')||result.error.message.includes('conteo')||result.error.message.includes('movimiento')?result.error.message:'No se pudo confirmar el movimiento. Reintenta con la misma cantidad.');await onSaved(result.data as Result);setMode(null)}catch(e){setError(e instanceof Error?e.message:'No se pudo guardar.')}finally{submitting.current=false;setBusy(false)}}}>
 <label>{mode==='adjustment'?'Cantidad contada':mode==='entry'?'Cantidad que ingresa':'Cantidad que sale'}<input type="number" autoFocus min={mode==='adjustment'?0:1} max={2147483647} step="1" value={quantity} onChange={event=>setQuantity(event.target.value)} disabled={busy} required/></label>
 <div className="stock-balance-preview"><Package size={22}/><span>{known?stock:'Sin contar'}</span><span>→</span><strong>{next!==null&&valid?next:'—'}<small> unidades</small></strong></div>
 {mode==='exit'&&next!==null&&next<0&&<p className="parts-error" role="alert">No hay stock suficiente.</p>}
 <div className="modal-actions"><button type="button" className="button secondary" disabled={busy} onClick={()=>setMode(null)}>Cancelar</button><button className="button primary" disabled={busy||!valid}>{busy?'Guardando…':mode==='entry'?'Guardar ingreso':mode==='exit'?'Guardar salida':'Guardar conteo'}</button></div>
 </form>}
 </dialog></div>
}
