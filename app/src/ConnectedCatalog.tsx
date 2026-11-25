import {useEffect,useState} from 'react'
import Catalog from './Catalog'
import {loadParts,calculatePrice} from './partsData'
import {PARTS_EVENT} from './events'
import {supabase} from './lib/supabase'
export default function ConnectedCatalog({query,filter}:{query:string;filter:string}){
 const[rows,setRows]=useState<Awaited<ReturnType<typeof loadParts>>['rows']>([]),[error,setError]=useState('')
 useEffect(()=>{let active=true;const reload=()=>{loadParts().then(r=>{if(active){setRows(r.rows);setError('')}}).catch(()=>{if(active)setError('No se pudieron cargar los repuestos.')})};reload();const channel=supabase?.channel('internal-catalog').on('postgres_changes',{event:'*',schema:'public',table:'catalog_products'},reload).subscribe();window.addEventListener(PARTS_EVENT,reload);window.addEventListener('storage',reload);return()=>{if(channel)void supabase?.removeChannel(channel);active=false;window.removeEventListener(PARTS_EVENT,reload);window.removeEventListener('storage',reload)}},[])
 const products=rows.map(({key,part:p})=>({id:key,name:p.repuesto,code:p.codigo,model:p.modelosCompatibles.join(' · '),location:typeof p.ubicacion==='string'?p.ubicacion:'Sin registrar',stock:typeof p.stock==='number'?p.stock:undefined,price:Math.round(calculatePrice(p).saleWithTax),image:p.imagenUrl})).filter(p=>`${p.name} ${p.code} ${p.model} ${p.location}`.toLocaleLowerCase().includes(query.toLocaleLowerCase())&&(filter==='Todos'||(filter==='Disponibles'?(p.stock??0)>0:p.stock!==undefined&&p.stock<=2)))
 return error?<p className="parts-error" role="alert">{error}</p>:<Catalog products={products}/>
}
