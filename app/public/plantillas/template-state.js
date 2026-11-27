// Only form values and an allowlisted rich-text tree are stored, never executable HTML.
function templateImageSource(image){
 const source=image.getAttribute('src')||'';
 if(/^data:image\/(png|jpeg|webp|gif);base64,[a-zA-Z0-9+/=\s]+$/.test(source))return source;
 if(!image.complete||!image.naturalWidth)throw new Error('Espera a que carguen las fotografías antes de guardar.');
 try{const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;canvas.getContext('2d').drawImage(image,0,0);return canvas.toDataURL('image/png');}
 catch{throw new Error('Una fotografía no se puede guardar para editar. Pégala desde un archivo de tu equipo.');}
}
const templateRichTags=new Set(['p','div','br','b','strong','i','em','u','span','img','ul','ol','li']);
function templateRichNodes(parent,budget={left:10000},depth=0){
 if(depth>20)throw new Error('El texto pegado tiene demasiados niveles de formato. Pégalo como texto simple.');
 return [...parent.childNodes].flatMap(node=>{
  if(--budget.left<0)throw new Error('El contenido pegado es demasiado extenso para editar.');
  if(node.nodeType===Node.TEXT_NODE)return [{text:node.textContent||''}];
  if(node.nodeType!==Node.ELEMENT_NODE)return [];
  const tag=node.tagName.toLowerCase();
  if(['script','style','iframe','object','embed','svg','form'].includes(tag))return [];
  if(!templateRichTags.has(tag))return templateRichNodes(node,budget,depth+1);
  const result={tag};
  if(tag==='img'){result.src=templateImageSource(node);const ratio=Math.min(1,2000/Math.max(1,node.width),2000/Math.max(1,node.height));if(node.width)result.width=Math.max(1,Math.round(node.width*ratio));if(node.height)result.height=Math.max(1,Math.round(node.height*ratio));}
  else{result.children=templateRichNodes(node,budget,depth+1);if(['left','center','right','justify'].includes(node.style.textAlign))result.align=node.style.textAlign;}
  return [result];
 });
}
function captureTemplateForm(kind){
 const root=templatePaper;if(!root)throw new Error('La plantilla no está disponible.');
 const budget={left:10000};
 const state={version:1,kind,fields:[...root.querySelectorAll('input,textarea')].map(input=>({tag:input.tagName.toLowerCase(),type:input.type,value:input.value,checked:Boolean(input.checked)})),areas:[...root.querySelectorAll('[contenteditable="true"]')].map(area=>templateRichNodes(area,budget))};
 const rows=root.querySelector('#tabla-trabajos tbody');if(rows&&kind==='orden'){if(rows.rows.length>200)throw new Error('La orden admite hasta 200 filas editables.');state.rows=rows.rows.length;}
 if(kind==='cotizacion'){const items=root.querySelector('#items');if(!items||items.rows.length<1||items.rows.length>150)throw new Error('La cotización admite entre 1 y 150 ítems.');state.rows=items.rows.length;}
 if(state.fields.length>512||state.areas.length>20||state.fields.some(field=>field.value.length>100000))throw new Error('El documento contiene demasiados campos o texto.');
 if(new TextEncoder().encode(JSON.stringify(state)).length>5*1024*1024)throw new Error('Las fotografías y campos superan 5 MB. Reduce el tamaño de las imágenes para guardar una versión editable.');
 return state;
}
function templateRichFragment(nodes,budget,depth=0){
 if(!Array.isArray(nodes)||depth>20)throw new Error('El contenido editable no es válido.');
 const fragment=document.createDocumentFragment();
 for(const node of nodes){
  if(!node||typeof node!=='object'||--budget.left<0)throw new Error('El contenido editable es demasiado extenso.');
  if(typeof node.text==='string'){fragment.append(document.createTextNode(node.text));continue;}
  if(!templateRichTags.has(node.tag))throw new Error('El contenido guardado tiene un formato no admitido.');
  const element=document.createElement(node.tag);
  if(node.tag==='img'){
   if(typeof node.src!=='string'||!/^data:image\/(png|jpeg|webp|gif);base64,[a-zA-Z0-9+/=\s]+$/.test(node.src))throw new Error('Una fotografía guardada no es válida.');
   element.src=node.src;if(Number.isInteger(node.width)&&node.width>0&&node.width<=2000)element.width=node.width;if(Number.isInteger(node.height)&&node.height>0&&node.height<=2000)element.height=node.height;
  }else{element.append(templateRichFragment(node.children||[],budget,depth+1));if(['left','center','right','justify'].includes(node.align))element.style.textAlign=node.align;}
  fragment.append(element);
 }
 return fragment;
}
function restoreTemplateForm(state,kind){
 if(!state||state.version!==1||state.kind!==kind||!Array.isArray(state.fields)||!Array.isArray(state.areas)||state.fields.length>512||state.areas.length>20)throw new Error('Los datos guardados no corresponden a esta plantilla.');
 const root=templatePaper,rows=root.querySelector('#tabla-trabajos tbody');
 if(kind==='cotizacion'){
  const items=root.querySelector('#items');if(!items||!Number.isInteger(state.rows)||state.rows<1||state.rows>150||typeof agregarItem!=='function')throw new Error('Los ítems guardados no son válidos.');
  items.replaceChildren();for(let i=0;i<state.rows;i++)agregarItem({},false);
 }
 if(rows&&kind==='orden'){
  if(!Number.isInteger(state.rows)||state.rows<0||state.rows>200||typeof addRow!=='function')throw new Error('La tabla guardada no es válida.');
  rows.replaceChildren();for(let i=0;i<state.rows;i++)addRow();
 }
 const inputs=[...root.querySelectorAll('input,textarea')],areas=[...root.querySelectorAll('[contenteditable="true"]')];
 if(inputs.length!==state.fields.length||areas.length!==state.areas.length)throw new Error('El formato de la plantilla cambió. No se puede abrir esta versión sin perder campos.');
 state.fields.forEach((field,index)=>{if(!field||field.tag!==inputs[index].tagName.toLowerCase()||field.type!==inputs[index].type||typeof field.value!=='string'||field.value.length>100000)throw new Error('Un campo guardado no es válido.');});
 const budget={left:10000},fragments=state.areas.map(nodes=>templateRichFragment(nodes,budget));
 inputs.forEach((input,index)=>{input.value=state.fields[index].value;if(input.type==='checkbox'||input.type==='radio')input.checked=Boolean(state.fields[index].checked);});
 areas.forEach((area,index)=>area.replaceChildren(fragments[index]));
 for(const input of inputs)if(input.tagName==='TEXTAREA')input.dispatchEvent(new Event('input',{bubbles:true}));
 if(typeof calcularTotal==='function')calcularTotal();
 if(kind==='cotizacion'&&typeof recalcular==='function')recalcular();
}
