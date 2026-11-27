import type {TemplateKey} from './documentTemplates'
export type TemplateFormData={version:1;kind:TemplateKey;fields:unknown[];areas:unknown[];rows?:number}
export type EditableDocument={id:string;revision:number}
export function validateTemplateDraft(value:unknown,key:TemplateKey):TemplateFormData{
 if(!value||typeof value!=='object')throw new Error('No se recibieron los campos editables.')
 const draft=value as TemplateFormData
 if(draft.version!==1||draft.kind!==key||!Array.isArray(draft.fields)||!Array.isArray(draft.areas)||draft.fields.length>512||draft.areas.length>20||new TextEncoder().encode(JSON.stringify(draft)).length>5*1024*1024)throw new Error('El formulario no es válido o supera 5 MB.')
 return draft
}
