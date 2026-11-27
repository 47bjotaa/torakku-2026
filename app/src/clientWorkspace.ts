import type {CloudCustomer} from './useCloudCollections'
import type {ArchiveFile} from './useClientArchive'
import type {TemplateFormData} from './templateDraft'

export type Vehicle={id:string;groupKey:string;model:string;plate:string;billingId?:number}
export type DocumentLink={groupKey:string;vehicleId?:string;billingId?:number}
export type LocalDocument={file:ArchiveFile;blob:Blob;form?:TemplateFormData}
export type Workspace={deletedGroups?:string[];revision:number;customers:CloudCustomer[];vehicles:Vehicle[];links:Record<string,DocumentLink>;documents:LocalDocument[];versions:LocalDocument[]}
export const emptyWorkspace=():Workspace=>({revision:0,customers:[],vehicles:[],links:{},documents:[],versions:[]})
export const normalizeClient=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toLocaleLowerCase('es')
// Only remove the exact historical RUT suffix. Never merge by first name or similarity.
export const clientName=(s:string)=>s.replace(/\s*·\s*(?:[\d.]+-[\dkK]|RUT POR CONFIRMAR)\s*$/i,'').trim()
export const clientKey=(s:string)=>normalizeClient(clientName(s))
export const plateKey=(s:string)=>s.toUpperCase().replace(/[^A-Z0-9]/g,'')
export function clientGroups(customers:CloudCustomer[]){
 const groups=new Map<string,{key:string;name:string;members:CloudCustomer[]}>()
 for(const c of customers.filter(c=>!c.deletedAt)){const key=clientKey(c.name),group=groups.get(key)??{key,name:clientName(c.name),members:[]};group.members.push(c);groups.set(key,group)}
 return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'es'))
}
export function documentLink(file:ArchiveFile,customers:CloudCustomer[],state:Workspace):DocumentLink{
 if(state.links[file.id])return state.links[file.id]
 const customer=customers.find(c=>c.id===file.customerId)
 return {groupKey:customer?clientKey(customer.name):file.customerId?clientKey(file.client):'',billingId:customer?.rut?customer.id:undefined}
}
export function clientVehicles(groupKey:string,customers:CloudCustomer[],state:Workspace):Vehicle[]{
 const explicit=state.vehicles.filter(v=>v.groupKey===groupKey),plates=new Set(explicit.map(v=>plateKey(v.plate)))
 const legacy:Vehicle[]=[]
 for(const c of customers.filter(c=>!c.deletedAt&&clientKey(c.name)===groupKey&&c.plate.trim())){const plate=plateKey(c.plate);if(plates.has(plate))continue;plates.add(plate);legacy.push({id:`existing-${c.id}`,groupKey,model:'Modelo por confirmar',plate:c.plate.toUpperCase(),billingId:c.rut?c.id:undefined})}
 return [...explicit,...legacy]
}
export function validateVehicle(vehicle:Vehicle,existing:Vehicle[]){
 if(!vehicle.model.trim()||vehicle.model.length>80||!/^[A-Z0-9]{4,10}$/.test(plateKey(vehicle.plate)))throw new Error('Indica el modelo y una patente válida de 4 a 10 caracteres.')
 if(existing.some(v=>v.id!==vehicle.id&&plateKey(v.plate)===plateKey(vehicle.plate)))throw new Error('Esa patente ya está registrada. Revisa el vehículo existente.')
}
export const localClientPreview=()=>import.meta.env.DEV&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&location.pathname==='/gestion/prueba-clientes'

// IndexedDB keeps local PDFs out of localStorage and out of Supabase. One transaction
// checks the revision and writes the entire change, including assignment metadata.
async function openDatabase(){return new Promise<IDBDatabase>((resolve,reject)=>{const request=indexedDB.open('torakku-client-workspace-preview-v1',1);request.onupgradeneeded=()=>request.result.createObjectStore('workspaces');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(new Error('No se pudo abrir el almacenamiento local.'))})}
export async function readWorkspace(account:string){const db=await openDatabase();try{return await new Promise<Workspace>((resolve,reject)=>{const tx=db.transaction('workspaces','readonly'),request=tx.objectStore('workspaces').get(account);request.onsuccess=()=>resolve(request.result??emptyWorkspace());request.onerror=()=>reject(new Error('No se pudo leer la prueba local.'))})}finally{db.close()}}
export async function writeWorkspace(account:string,previous:Workspace,next:Workspace){const db=await openDatabase();try{return await new Promise<Workspace>((resolve,reject)=>{const tx=db.transaction('workspaces','readwrite'),store=tx.objectStore('workspaces'),request=store.get(account);let conflict=false;const saved={...next,revision:previous.revision+1};request.onsuccess=()=>{if((request.result?.revision??0)!==previous.revision){conflict=true;tx.abort();return}store.put(saved,account)};tx.oncomplete=()=>resolve(saved);tx.onabort=tx.onerror=()=>reject(new Error(conflict?'La prueba cambió en otra pestaña. Recarga antes de continuar.':'No se pudo guardar en este navegador. Revisa el espacio disponible.'))})}finally{db.close()}}
