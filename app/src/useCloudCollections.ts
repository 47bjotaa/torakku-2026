import {useEffect,useState} from 'react'
import {supabase} from './lib/supabase'
export type CloudCustomer={id:number;name:string;rut:string;phone:string;plate:string;createdAt?:string;deletedAt?:string}
export type CloudMovement={id:number;detail:string;amount:number;date:string}
type Row={id:number;[key:string]:unknown}
function useCollection<T extends {id:number}>(table:string,from:(row:Row)=>T,to:(row:T)=>Row){
 const[items,setItems]=useState<T[]>([]),[error,setError]=useState(''),[ready,setReady]=useState(false)
 useEffect(()=>{let active=true;async function refresh(){if(!supabase){setError('Falta configurar Supabase.');return}const result=await supabase.from(table).select('*').order('id');if(!active)return;if(result.error)setError('No se pudieron cargar los registros de Supabase.');else{setItems((result.data as Row[]).map(from));setReady(true);setError('')}}void refresh();window.addEventListener('focus',refresh);return()=>{active=false;window.removeEventListener('focus',refresh)}},[table,from])
 async function save(next:T[]){if(!supabase||!ready)throw new Error('Los registros todavía no están disponibles.');const changed=next.filter(item=>JSON.stringify(items.find(previous=>previous.id===item.id))!==JSON.stringify(item));const removed=items.filter(previous=>!next.some(item=>item.id===previous.id));if(removed.length){if(table!=='customers')throw new Error('No se permite borrar movimientos de caja.');const result=await supabase.from(table).delete().in('id',removed.map(item=>item.id)).not('deleted_at','is',null).select('id');if(result.error||result.data.length!==removed.length)throw new Error('No se pudo completar el borrado. Actualiza los contactos.')}if(changed.length){const result=await supabase.from(table).upsert(changed.map(to));if(result.error)throw new Error('No se pudieron guardar los registros en Supabase.')}setItems(next)}
 return [items,save,error,ready] as const
}
const customerFrom=(r:Row):CloudCustomer=>({id:Number(r.id),name:String(r.name),rut:String(r.rut||''),phone:String(r.phone||''),plate:String(r.plate||''),createdAt:String(r.created_at),deletedAt:r.deleted_at?String(r.deleted_at):undefined})
const customerTo=(c:CloudCustomer):Row=>({id:c.id,name:c.name,rut:c.rut,phone:c.phone,plate:c.plate,created_at:c.createdAt??new Date().toISOString(),deleted_at:c.deletedAt??null})
const movementFrom=(r:Row):CloudMovement=>({id:Number(r.id),detail:String(r.description),amount:Number(r.amount),date:String(r.movement_date).split('-').reverse().join('-')})
const movementTo=(m:CloudMovement):Row=>({id:m.id,description:m.detail,amount:m.amount,movement_date:m.date.split(/[-/]/).reverse().join('-')})
export const useCloudCustomers=()=>useCollection('customers',customerFrom,customerTo)
export const useCloudMovements=()=>useCollection('cash_movements',movementFrom,movementTo)
