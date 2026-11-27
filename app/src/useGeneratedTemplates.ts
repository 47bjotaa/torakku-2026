import {useEffect,useRef} from 'react'
import {documentTemplates,type TemplateKey} from './documentTemplates'
import {validateTemplateDraft,type TemplateFormData,type EditableDocument} from './templateDraft'
import type {DocumentLink} from './clientWorkspace'
export type TemplateContext=DocumentLink&{prefill?:{name:string;rut:string;phone:string;plate:string;model:string}}
type OpenTemplate={window:Window;session:string;key:TemplateKey;editing?:EditableDocument;context?:TemplateContext;draft?:TemplateFormData;loading?:boolean;request?:{id:string;file:File;form:TemplateFormData;busy:boolean;saved?:EditableDocument}}
export function useGeneratedTemplates(save:(file:File,key:TemplateKey,form:TemplateFormData,editing?:EditableDocument,context?:DocumentLink)=>Promise<EditableDocument>,load:(id:string,revision:number)=>Promise<TemplateFormData>){
 const tabs=useRef<OpenTemplate[]>([]),saveRef=useRef(save),loadRef=useRef(load)
 useEffect(()=>{saveRef.current=save;loadRef.current=load},[save,load])
 useEffect(()=>{
  const receive=async(event:MessageEvent)=>{
   if(event.origin!==location.origin||!event.data||typeof event.data!=='object')return
   const tab=tabs.current.find(tab=>tab.window===event.source&&tab.session===event.data.session&&!tab.window.closed)
   if(!tab)return
   const data=event.data,reply=(result:Record<string,unknown>)=>tab.window.postMessage({...result,session:tab.session},location.origin)
   if(data.type==='torakku-template-hello'){
    if(tab.loading)return;tab.loading=true
    try{if(tab.editing&&!tab.draft)tab.draft=validateTemplateDraft(await loadRef.current(tab.editing.id,tab.editing.revision),tab.key);reply({type:'torakku-template-connected',key:tab.key,formData:tab.draft,editing:tab.editing,prefill:tab.editing?undefined:tab.context?.prefill})}catch(e){reply({type:'torakku-template-load-error',message:e instanceof Error?e.message:'No se pudo abrir el formulario.'})}finally{tab.loading=false}
    return
   }
   if(data.type!=='torakku-template-save'||typeof data.requestId!=='string'||!/^[a-f0-9-]{36}$/.test(data.requestId))return
   if(tab.request?.busy)return
   try{
    if(tab.request?.id!==data.requestId){
     if(!(data.bytes instanceof ArrayBuffer)||data.bytes.byteLength>25*1024*1024||new TextDecoder().decode(data.bytes.slice(0,5))!=='%PDF-')throw new Error('El PDF generado no es válido o supera 25 MB.')
     const filename=typeof data.filename==='string'?data.filename.replace(/[^a-zA-Z0-9_.-]/g,'_').slice(0,180):'Documento.pdf'
     tab.request={id:data.requestId,file:new File([data.bytes],filename,{type:'application/pdf'}),form:validateTemplateDraft(data.formData,tab.key),busy:false}
    }
    const request=tab.request;if(!request)throw new Error('No se recibió el documento.');if(!request.saved){request.busy=true;request.saved=await saveRef.current(request.file,tab.key,request.form,tab.editing,tab.context);tab.editing=request.saved;tab.draft=request.form}
    reply({type:'torakku-template-saved',requestId:data.requestId,document:request.saved})
   }catch(e){reply({type:'torakku-template-save-error',requestId:data.requestId,message:e instanceof Error?e.message:'No se pudo guardar el documento.'})}
   finally{if(tab.request)tab.request.busy=false}
  }
  window.addEventListener('message',receive);return()=>window.removeEventListener('message',receive)
 },[])
 return (key:TemplateKey,editing?:EditableDocument,context?:TemplateContext)=>{
  const template=documentTemplates.find(template=>template.key===key)!,session=crypto.randomUUID(),url='/plantillas/'+encodeURIComponent(template.file)+'?session='+session+(editing?'&editing=1':'')
  const tab=window.open(url,'_blank')
  tabs.current=tabs.current.filter(tab=>!tab.window.closed)
  if(tab)tabs.current.push({window:tab,session,key,editing,context})
 }
}
