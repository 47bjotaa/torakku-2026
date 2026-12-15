import {useEffect,useRef} from 'react'
import {Trash2,RotateCcw} from 'lucide-react'
import type {ArchiveFile} from './useClientArchive'

export type DocumentAction={kind:'trash'|'purge';file:ArchiveFile}
export default function DocumentTrash({files,busy,request,onRequest,onClose,onAction,pending,onRetry}:{files:ArchiveFile[];busy:boolean;request:DocumentAction|null;onRequest:(action:DocumentAction)=>void;onClose:()=>void;onAction:(kind:'trash'|'restore'|'purge',file:ArchiveFile)=>Promise<void>;pending:number;onRetry:()=>Promise<void>}){
 const dialog=useRef<HTMLElement>(null)
 useEffect(()=>{
  if(!request)return
  const previous=document.activeElement as HTMLElement|null,root=dialog.current
  root?.querySelector<HTMLButtonElement>('button')?.focus()
  const trap=(e:KeyboardEvent)=>{const buttons=root?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');if(e.key!=='Tab'||!buttons?.length)return;const first=buttons[0],last=buttons[buttons.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}
  root?.addEventListener('keydown',trap)
  return()=>{root?.removeEventListener('keydown',trap);if(previous?.isConnected)previous.focus()}
 },[request])
 return <>
  <section className="panel document-trash" aria-label="Papelera de documentos">
   <h2><Trash2 size={22}/> Papelera <span>({files.length})</span></h2>
   {files.map(file=><article className="cw-document" key={file.id}><div className="cw-document-info"><strong>{file.filename}</strong><small>En la papelera</small></div><div className="cw-document-actions"><button className="button secondary document-action-edit" disabled={busy} onClick={()=>void onAction('restore',file)}><RotateCcw size={16}/>Restaurar</button><button className="button document-action-delete" disabled={busy} onClick={()=>onRequest({kind:'purge',file})}><Trash2 size={16}/>Eliminar definitivamente</button></div></article>)}
   {!files.length&&<p>La papelera está vacía.</p>}
   {pending>0&&<div role="status"><p>Hay archivos pendientes de eliminar.</p><button className="button secondary" disabled={busy} onClick={()=>void onRetry()}>Reintentar eliminación pendiente</button></div>}
  </section>
  {request&&<div className="modal-backdrop"><section ref={dialog} className="modal" role="alertdialog" aria-modal="true" aria-labelledby="document-delete-title" onKeyDown={e=>{if(e.key==='Escape'&&!busy)onClose()}}><h2 id="document-delete-title">{request.kind==='trash'?'¿Mover a la papelera?':'¿Eliminar definitivamente?'}</h2><p>{request.file.filename}</p><p>{request.kind==='trash'?'Podrás restaurar el documento desde la papelera.':'Se eliminarán el documento y todas sus versiones. Esta acción no se puede deshacer.'}</p><div className="modal-actions"><button className="button secondary" disabled={busy} onClick={onClose}>Cancelar</button><button className="button document-action-delete" disabled={busy} onClick={()=>void onAction(request.kind,request.file)}>{busy?'Procesando…':request.kind==='trash'?'Mover a la papelera':'Eliminar definitivamente'}</button></div></section></div>}
 </>
}
