import {useEffect} from 'react'
import {supabase} from '../lib/supabase'
import type {PublicProduct} from './order'
export function useLivePublicCatalog(onProducts:(products:PublicProduct[])=>void,onError:(message:string)=>void,onLoading:(loading:boolean)=>void){
 useEffect(()=>{let active=true;const client=supabase;if(!client){onError('Falta configurar el catálogo.');onLoading(false);return}let timer:ReturnType<typeof setTimeout>|undefined;
 const refresh=async()=>{const result=await client.from('catalog_products').select('id,name,code,models,image,price').order('name');if(!active)return;if(result.error){onError('No pudimos cargar el catálogo. Intenta nuevamente en unos momentos.')}else{onProducts(result.data as PublicProduct[]);onError('')}onLoading(false)}
 const schedule=()=>{clearTimeout(timer);timer=setTimeout(()=>void refresh(),150)}
 const channel=client.channel('torakku-public-catalog').on('postgres_changes',{event:'*',schema:'public',table:'catalog_products'},schedule).subscribe(status=>{if(status==='SUBSCRIBED')void refresh()})
 void refresh();const interval=window.setInterval(()=>void refresh(),30000);window.addEventListener('focus',schedule)
 return()=>{active=false;clearTimeout(timer);window.clearInterval(interval);window.removeEventListener('focus',schedule);void client.removeChannel(channel)}
 },[onProducts,onError,onLoading])
}
