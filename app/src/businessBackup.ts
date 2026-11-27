import {supabase} from './lib/supabase'
type Snapshot={schema_version:number;created_at:string;objects:{bucket:string;path:string}[];documents:{storage_path:string}[];document_versions?:{storage_path:string}[];[key:string]:unknown}
export async function downloadBusinessBackup(onProgress:(message:string)=>void){
 if(!supabase)throw new Error('Falta configurar Supabase.')
 onProgress('Preparando los datos…')
 const snapshot=await supabase.rpc('business_backup_snapshot')
 if(snapshot.error)throw new Error('No se pudo preparar el respaldo. Revisa tu acceso y la actualización de Supabase.')
 const data=snapshot.data as Snapshot
 const {zip,strToU8}=await import('fflate'),files:Record<string,Uint8Array>={}
 const checksums:Record<string,string>={},seen=new Set<string>()
 const add=async(path:string,bytes:Uint8Array)=>{if(seen.has(path))throw new Error('El respaldo contiene rutas duplicadas.');seen.add(path);const hash=await crypto.subtle.digest('SHA-256',new Uint8Array(bytes));checksums[path]=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');files[path]=bytes}
 await add('data.json',strToU8(JSON.stringify(data,null,2)))
 const registered=new Set(data.objects.filter(o=>o.bucket==='client-documents').map(o=>o.path))
 if([...data.documents,...(data.document_versions??[])].some(d=>!registered.has(d.storage_path)))throw new Error('Hay documentos sin su PDF. El respaldo no se marcará como completo.')
 let size=0
 for(let i=0;i<data.objects.length;i++){
  const object=data.objects[i]
  if(!['client-documents','product-images'].includes(object.bucket)||object.path.split('/').some(part=>!part||part==='.'||part==='..')||object.path.includes('\\'))throw new Error('Ruta de archivo inválida en el respaldo.')
  onProgress(`Descargando archivo ${i+1} de ${data.objects.length}…`)
  const result=await supabase.storage.from(object.bucket).download(object.path)
  if(result.error||!result.data)throw new Error('No se pudo descargar un archivo. Reintenta el respaldo completo.')
  size+=result.data.size;if(size>350*1024*1024)throw new Error('El respaldo supera 350 MB. Utiliza el respaldo desde el equipo administrador.')
  await add('storage/'+object.bucket+'/'+object.path,new Uint8Array(await result.data.arrayBuffer()))
 }
 files['checksums.json']=strToU8(JSON.stringify(checksums,null,2))
 files['LEEME.txt']=strToU8('Respaldo Torakku: datos y archivos privados. Guardar en una ubicación segura. No contiene contraseñas ni claves API. Verificar con scripts/backup-business.py --verify archivo.zip. Para recuperar, usar la guía app/OPERACION.md sobre una instancia separada antes de reemplazar producción.')
 onProgress('Generando el respaldo…')
 const bytes=await new Promise<Uint8Array>((resolve,reject)=>zip(files,{level:1},(error,result)=>error?reject(error):resolve(result)))
 const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/zip'})),link=document.createElement('a')
 link.href=url;link.download='Torakku-respaldo-'+new Date().toISOString().replace(/[:.]/g,'-')+'.zip';document.body.append(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000)
 onProgress('Respaldo descargado. Guárdalo en una ubicación segura.')
}
