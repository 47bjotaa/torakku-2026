let templateSaveRequested=false,templateSaving=false,templatePDFCache=null,templateFingerprint='';
const templateSession=new URLSearchParams(location.search).get('session');
let templateConnected=false,templatePending=null;
function templateFormFingerprint(){return JSON.stringify([...document.querySelectorAll('input,textarea,[contenteditable="true"]')].map(el=>[el.value,el.checked,el.isContentEditable?el.innerHTML:'']));}
function sendGeneratedPDF(cached){
 if(!templateConnected||!opener||opener.closed)throw new Error('Mantén abierta la ventana de gestión para guardar el documento.');
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{templatePending=null;reject(new Error('No se confirmó el guardado. Reintenta sin cerrar la plantilla; no se duplicará.'));},90000);
  templatePending={requestId:cached.requestId,resolve,reject,timer};
  opener.postMessage({type:'torakku-template-save',session:templateSession,...cached},location.origin);
 });
}
async function finishTemplatePDF(worker,filename){
 if(!templateSaving){await worker.save();return;}
 const blob=await worker.outputPdf('blob'),bytes=await blob.arrayBuffer();
 templatePDFCache={requestId:crypto.randomUUID(),filename,bytes,fingerprint:templateFingerprint};
 await sendGeneratedPDF(templatePDFCache);
}
if(templateSession&&opener){
 window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==opener||event.data?.session!==templateSession)return;
  const data=event.data;
  if(data.type==='torakku-template-connected'&&!templateConnected){
   templateConnected=true;const download=document.getElementById('download-btn'),save=document.createElement('button');
   save.type='button';save.id='save-document-btn';save.className=download.className;save.textContent='Guardar documento';save.style.marginLeft='12px';
   save.addEventListener('click',()=>{if(!download.disabled){templateSaveRequested=true;download.click();}});download.after(save);
  }
  if(templatePending&&data.requestId===templatePending.requestId&&['torakku-template-saved','torakku-template-save-error'].includes(data.type)){
   clearTimeout(templatePending.timer);const pending=templatePending;templatePending=null;
   if(data.type==='torakku-template-saved')pending.resolve();else pending.reject(new Error(data.message||'No se pudo guardar el documento.'));
  }
 });
 opener.postMessage({type:'torakku-template-hello',session:templateSession},location.origin);
}
// Shared download state: no browser alerts and always restore the editable form.
async function runTemplateDownload(button,generate){
 if(button.disabled)return;
 const saving=templateSaveRequested;templateSaveRequested=false;templateSaving=saving;templateFingerprint=templateFormFingerprint();
 const saveButton=document.getElementById('save-document-btn');if(saveButton)saveButton.disabled=true;
 const label=button.textContent;button.disabled=true;button.textContent=saving?'Guardando documento…':'Generando PDF…';
 let status=document.getElementById('pdf-status');
 if(!status){status=document.createElement('p');status.id='pdf-status';status.className='no-print no-print-area';status.setAttribute('role','status');status.style.cssText='text-align:center;padding:12px;color:#c32738;background:#fff;border-radius:8px;';button.after(status);}
 status.textContent='';status.hidden=true;
 try{if(typeof html2pdf!=='function')throw new Error('Motor PDF no disponible');if(saving&&templatePDFCache?.fingerprint===templateFingerprint)await sendGeneratedPDF(templatePDFCache);else await generate();if(saving){status.hidden=false;status.style.color='#22864c';status.textContent='Documento guardado. Puedes verlo en Documentos generados y asignarlo a un cliente cuando quieras.';}}
 catch(error){console.error('No se pudo generar el PDF:',error);status.hidden=false;status.style.color='#c32738';status.textContent=(error instanceof Error?error.message:'No se pudo generar el PDF.')+' Tus datos se conservan.';}
 finally{templateSaving=false;button.disabled=false;button.textContent=label;if(saveButton)saveButton.disabled=false;}
}
