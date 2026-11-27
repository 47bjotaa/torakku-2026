import {useCallback,useEffect,useRef,useState} from 'react'
import {supabase} from './lib/supabase'
export type CloudCustomer={id:number;name:string;rut:string;phone:string;plate:string;createdAt?:string;deletedAt?:string}
export type CloudMovement={id:number;detail:string;amount:number;date:string;reversesId?:number;requestId?:string}
type Row={id:number;[key:string]:unknown}
function useCollection<T extends {id:number}>(table:string,from:(row:Row)=>T){
 const[items,setItems]=useState<T[]>([]),[error,setError]=useState(''),[ready,setReady]=useState(false)
 const versions=useRef<Record<string,string>>({}),saving=useRef(false),generation=useRef(0)
 const refresh=useCallback(async()=>{
  if(!supabase)throw new Error('Falta configurar Supabase.')
  const current=++generation.current,rows:Row[]=[]
  for(let offset=0;;offset+=500){const result=await supabase.from(table).select('*').order(table==='cash_movements'?'created_at':'id').order('id').range(offset,offset+499);if(result.error)throw new Error('No se pudieron cargar los registros. Intenta actualizar.');rows.push(...result.data as Row[]);if(result.data.length<500)break}
  if(current!==generation.current)return
  versions.current=Object.fromEntries(rows.map(r=>[String(r.id),String(r.version??'')]))
  setItems(rows.map(from));setReady(true);setError('')
 },[table,from])
 useEffect(()=>{let active=true;const update=()=>{if(!saving.current)void refresh().catch(e=>{if(active)setError(e.message)})};update();window.addEventListener('focus',update);return()=>{active=false;generation.current++;window.removeEventListener('focus',update)}},[refresh])
 async function save(next:T[]){
  if(!supabase||!ready)throw new Error('Los registros todavía no están disponibles.')
  if(saving.current)throw new Error('Espera a que termine el guardado anterior.')
  const changed=next.filter(item=>JSON.stringify(items.find(previous=>previous.id===item.id))!==JSON.stringify(item)),removed=items.filter(previous=>!next.some(item=>item.id===previous.id))
  saving.current=true;generation.current++
  try{
   if(table==='customers'){
    const affected=[...changed,...removed],expected=Object.fromEntries(affected.filter(c=>versions.current[String(c.id)]).map(c=>[String(c.id),versions.current[String(c.id)]]))
    const result=await supabase.rpc('save_customers',{p_changes:(changed as unknown as CloudCustomer[]).map(c=>({id:c.id,name:c.name,rut:c.rut,phone:c.phone,plate:c.plate,deleted_at:c.deletedAt??null})),p_delete_ids:removed.map(c=>c.id),p_versions:expected})
    if(result.error)throw new Error(result.error.message.includes('contacto')?result.error.message:'No se pudo guardar. Comprueba la actualización de seguridad de Supabase.')
   }else{
    if(removed.length||changed.some(c=>items.some(previous=>previous.id===c.id)))throw new Error('Los movimientos se conservan. Utiliza Anular para corregirlos.')
    for(const item of changed as unknown as CloudMovement[]){if(!Number.isSafeInteger(item.amount)||!item.amount||Math.abs(item.amount)>999999999999)throw new Error('El monto debe ser un número entero válido.');const result=await supabase.rpc('record_cash_movement',{p_request_id:item.requestId,p_description:item.detail,p_amount:item.amount});if(result.error)throw new Error('No se pudo confirmar el movimiento. Puedes reintentar sin duplicarlo.')}
   }
   try{await refresh()}catch{setItems(next);setError('Guardado confirmado. Actualiza para ver los datos más recientes.')}
  }finally{saving.current=false}
 }
 async function reverse(id:number){
  if(!supabase||saving.current)throw new Error('Espera a que termine la operación anterior.')
  saving.current=true;generation.current++
  try{const result=await supabase.rpc('reverse_cash_movement',{p_id:id});if(result.error)throw new Error('No se pudo confirmar la anulación. Puedes reintentar sin duplicarla.');try{await refresh()}catch{setError('Anulación confirmada. Actualiza para verla.')}}finally{saving.current=false}
 }
 return [items,save,error,ready,reverse,refresh] as const
}
const customerFrom=(r:Row):CloudCustomer=>({id:Number(r.id),name:String(r.name),rut:String(r.rut||''),phone:String(r.phone||''),plate:String(r.plate||''),createdAt:String(r.created_at),deletedAt:r.deleted_at?String(r.deleted_at):undefined})
const movementFrom=(r:Row):CloudMovement=>({id:Number(r.id),detail:String(r.description),amount:Number(r.amount),date:String(r.movement_date).split('-').reverse().join('-'),reversesId:r.reverses_movement_id?Number(r.reverses_movement_id):undefined,requestId:r.request_id?String(r.request_id):undefined})
export const useCloudCustomers=()=>useCollection('customers',customerFrom)
export const useCloudMovements=()=>useCollection('cash_movements',movementFrom)
