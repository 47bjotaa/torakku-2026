import {useEffect,useRef} from 'react'
import {documentTemplates,type TemplateKey} from './documentTemplates'
type OpenTemplate={window:Window;session:string;key:TemplateKey;request?:{id:string;file:File;busy:boolean;saved:boolean}}
export function useGeneratedTemplates(save:(file:File,key:TemplateKey)=>Promise<unknown>){
 const tabs=useRef<OpenTemplate[]>([]),saveRef=useRef(save)
 useEffect(()=>{saveRef.current=save},[save])
 useEffect(()=>{
  const receive=async(event:MessageEvent)=>{
   if(event.origin!==location.origin||!event.data||typeof event.data!=='object')return
   const tab=tabs.current.find(tab=>tab.window===event.source&&tab.session===event.data.session&&!tab.window.closed)
   if(!tab)return
   const data=event.data,reply=(result:Record<string,unknown>)=>tab.window.postMessage({...result,session:tab.session},location.origin)
   if(data.type==='torakku-template-hello'){reply({type:'torakku-template-connected'});return}
   if(data.type!=='torakku-template-save'||typeof data.requestId!=='string'||!/^[a-f0-9-]{36}$/.test(data.requestId))return
   if(tab.request?.busy)return
   try{
    if(tab.request?.id!==data.requestId){
     if(!(data.bytes instanceof ArrayBuffer)||data.bytes.byteLength>25*1024*1024||new TextDecoder().decode(data.bytes.slice(0,5))!=='%PDF-')throw new Error('El PDF generado no es válido o supera 25 MB.')
     const filename=typeof data.filename==='string'?data.filename.replace(/[^a-zA-Z0-9_.-]/g,'_').slice(0,180):'Documento.pdf'
     tab.request={id:data.requestId,file:new File([data.bytes],filename,{type:'application/pdf'}),busy:false,saved:false}
    }
    const request=tab.request;if(!request)throw new Error('No se recibió el documento.');if(!request.saved){request.busy=true;await saveRef.current(request.file,tab.key);request.saved=true}
    reply({type:'torakku-template-saved',requestId:data.requestId})
   }catch(e){reply({type:'torakku-template-save-error',requestId:data.requestId,message:e instanceof Error?e.message:'No se pudo guardar el documento.'})}
   finally{if(tab.request)tab.request.busy=false}
  }
  window.addEventListener('message',receive);return()=>window.removeEventListener('message',receive)
 },[])
 return (key:TemplateKey)=>{
  const template=documentTemplates.find(template=>template.key===key)!,session=crypto.randomUUID(),url='/plantillas/'+encodeURIComponent(template.file)+'?session='+session
  const tab=window.open(url,'_blank')
  tabs.current=tabs.current.filter(tab=>!tab.window.closed)
  if(tab)tabs.current.push({window:tab,session,key})
 }
}
