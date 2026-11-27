let templatePaper=null,templateFit=true,templateRendering=false;
function updateTemplatePreview(){
 if(!templatePaper||templateRendering)return;
 const mobile=matchMedia('(max-width:760px)').matches;
 const natural=Math.max(templatePaper.offsetWidth,templatePaper.scrollWidth);
 templatePaper.style.zoom=mobile&&templateFit?String(Math.min(1,(innerWidth-24)/natural)):'';
 const control=document.getElementById('template-zoom');if(control){control.hidden=!mobile;control.textContent=templateFit?'Ampliar documento':'Ajustar a pantalla';control.setAttribute('aria-pressed',String(!templateFit));}
}
function prepareTemplatePreview(){
 const download=document.getElementById('download-btn');templatePaper=document.querySelector('#orden-de-trabajo,#reporte-trabajo,#peritaje-tecnico,#cotizacion-completa');if(!download||!templatePaper)return;
 const oldParent=download.parentElement,toolbar=document.createElement('div');toolbar.className='template-tools no-print';document.body.prepend(toolbar);toolbar.append(download);
 if(oldParent.classList.contains('no-print-area')&&!oldParent.children.length)oldParent.remove();
 const zoom=document.createElement('button');zoom.type='button';zoom.id='template-zoom';zoom.addEventListener('click',()=>{templateFit=!templateFit;updateTemplatePreview();});toolbar.append(zoom);
 const viewport=document.createElement('div');viewport.className='template-paper-viewport';templatePaper.before(viewport);viewport.append(templatePaper);
 window.addEventListener('resize',updateTemplatePreview);updateTemplatePreview();
}
let templateSaveRequested=false,templateSaving=false,templatePDFCache=null,templateFingerprint='';
const templateSession=new URLSearchParams(location.search).get('session');
let templateConnected=false,templatePending=null,templateKind=null,templateFormData=null,templateEditing=null,templateSavedFingerprint=null;
const templateEditRequested=new URLSearchParams(location.search).get('editing')==='1';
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
 templatePDFCache={requestId:crypto.randomUUID(),filename,bytes,formData:templateFormData,fingerprint:templateFingerprint};
 await sendGeneratedPDF(templatePDFCache);
}
if(templateSession&&opener){
 window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==opener||event.data?.session!==templateSession)return;
  const data=event.data;
  if(data.type==='torakku-template-load-error'){
   templateStatus(data.message||'No se pudo cargar la versión para editar.',true);
   let retry=document.getElementById('template-retry');if(!retry){retry=document.createElement('button');retry.id='template-retry';retry.type='button';retry.textContent='Reintentar carga';retry.addEventListener('click',()=>{templateStatus('Reintentando carga…');if(opener&&!opener.closed)opener.postMessage({type:'torakku-template-hello',session:templateSession},location.origin);});document.querySelector('.template-tools').append(retry);}return;
  }
  if(data.type==='torakku-template-connected'&&!templateConnected){
   if(!['orden','imprimir','informe','peritaje','cotizacion'].includes(data.key)){templateStatus('Actualiza la ventana de gestión y vuelve a abrir la plantilla para guardar una versión editable.',true);return;}
   const initialize=()=>{if(templateConnected)return;try{
    templateKind=data.key;
    if(data.formData)restoreTemplateForm(data.formData,templateKind);else if(data.editing)throw new Error('Esta versión no contiene los campos editables.');
    else if(data.prefill&&typeof data.prefill==='object'){
     const labels={'nombre cliente':'name','telefono':'phone','rut':'rut','patente':'plate','modelo':'model'};
     for(const label of templatePaper.querySelectorAll('th.label')){
      const key=labels[label.textContent.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()],input=label.nextElementSibling?.querySelector('input');
      if(input&&key&&typeof data.prefill[key]==='string')input.value=data.prefill[key].slice(0,180);
     }
     for(const [id,key] of [['inputCliente','name'],['inputPatente','plate'],['empresa','name'],['rut_cliente','rut'],['fono_cliente','phone']]){const input=document.getElementById(id);if(input&&typeof data.prefill[key]==='string')input.value=data.prefill[key].slice(0,180);}
    }
    templateEditing=data.editing||null;templateConnected=true;
    const download=document.getElementById('download-btn'),save=document.createElement('button');
    save.type='button';save.id='save-document-btn';save.className=download.className;save.textContent=templateEditing?'Guardar cambios':'Guardar documento';save.style.marginLeft='12px';
    save.addEventListener('click',()=>{if(!download.disabled){templateSaveRequested=true;download.click();}});download.after(save);
    download.disabled=false;templatePaper.inert=false;templateSavedFingerprint=templateFormFingerprint();document.getElementById('template-retry')?.remove();
    if(templateEditing)templateStatus('Editando versión '+templateEditing.revision+'. La versión anterior se conservará.');
    updateTemplatePreview();
   }catch(error){templateStatus(error.message||'No se pudo recuperar el formulario.',true);}};
   if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialize,{once:true});else initialize();
  }
  if(templatePending&&data.requestId===templatePending.requestId&&['torakku-template-saved','torakku-template-save-error'].includes(data.type)){
   clearTimeout(templatePending.timer);const pending=templatePending;templatePending=null;
   if(data.type==='torakku-template-saved'){templateEditing=data.document;templateSavedFingerprint=templatePDFCache?.fingerprint??templateFormFingerprint();const save=document.getElementById('save-document-btn');if(save)save.textContent='Guardar cambios';pending.resolve();}else pending.reject(new Error(data.message||'No se pudo guardar el documento.'));
  }
 });
 opener.postMessage({type:'torakku-template-hello',session:templateSession},location.origin);
}
// Shared download state: no browser alerts and always restore the editable form.
async function runTemplateDownload(button,generate){
 if(button.disabled)return;
 const paper=templatePaper,previousZoom=paper?.style.zoom??'';templateRendering=true;if(paper){paper.style.zoom='';paper.inert=true;}
 const saving=templateSaveRequested;templateSaveRequested=false;templateSaving=saving;templateFingerprint=templateFormFingerprint();
 const saveButton=document.getElementById('save-document-btn');if(saveButton)saveButton.disabled=true;
 const label=button.textContent;button.disabled=true;button.textContent=saving?'Guardando documento…':'Generando PDF…';
 const brandImages=[...(paper?.querySelectorAll('img.brand-emblem')||[])].map(image=>({image,src:image.getAttribute('src'),filter:image.style.filter}));
 let status=document.getElementById('pdf-status');
 if(!status){status=document.createElement('p');status.id='pdf-status';status.className='no-print no-print-area';status.setAttribute('role','status');status.style.cssText='text-align:center;padding:12px;color:#c32738;background:#fff;border-radius:8px;';button.after(status);}
 status.textContent='';status.hidden=true;
 try{
  if(typeof html2pdf!=='function')throw new Error('Motor PDF no disponible');
  // html2canvas can omit filtered SVG. Rasterize only the emblem in memory for
  // this export; restore the original source and appearance even after failure.
  for(const {image} of brandImages){await image.decode();const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;const context=canvas.getContext('2d');if(!context)throw new Error('No se pudo preparar el logo para PDF.');context.filter=getComputedStyle(image).filter;context.drawImage(image,0,0,256,256);const source=canvas.toDataURL('image/png');image.style.filter='none';image.src=source;await image.decode();}
  if(saving&&templatePDFCache?.fingerprint===templateFingerprint)await sendGeneratedPDF(templatePDFCache);else{if(saving)templateFormData=captureTemplateForm(templateKind);await generate();}if(saving){status.hidden=false;status.style.color='#22864c';status.textContent='Documento guardado. '+(templateEditing?.revision>1?'Versión '+templateEditing.revision+'. La anterior se conserva.':'Puedes verlo en Documentos generados y asignarlo a un cliente cuando quieras.');}}
 catch(error){console.error('No se pudo generar el PDF:',error);status.hidden=false;status.style.color='#c32738';status.textContent=(error instanceof Error?error.message:'No se pudo generar el PDF.')+' Tus datos se conservan.';}
 finally{for(const {image,src,filter} of brandImages){if(src!==null)image.setAttribute('src',src);image.style.filter=filter;}templateRendering=false;if(paper){paper.style.zoom=previousZoom;paper.inert=false;}updateTemplatePreview();templateSaving=false;button.disabled=false;button.textContent=label;if(saveButton)saveButton.disabled=false;}
}

prepareTemplatePreview();

function templateStatus(message,error=false){
 let status=document.getElementById('pdf-status');if(!status){status=document.createElement('p');status.id='pdf-status';status.setAttribute('role','status');status.className='no-print';status.style.cssText='width:100%;padding:12px;background:#fff;border-radius:8px;font:14px sans-serif;box-sizing:border-box;';document.querySelector('.template-tools').append(status);}
 status.hidden=false;status.style.color=error?'#c32738':'#245e3d';status.textContent=message;
}
if(templateEditRequested){templatePaper.inert=true;document.getElementById('download-btn').disabled=true;templateStatus('Cargando los datos guardados…');}
window.addEventListener('beforeunload',event=>{if(templateConnected&&(templatePending||templateSavedFingerprint!==templateFormFingerprint())){event.preventDefault();event.returnValue='';}});
