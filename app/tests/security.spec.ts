import {test,expect,type Page} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {unzipSync,strFromU8} from 'fflate'

test('orden muestra subtotal, descuento, neto e IVA y descarga el resultado',async({page},testInfo)=>{
 await page.goto('/plantillas/Ot.html')
 const price=page.locator('#tabla-trabajos tbody .table-price-input').first()
 await price.fill('100000');await page.locator('#descuento-input').fill('10000')
 await expect(page.locator('#neto-display')).toHaveText('$100.000')
 await expect(page.locator('#neto-descuento-display')).toHaveText('$90.000')
 await expect(page.locator('#iva-display')).toHaveText('$17.100')
 await expect(page.locator('#total-display')).toHaveText('$107.100')
 await expect(page.locator('tfoot tr')).toHaveCount(5)
 const download=page.waitForEvent('download');await page.locator('#download-btn').click();await (await download).saveAs(testInfo.outputPath('neto-con-descuento.pdf'))
 await page.locator('#descuento-input').fill('200000');await expect(page.locator('#neto-descuento-display')).toHaveText('$0');await expect(page.locator('#total-display')).toHaveText('$0')
})

for(const width of [390,1440])test('papelera restaura versiones y asignaciones, confirma borrado y reintenta Storage: '+width,async({page},testInfo)=>{
 test.skip(Boolean(process.env.TORAKKU_TEST_DEV),'Verifica el flujo compartido de producción.')
 test.setTimeout(45000)
 await page.setViewportSize({width,height:900})
 const id='00000000-0000-0000-0000-000000000091'
 const documents:DocumentStore={customers:[{id:101,name:'Transportes Papelera',rut:'12.345.678-5',phone:'',plate:'TB56JJ'}],documents:[{id,customer_id:101,customer_name:'Transportes Papelera',filename:'OT con versiones.pdf',storage_path:'2026/12/version-2.pdf',document_date:'2026-12-15',template_key:'orden',editable:true,revision:2},{id:'00000000-0000-0000-0000-000000000092',customer_name:'Documento sin asignar',filename:'OT conservar.pdf',storage_path:'2026/12/conservar.pdf',document_date:'2026-12-15',template_key:'orden',editable:true,revision:1}],versions:[{id,document_id:id,revision:1,storage_path:'2026/12/version-1.pdf'},{id:'00000000-0000-0000-0000-000000000093',document_id:id,revision:2,storage_path:'2026/12/version-2.pdf'}],uploads:0,failOnce:false}
 const {calls}=await backend(page,{documents});await login(page)
 if(width<900)await page.getByRole('button',{name:'Abrir menú',exact:true}).click()
 await page.locator('nav').getByRole('button',{name:'Documentos',exact:true}).click()
 await page.locator('.document-card').first().getByRole('button',{name:/Ver documentos generados/}).click()
 const active=()=>page.locator('.cw-documents .cw-document').filter({hasText:'OT con versiones.pdf'})
 const trash=page.getByRole('region',{name:'Papelera de documentos'})
 await active().getByRole('button',{name:'Cambiar asignación',exact:true}).click();await page.getByRole('dialog').getByLabel('Vehículo',{exact:true}).selectOption({label:'Modelo por confirmar · TB56JJ'});await page.getByRole('dialog').getByLabel('RUT del documento',{exact:true}).selectOption('101');await page.getByRole('button',{name:'Guardar asignación',exact:true}).click();await expect(active()).toContainText('TB56JJ')
 await active().getByRole('button',{name:'Eliminar',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Cancelar',exact:true}).click();await expect(active()).toHaveCount(1)
 await active().getByRole('button',{name:'Eliminar',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Mover a la papelera',exact:true}).click();await expect(active()).toHaveCount(0);await expect(trash).toContainText('OT con versiones.pdf')
 await trash.getByRole('button',{name:'Restaurar',exact:true}).click();await expect(active()).toContainText('Versión 2');await expect(active()).toContainText('TB56JJ');await expect(active()).toContainText('12.345.678-5');await expect(active()).toContainText('Transportes Papelera')
 await active().getByRole('button',{name:'Versiones',exact:true}).click();await expect(page.getByRole('dialog').getByRole('link')).toHaveCount(2);await page.getByRole('button',{name:'Cerrar historial'}).click()
 await active().getByRole('button',{name:'Eliminar',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Mover a la papelera',exact:true}).click();await expect(active()).toHaveCount(0)
 await trash.getByRole('button',{name:'Eliminar definitivamente',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Cancelar',exact:true}).click();await expect(trash).toContainText('OT con versiones.pdf')
 documents.purgeFailOnce=true
 await trash.getByRole('button',{name:'Eliminar definitivamente',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Eliminar definitivamente',exact:true}).click();await expect(trash.getByRole('button',{name:'Reintentar eliminación pendiente'})).toBeVisible()
 await trash.getByRole('button',{name:'Reintentar eliminación pendiente'}).click();await expect(trash).toContainText('La papelera está vacía.');await expect(trash.getByRole('button',{name:'Reintentar eliminación pendiente'})).toHaveCount(0)
 expect(documents.documents.map(d=>d.filename)).toEqual(['OT conservar.pdf']);expect(documents.versions).toHaveLength(0);expect(calls.filter(c=>c.name==='queue_document_purge').map(c=>c.body.p_ids)).toEqual([[id],[]])
 expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
 await page.screenshot({path:testInfo.outputPath('papelera-'+width+'.png'),fullPage:true})
})
const uid='00000000-0000-0000-0000-000000000001'
const user={id:uid,aud:'authenticated',role:'authenticated',email:'prueba@example.com',created_at:'2026-01-01T00:00:00Z',app_metadata:{provider:'email'},user_metadata:{},factors:[]}
const token=(aal='aal1')=>['eyJhbGciOiJIUzI1NiJ9',Buffer.from(JSON.stringify({sub:uid,aud:'authenticated',role:'authenticated',exp:Math.floor(Date.now()/1000)+3600,iat:Math.floor(Date.now()/1000),aal,amr:[{method:'password',timestamp:Math.floor(Date.now()/1000)}]})).toString('base64url'),'test-signature'].join('.')
type DocumentStore={purgeFailOnce?:boolean;versions?:Record<string,unknown>[];customers:Record<string,unknown>[];documents:Record<string,unknown>[];uploads:number;failOnce:boolean}
async function backend(page:Page,{upgraded=true,mfa=false,parts=false,initialStock=null as number|null,documents=undefined as DocumentStore|undefined}={}){
 let assurance='aal1'
 const activeUser={...user,factors:mfa?[{id:'10000000-0000-0000-0000-000000000001',factor_type:'totp',status:'verified',friendly_name:'Prueba MFA',created_at:'2026-01-01T00:00:00Z',updated_at:'2026-01-01T00:00:00Z'}]:[]}
 const calls:{name:string;body:Record<string,unknown>}[]=[],movements:Record<string,unknown>[]=[]
 let shared={revision:0,payload:{vehicles:[] as Record<string,unknown>[],links:{} as Record<string,Record<string,unknown>>,deletedGroups:[] as string[]}}
 const sharedMemo=new Map<string,unknown>();const purgeJobs=new Map<string,{id:string;storage_path:string}>()
 const customerGroup=(name:unknown)=>String(name??'').replace(/\s*·\s*(?:[\d.]+-[\dkK]|RUT POR CONFIRMAR)\s*$/i,'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase()
 const partRecord={id:'test-part',name:'Bomba de prueba',code:'TEST-1',supplier:'Prueba',models:['Actros'],image_url:'',base_cost:10000,supplier_discount:0,markup_percent:30,location:'A31.1',stock:initialStock,minimum_stock:2,source_data:{id:'test-part'},version:'00000000-0000-0000-0000-000000000007'};const stockHistory:Record<string,unknown>[]=[],stockRequests=new Map<string,unknown>();let stockSequence=8
 await page.routeWebSocket('**',socket=>socket.close())
 await page.route('https://**/*',async route=>{
  const request=route.request(),url=new URL(request.url())
  // No real API or authentication request leaves this test browser.
  if(!url.hostname.endsWith('.supabase.co'))return route.abort()
  const reply=(data:unknown,status=200,headers:Record<string,string>={})=>route.fulfill({status,contentType:'application/json',headers,body:JSON.stringify(data)})
  if(request.method()==='OPTIONS')return reply({},200)
  if(url.pathname==='/auth/v1/token')return reply({access_token:token(assurance),refresh_token:'test-refresh',expires_in:3600,token_type:'bearer',user:activeUser})
  if(url.pathname==='/auth/v1/user')return reply(activeUser)
  if(url.pathname.endsWith('/challenge'))return reply({id:'20000000-0000-0000-0000-000000000001',expires_at:Math.floor(Date.now()/1000)+300})
  if(url.pathname.endsWith('/verify')){assurance='aal2';return reply({access_token:token(assurance),refresh_token:'test-refresh',expires_in:3600,token_type:'bearer',user:activeUser})}
  if(url.pathname==='/auth/v1/recover'){calls.push({name:'recover',body:request.postDataJSON()});return reply({})}
  if(url.pathname==='/auth/v1/logout')return reply({})
  if(url.pathname==='/rest/v1/staff_members')return reply({user_id:uid})
  if(url.pathname==='/rest/v1/document_purge_jobs')return reply([],200,{'content-range':'*/'+purgeJobs.size})
  if(url.pathname==='/rest/v1/catalog_products')return reply([{id:'public-part',name:'Bomba de agua de prueba',code:'17959',models:['Actros'],image:'',price:251924}])
  if(documents){
   if(url.pathname==='/rest/v1/customers')return reply(documents.customers)
   if(url.pathname==='/rest/v1/documents')return reply(documents.documents)
   if(url.pathname==='/rest/v1/document_versions'){
    const id=url.searchParams.get('document_id')?.replace(/^eq\./,''),revision=url.searchParams.get('revision')?.replace(/^eq\./,'');const rows=(documents.versions??[]).filter(v=>(!id||v.document_id===id)&&(!revision||String(v.revision)===revision)).sort((a,b)=>Number(b.revision)-Number(a.revision));return reply(request.headers()['accept']?.includes('vnd.pgrst.object')?rows[0]:rows)
   }
   if(url.pathname==='/storage/v1/object/client-documents'&&request.method()==='DELETE'){if(documents.purgeFailOnce){documents.purgeFailOnce=false;return reply({message:'Storage unavailable'},500)}return reply([])}
   if(url.pathname.startsWith('/storage/v1/object/sign/'))return reply(request.postDataJSON().paths.map((path:string)=>({path,signedURL:'/object/sign/client-documents/'+path+'?token=test'})))
   if(url.pathname.startsWith('/storage/v1/object/client-documents/')&&request.method()==='POST'){documents.uploads++;return reply({Key:'client-documents/test.pdf'})}
  }
  if(url.pathname==='/rest/v1/products')return reply(parts?[partRecord]:[])
  if(url.pathname==='/rest/v1/product_stock_movements')return reply([...stockHistory].reverse())
  if(url.pathname==='/rest/v1/cash_movements')return reply(movements)
  if(url.pathname.startsWith('/rest/v1/rpc/')){
   const name=url.pathname.split('/').pop()!,body=request.postDataJSON()??{};calls.push({name,body})
   if(name==='move_product_stock'){
    const requestId=String(body.p_request_id);if(stockRequests.has(requestId))return reply(stockRequests.get(requestId))
    if(body.p_expected_version!==partRecord.version)return reply({message:'El stock cambió en otro equipo'},400)
    const kind=String(body.p_kind),quantity=Number(body.p_quantity),before=partRecord.stock,next=kind==='adjustment'?quantity:kind==='entry'?(before??0)+quantity:(before??0)-quantity
    if(next<0)return reply({message:'No hay stock suficiente'},400)
    partRecord.stock=next;partRecord.version='00000000-0000-0000-0000-'+String(stockSequence++).padStart(12,'0');stockHistory.push({id:String(stockSequence),kind,quantity,before_stock:before,after_stock:next,created_at:new Date().toISOString()});const result={stock:next,version:partRecord.version};stockRequests.set(requestId,result);return reply(result)
   }
   if(documents&&['register_documents','register_generated_document','register_editable_document'].includes(name)){
    const rows=(name==='register_documents'?body.p_documents:[{...body.p_document as object,template_key:body.p_template_key,editable:name==='register_editable_document',revision:1}]) as Record<string,unknown>[]
    for(const row of rows)if(!documents.documents.some(d=>d.id===row.id))documents.documents.push({...row,deleted_at:null})
    documents.versions??=[];if(name==='register_editable_document'&&!documents.versions.some(v=>v.id===rows[0].id))documents.versions.push({...rows[0],document_id:rows[0].id,form_data:body.p_form_data,saved_at:new Date().toISOString()})
    if(documents.failOnce){documents.failOnce=false;return reply({message:'Respuesta perdida tras guardar'},500)}
    return reply(name==='register_editable_document'?{document_id:rows[0].id,revision:1}:null)
   }
   if(documents&&name==='save_generated_revision'){
    documents.versions??=[];const previous=documents.versions.find(v=>v.id===body.p_revision_id)
    if(previous)return reply({document_id:previous.document_id,revision:previous.revision})
    const doc=documents.documents.find(d=>d.id===body.p_document_id)!
    if(doc.revision!==body.p_expected_revision)return reply({message:'El documento cambió en otro equipo. Vuelve a abrir la versión más reciente'},409)
    const revision=Number(doc.revision)+1;documents.versions.push({id:body.p_revision_id,document_id:doc.id,revision,filename:body.p_filename,storage_path:body.p_storage_path,form_data:body.p_form_data,saved_at:new Date().toISOString()});doc.revision=revision;doc.filename=body.p_filename;doc.storage_path=body.p_storage_path;doc.revision_updated_at=new Date().toISOString()
    if(documents.failOnce){documents.failOnce=false;return reply({message:'Respuesta perdida tras editar'},500)}
    return reply({document_id:doc.id,revision})
   }
   if(documents&&name==='assign_generated_document'){const doc=documents.documents.find(d=>d.id===body.p_id)!,client=documents.customers.find(c=>c.id===body.p_customer_id)!;doc.customer_id=client.id;doc.customer_name=client.name;return reply(null)}
   if(documents&&name==='save_customers'){for(const row of body.p_changes as Record<string,unknown>[])documents.customers.push({...row,version:'test-version',created_at:new Date().toISOString()});return reply({})}
   if(name==='save_products')return reply({'test-part':'00000000-0000-0000-0000-000000000008'})
   if(name==='torakku_security_version')return upgraded?reply(4):reply({message:'missing'},404)
   if(documents&&name==='set_workspace_document_deleted'){const doc=documents.documents.find(d=>d.id===body.p_id);if(!doc)return reply({message:'Unavailable'},404);doc.deleted_at=body.p_deleted?new Date().toISOString():null;shared.revision++;return reply(null)}
   if(documents&&name==='queue_document_purge'){const ids=body.p_ids as string[];for(const id of ids){const doc=documents.documents.find(d=>d.id===id);if(doc&&!doc.deleted_at)return reply({message:'Restored'},409);if(doc){purgeJobs.set(id,{id,storage_path:String(doc.storage_path)});for(const v of documents.versions??[])if(v.document_id===id)purgeJobs.set(String(v.id),{id:String(v.id),storage_path:String(v.storage_path)});delete shared.payload.links[id]}}documents.documents=documents.documents.filter(d=>!ids.includes(String(d.id)));documents.versions=documents.versions?.filter(v=>!ids.includes(String(v.document_id)));shared.revision++;return reply([...purgeJobs.values()])}
   if(name==='complete_document_purge'){for(const id of body.p_ids as string[])purgeJobs.delete(id);return reply(null)}
   if(name==='get_client_workspace')return reply(shared)
   if(name==='save_client_workspace'){
    const id=String(body.p_request_id);if(sharedMemo.has(id))return reply(sharedMemo.get(id))
    if(body.p_expected_revision!==shared.revision)return reply({message:'La ficha cambió en otro equipo'},409)
    if(documents){for(const c of body.p_customers as Record<string,unknown>[])if(!documents.customers.some(old=>old.id===c.id))documents.customers.push({...c,created_at:new Date().toISOString()});const payload=body.p_payload as typeof shared.payload;for(const [docId,link] of Object.entries(payload.links)){const doc=documents.documents.find(d=>d.id===docId);if(!doc)continue;const owner=documents.customers.find(c=>c.id===link.billingId)??documents.customers.find(c=>customerGroup(c.name)===link.groupKey);doc.customer_id=owner?.id;doc.customer_name=owner?.name??'Documento sin asignar'}}
    shared={revision:shared.revision+1,payload:body.p_payload as typeof shared.payload};const result={revision:shared.revision};sharedMemo.set(id,result);return reply(result)
   }
   if(documents&&name==='save_workspace_document'){
    const requestId=String(body.p_request_id);if(sharedMemo.has(requestId))return reply(sharedMemo.get(requestId))
    if(body.p_expected_workspace_revision!==shared.revision)return reply({message:'La ficha cambió en otro equipo'},409)
    const row=body.p_document as Record<string,unknown>,editing=body.p_editing as {id:string;revision:number}|null,link=body.p_link as Record<string,unknown>|null
    let doc=editing?documents.documents.find(d=>d.id===editing.id):undefined
    if(editing&&doc?.revision!==editing.revision)return reply({message:'El documento cambió en otro equipo'},409)
    if(!doc){doc={...row,template_key:body.p_template_key,editable:Boolean(body.p_template_key),revision:1};documents.documents.push(doc)}else{doc.revision=Number(doc.revision)+1;doc.filename=row.filename;doc.storage_path=row.storage_path;doc.revision_updated_at=new Date().toISOString()}
    documents.versions??=[];if(body.p_template_key)documents.versions.push({...row,id:row.id,document_id:doc.id,revision:doc.revision,form_data:body.p_form_data,saved_at:new Date().toISOString()})
    if(link){shared.payload.links[String(doc.id)]=link;const owner=documents.customers.find(c=>c.id===link.billingId)??documents.customers.find(c=>customerGroup(c.name)===link.groupKey);doc.customer_id=owner?.id;doc.customer_name=owner?.name??'Documento sin asignar'}
    shared.revision++;const result={document_id:doc.id,revision:doc.revision,workspace_revision:shared.revision};sharedMemo.set(requestId,result)
    if(documents.failOnce){documents.failOnce=false;return reply({message:'Respuesta perdida tras guardar'},500)}return reply(result)
   }
   if(name==='business_backup_snapshot')return reply({schema_version:4,created_at:new Date().toISOString(),objects:[],products:[],catalog_products:[],customers:[],documents:[],cash_movements:[],audit_events:[],document_purge_jobs:[],staff_members:[]})
   if(name==='record_cash_movement'){await new Promise(resolve=>setTimeout(resolve,300));movements.push({id:1,description:body.p_description,amount:body.p_amount,movement_date:'2026-11-26',request_id:body.p_request_id});return reply(1)}
   if(name==='reverse_cash_movement'){movements.push({id:2,description:'Anulación: Prueba de caja',amount:-5000,movement_date:'2026-11-26',reverses_movement_id:1});return reply(2)}
   return reply(null)
  }
  if(url.pathname.startsWith('/rest/v1/'))return reply([])
  return reply({message:'Unexpected mocked request'},400)
 })
 return {calls,movements}
}
async function openWorkspace(page:Page){await page.goto(process.env.TORAKKU_TEST_DEV?'/gestion/prueba-clientes':'/gestion');if(!process.env.TORAKKU_TEST_DEV){const menu=page.getByRole('button',{name:'Abrir menú',exact:true});if((page.viewportSize()?.width??1440)<900)await menu.click();await page.locator('nav').getByRole('button',{name:'Clientes',exact:true}).click()}}
async function login(page:Page){await page.goto('/gestion');await page.getByLabel('Correo',{exact:true}).fill('prueba@example.com');await page.getByLabel('Contraseña',{exact:true}).fill('Contraseña ficticia 123!');await page.getByRole('button',{name:'Ingresar',exact:true}).click()}

test('sin sesión no carga tablas administrativas; recuperación usa /gestion',async({page})=>{
 const {calls}=await backend(page);await page.goto('/gestion');await expect(page.getByRole('heading',{name:'Administración'})).toBeVisible();expect(calls.filter(c=>c.name==='torakku_security_version')).toHaveLength(0)
 await page.getByRole('button',{name:'Olvidé mi contraseña'}).click();await page.getByLabel('Correo',{exact:true}).fill('prueba@example.com');await page.getByRole('button',{name:'Enviar enlace'}).click();await expect(page.getByRole('status')).toContainText('Si el correo tiene una cuenta');expect(calls.filter(c=>c.name==='recover')).toHaveLength(1)
})
test('bloquea administración si falta la migración, sin cargar el negocio',async({page})=>{
 const {calls}=await backend(page,{upgraded:false});await login(page);await expect(page.getByRole('alert')).toContainText('falta aplicar la actualización');await expect(page.getByRole('button',{name:'Reintentar',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Mi cuenta',exact:true})).toHaveCount(0);expect(calls.some(c=>c.name==='record_cash_movement')).toBe(false)
})
test('caja evita doble envío y conserva el original al anular',async({page})=>{
 const {calls}=await backend(page);await login(page);await page.locator('nav').getByRole('button',{name:'Caja y cobros',exact:true}).click();await page.getByRole('button',{name:'Nuevo movimiento'}).click();await page.getByLabel('Descripción',{exact:true}).fill('Prueba de caja');await page.getByLabel('Monto',{exact:true}).fill('5000');await page.getByRole('button',{name:'Guardar registro'}).click();await expect(page.getByRole('button',{name:'Guardando…'})).toBeDisabled();await expect(page.getByText('Movimiento guardado.',{exact:true})).toBeVisible();expect(calls.filter(c=>c.name==='record_cash_movement')).toHaveLength(1);expect(calls.find(c=>c.name==='record_cash_movement')!.body.p_request_id).toMatch(/^[a-f0-9-]{36}$/)
 page.on('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Anular',exact:true}).click();await expect(page.getByText('Anulación: Prueba de caja',{exact:true})).toBeVisible();await expect(page.getByText('Prueba de caja',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Anular',exact:true})).toHaveCount(0)
})
test('avisa antes de descartar un cliente y mantiene seis opciones de navegación',async({page})=>{
 await backend(page);await login(page);await page.locator('nav').getByRole('button',{name:'Clientes',exact:true}).click();await expect(page.locator('nav button')).toHaveCount(6);await page.getByRole('button',{name:'Nuevo cliente'}).click();{await page.getByLabel('Nombre del cliente').fill('Cliente sin guardar');await page.getByRole('dialog').getByRole('button',{name:'Cancelar',exact:true}).click();await expect(page.getByRole('alertdialog')).toBeVisible();await page.getByRole('button',{name:'Seguir editando',exact:true}).click();await expect(page.getByLabel('Nombre del cliente')).toHaveValue('Cliente sin guardar');return}await page.getByLabel('Cliente o empresa',{exact:true}).fill('Cliente sin guardar');const dialog=page.waitForEvent('dialog'),click=page.getByRole('button',{name:'Cancelar',exact:true}).click();const confirmation=await dialog;expect(confirmation.message()).toContain('sin guardar');await confirmation.dismiss();await click;await expect(page.getByLabel('Cliente o empresa',{exact:true})).toHaveValue('Cliente sin guardar')
})

test('descarga un respaldo íntegro sin incluir credenciales',async({page},testInfo)=>{
 await backend(page);await login(page);await page.getByRole('button',{name:'Mi cuenta',exact:true}).click()
 const downloading=page.waitForEvent('download');await page.getByRole('button',{name:'Descargar respaldo completo'}).click();const download=await downloading,path=testInfo.outputPath('respaldo.zip');await download.saveAs(path)
 const files=unzipSync(await readFile(path)),data=strFromU8(files['data.json']),manifest=JSON.parse(strFromU8(files['checksums.json']))
 expect(JSON.parse(data).schema_version).toBe(4);expect(manifest['data.json']).toMatch(/^[a-f0-9]{64}$/);expect(data).not.toContain('access_token');expect(data).not.toContain('refresh_token');expect(data).not.toContain('PUBLISHABLE_KEY')
})

for(const filename of ['Ot.html','OT para Imprimir.html','informe tecnico.html','peritaje_tecnico.html']){
 test('plantilla conserva descarga PDF: '+filename,async({page},testInfo)=>{
  test.setTimeout(45000)
  await page.route('https://**/*',route=>route.abort())
  page.on('dialog',dialog=>dialog.accept('Prueba_Torakku'))
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message))
  const response=await page.goto('/plantillas/'+encodeURIComponent(filename))
  expect(response!.headers()['content-security-policy']).toContain("script-src 'self';")
  await expect(page.locator('#download-btn')).toBeVisible()
  expect(await page.evaluate(()=>typeof (window as unknown as {html2pdf:unknown}).html2pdf)).toBe('function')
  // Un script que no pertenece a la plantilla queda bloqueado por CSP.
  expect(await page.evaluate(()=>{const script=document.createElement('script');script.textContent='window.injected=true';document.body.append(script);return Boolean((window as unknown as {injected:boolean}).injected)})).toBe(false)
  await page.locator('textarea').first().fill('Revisión de prueba.\nObservaciones del taller.');if(['Ot.html','OT para Imprimir.html'].includes(filename))await page.locator('tbody .table-price-input').first().fill('10000')
  if(filename==='informe tecnico.html')await page.locator('textarea').first().fill('<img src=x onerror="window.injected=true">\nTexto de prueba')
  const downloading=page.waitForEvent('download')
  await page.locator('#download-btn').click()
  const download=await downloading,path=testInfo.outputPath(filename+'.pdf');await download.saveAs(path)
  const bytes=await readFile(path);expect(bytes.subarray(0,5).toString()).toBe('%PDF-');expect(bytes.length).toBeGreaterThan(1000);expect(errors).toEqual([])
 })
}

test('ingreso con correo y contraseña sin pedir QR ni códigos',async({page})=>{
 await backend(page,{mfa:true});await login(page);await expect(page.getByRole('button',{name:'Mi cuenta',exact:true})).toBeVisible();await expect(page.getByLabel('Código de tu aplicación',{exact:true})).toHaveCount(0)
 await page.getByRole('button',{name:'Mi cuenta',exact:true}).click();await expect(page.getByRole('button',{name:'Descargar respaldo completo'})).toBeVisible();await expect(page.getByRole('button',{name:'Activar segundo factor'})).toHaveCount(0)
})

test('ficha conserva confirmación propia y guarda la ubicación',async({page},testInfo)=>{
 const {calls}=await backend(page,{parts:true});await login(page);await page.locator('nav').getByRole('button',{name:'Repuestos',exact:true}).click()
 const nativeDialogs:string[]=[];page.on('dialog',dialog=>{nativeDialogs.push(dialog.message());void dialog.dismiss()})
 await page.getByRole('button',{name:'Editar',exact:true}).click();await page.getByRole('button',{name:'Cerrar ficha',exact:true}).click();await expect(page.locator('.part-editor')).not.toBeVisible()
 await page.getByRole('button',{name:'Editar',exact:true}).click();await expect(page.getByLabel('Stock mínimo',{exact:true})).toHaveCount(0);await page.getByLabel('Nombre',{exact:true}).fill('Bomba editada');await page.getByLabel('Ubicación',{exact:true}).fill('A1.1')
 await page.getByRole('button',{name:'Cerrar ficha',exact:true}).click();await expect(page.getByRole('dialog',{name:'¿Salir sin guardar?',exact:true})).toBeVisible();await page.screenshot({animations:'disabled',path:testInfo.outputPath('confirmacion.png')});await page.getByRole('button',{name:'Seguir editando',exact:true}).click();await expect(page.getByLabel('Nombre',{exact:true})).toHaveValue('Bomba editada')
 await page.getByRole('button',{name:'Guardar y actualizar catálogo',exact:true}).click();await expect(page.locator('.part-editor')).not.toBeVisible();expect(nativeDialogs).toEqual([])
 const saved=calls.find(c=>c.name==='save_products')!.body.p_products as {stock:null;location:string}[];expect(saved[0].stock).toBe(null);expect(saved[0].location).toBe('A1.1')
})
test('Escape permite descartar cambios sin alertas del navegador',async({page})=>{
 await backend(page,{parts:true});await login(page);await page.locator('nav').getByRole('button',{name:'Repuestos',exact:true}).click();await page.getByRole('button',{name:'Editar',exact:true}).click();await page.getByLabel('Nombre',{exact:true}).fill('Cambio sin guardar');await page.keyboard.press('Escape');await page.getByRole('button',{name:'Salir sin guardar',exact:true}).click();await expect(page.locator('.part-editor')).not.toBeVisible();await page.getByRole('button',{name:'Editar',exact:true}).click();await expect(page.getByLabel('Nombre',{exact:true})).toHaveValue('Bomba de prueba')
})
test('cantidades se guardan y Excel conserva precios con las tres columnas de stock',async({page},testInfo)=>{
 const {calls}=await backend(page,{parts:true,initialStock:8});await login(page);await page.locator('nav').getByRole('button',{name:'Repuestos',exact:true}).click()
 await page.getByRole('button',{name:'Editar',exact:true}).click();await expect(page.getByLabel('Cantidad actual',{exact:true})).toHaveValue('8');await expect(page.getByLabel('Cantidad total',{exact:true})).toHaveValue('');await expect(page.getByLabel('Reposición',{exact:true})).toHaveValue('—')
 await page.getByLabel('Cantidad total',{exact:true}).fill('10');await expect(page.getByLabel('Reposición',{exact:true})).toHaveValue('2')
 await page.getByLabel('Cantidad actual',{exact:true}).fill('12');await expect(page.getByLabel('Reposición',{exact:true})).toHaveValue('0');await page.getByLabel('Cantidad actual',{exact:true}).fill('8')
 await page.getByLabel('Reposición',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({animations:'disabled',path:testInfo.outputPath('cantidades-en-ficha.png')})
 await page.getByRole('button',{name:'Guardar y actualizar catálogo',exact:true}).click();await expect(page.locator('.part-editor')).not.toBeVisible()
 const saved=calls.find(c=>c.name==='save_products')!.body.p_products as {stock:number;source_data:{cantidadTotal:number}}[];expect(saved[0].stock).toBe(8);expect(saved[0].source_data.cantidadTotal).toBe(10)
 const downloading=page.waitForEvent('download');await page.getByRole('button',{name:'Descargar Excel',exact:true}).click();const download=await downloading,path=testInfo.outputPath('repuestos-cantidades.xlsx');await download.saveAs(path)
 const zip=unzipSync(await readFile(path)),sheet=strFromU8(zip['xl/worksheets/sheet1.xml'])
 expect(sheet).toContain('Cantidad total');expect(sheet).toContain('Cantidad actual');expect(sheet).toContain('Reposición');expect(sheet).toContain('r="M5" s="3"><v>10</v>');expect(sheet).toContain('r="N5" s="3"><v>8</v>');expect(sheet).toContain('MAX(0,M5-N5)');expect(sheet).toContain('<v>2</v>');expect(sheet).toContain('<f>J5*1.19</f>')
 await page.getByRole('button',{name:'Editar',exact:true}).click();await expect(page.getByLabel('Cantidad total',{exact:true})).toHaveValue('10');await expect(page.getByLabel('Cantidad actual',{exact:true})).toHaveValue('8');await expect(page.getByLabel('Reposición',{exact:true})).toHaveValue('2')
})

test('modo claro persiste al recargar y distingue stock y ubicación',async({page},testInfo)=>{
 await backend(page,{parts:true,initialStock:5});await login(page);await page.locator('nav').getByRole('button',{name:'Repuestos',exact:true}).click();await expect(page.locator('.inventory-badge.stock-available')).toContainText('5');await expect(page.locator('.inventory-badge.warehouse-location')).toContainText('A31.1');await expect(page.locator('.inventory-badge svg')).toHaveCount(2)
 await page.getByRole('button',{name:'Activar modo claro',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','light');expect(await page.evaluate(()=>getComputedStyle(document.documentElement).backgroundColor)).toBe('rgb(244, 246, 249)');await page.screenshot({animations:'disabled',path:testInfo.outputPath('gestion-clara.png')})
 await page.getByRole('button',{name:'Editar',exact:true}).click();await page.getByLabel('Cantidad actual',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({animations:'disabled',path:testInfo.outputPath('ficha-clara.png')});await page.getByRole('button',{name:'Cerrar ficha',exact:true}).click()
 await page.reload();await expect(page.getByRole('button',{name:'Activar modo oscuro',exact:true})).toBeVisible();await expect(page.locator('html')).toHaveAttribute('data-theme','light');await page.getByRole('button',{name:'Activar modo oscuro',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');await page.locator('nav').getByRole('button',{name:'Repuestos',exact:true}).click();await page.screenshot({animations:'disabled',path:testInfo.outputPath('gestion-oscura.png')})
})
test('catálogo permite cambiar el tema y usarlo en el ingreso móvil',async({page},testInfo)=>{
 await backend(page);await page.setViewportSize({width:390,height:844});await page.goto('/');await page.getByRole('button',{name:'Activar modo claro',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','light');await page.screenshot({animations:'disabled',path:testInfo.outputPath('catalogo-claro-movil.png')});await page.getByRole('button',{name:'Ver detalle',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();await page.screenshot({animations:'disabled',path:testInfo.outputPath('detalle-claro-movil.png')});await page.keyboard.press('Escape');await page.getByRole('link',{name:'Iniciar sesión en la administración de Torakku',exact:true}).click();await expect(page.getByLabel('Correo',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Activar modo oscuro',exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true)
})
test('stock cero se identifica por cantidad e icono además del color',async({page})=>{
 await backend(page,{parts:true,initialStock:0});await login(page);await page.locator('nav').getByRole('button',{name:'Repuestos',exact:true}).click();await expect(page.locator('.inventory-badge.stock-empty')).toContainText('0');await expect(page.locator('.inventory-badge.stock-empty svg')).toHaveCount(1)
})


test('los cinco documentos abren directamente su plantilla original',async({page,context})=>{
 await context.route('https://**/*',route=>route.abort());await backend(page);await login(page)
 await page.locator('nav').getByRole('button',{name:'Documentos',exact:true}).click()
 await expect(page.getByRole('button',{name:'Crear orden',exact:true})).toHaveCount(0);await expect(page.locator('iframe')).toHaveCount(0)
 const cards=page.locator('.document-card');await expect(cards).toHaveCount(5)
 for(let i=0;i<5;i++){
  const popupPromise=page.waitForEvent('popup');await cards.nth(i).getByRole('link',{name:'Abrir plantilla'}).click();const popup=await popupPromise
  await expect(popup.locator('#download-btn')).toBeVisible();expect(popup.url()).not.toContain('integrated');await popup.close()
 }
})


test('órdenes calculan sumas, IVA, descuento y filas nuevas sin instrucciones inline',async({page})=>{
 await page.route('https://**/*',route=>route.abort());await page.goto('/plantillas/Ot.html')
 await page.locator('#tabla-trabajos tbody .table-price-input').first().fill('10000');await expect(page.locator('#total-display')).toHaveText('$11.900')
 await page.locator('#btn-add-row').click();await page.locator('#tabla-trabajos tbody .table-price-input').nth(1).fill('5000');await page.locator('#descuento-input').fill('1000')
 await expect(page.locator('#neto-display')).toHaveText('$15.000');await expect(page.locator('#iva-display')).toHaveText('$2.660');await expect(page.locator('#total-display')).toHaveText('$16.660')
 await page.locator('#tabla-trabajos tbody .btn-delete').first().click();await expect(page.locator('#total-display')).toHaveText('$4.760')
 await page.locator('#descuento-input').fill('99999');await expect(page.locator('#total-display')).toHaveText('$0')
 await page.goto('/plantillas/OT%20para%20Imprimir.html');await page.locator('tbody .table-price-input').first().fill('10000');await page.locator('tbody .table-price-input').nth(1).fill('5000');await expect(page.locator('#neto-display input')).toHaveValue('$15.000');await expect(page.locator('#iva-display input')).toHaveValue('$2.850');await expect(page.locator('#total-display input')).toHaveValue('$17.850')
})

for(const filename of ['Ot.html','OT para Imprimir.html','informe tecnico.html','peritaje_tecnico.html']){
 test('fallo PDF conserva campos y permite reintentar: '+filename,async({page})=>{
  await page.route('https://**/*',route=>route.abort());await page.goto('/plantillas/'+encodeURIComponent(filename))
  const textarea=page.locator('textarea').first();await textarea.fill('Observaciones que deben conservarse.\nSegunda línea.')
  await page.evaluate(()=>{const w=window as unknown as {html2pdf:unknown;originalPdf:unknown};w.originalPdf=w.html2pdf;w.html2pdf=()=>({from(){return this},set(){return this},save(){return Promise.reject(new Error('Fallo de prueba'))}})})
  await page.locator('#download-btn').click();await expect(page.locator('#pdf-status')).toContainText('Fallo de prueba');await expect(page.locator('#pdf-status')).toContainText('Tus datos se conservan');await expect(textarea).toBeVisible();await expect(textarea).toHaveValue('Observaciones que deben conservarse.\nSegunda línea.');await expect(page.locator('#download-btn')).toBeEnabled();await expect(page.locator('#temp-pdf-wrapper,.temp-pdf-text')).toHaveCount(0)
 })
}

for(const [index,key] of ['orden','imprimir','informe','peritaje'].entries()){
 test('plantilla guarda sin cliente, aparece en generados y se asigna después: '+key,async({page,context},testInfo)=>{
  test.skip(Boolean(process.env.TORAKKU_TEST_DEV),'El guardado local se prueba con IndexedDB; esta prueba verifica Supabase compartido.')
  test.setTimeout(45000)
  const documents:DocumentStore={customers:[{id:101,name:'Cliente de prueba',rut:'1-9',phone:'',plate:'',version:'test-version'}],documents:[],uploads:0,failOnce:key==='orden'}
  const {calls}=await backend(page,{documents});await context.route('https://**/*',route=>route.abort());if(key==='orden')await page.setViewportSize({width:390,height:844});await login(page);if(key==='orden')await page.getByRole('button',{name:'Abrir menú',exact:true}).click();await page.locator('nav').getByRole('button',{name:'Documentos',exact:true}).click()
  const popupPromise=page.waitForEvent('popup');await page.locator('.document-card').nth(index).getByRole('link',{name:'Abrir plantilla'}).click();const template=await popupPromise
  if(key==='orden')await template.setViewportSize({width:390,height:844});await expect(template.getByRole('button',{name:'Guardar documento',exact:true})).toBeVisible();await template.locator('textarea').first().fill('Documento preparado por Sandra.')
  if(key==='orden'){await template.locator('#btn-add-row').click();await template.locator('#tabla-trabajos tbody .table-price-input').nth(1).fill('10000');await template.locator('#descuento-input').fill('1000')}
  if(key==='peritaje')await template.locator('input[type="checkbox"]').first().check()
  if(key==='informe'){await template.locator('.editable-area').evaluate(el=>{const p=document.createElement('p');p.textContent='Registro fotográfico';const img=document.createElement('img');img.src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=';el.append(p,img)})}
  await template.getByRole('button',{name:'Guardar documento',exact:true}).click()
  if(key==='orden'){await expect(template.locator('#pdf-status')).toContainText('Reintenta sin cerrar');await template.getByRole('button',{name:'Guardar documento',exact:true}).click()}
  await expect(template.locator('#pdf-status')).toContainText('Documento guardado.');expect(documents.documents).toHaveLength(1);expect(documents.uploads).toBe(1);expect(documents.documents[0].customer_id).toBeUndefined()
  await template.close();await page.locator('.document-card').nth(index).getByRole('button',{name:/Ver documentos generados/}).click();await expect(page.getByText('Sin asignar a cliente',{exact:false})).toBeVisible()
  await page.getByRole('button',{name:'Asignar a cliente',exact:true}).click();await page.getByRole('combobox',{name:'Cliente',exact:true}).selectOption({label:'Cliente de prueba'});await page.getByRole('button',{name:'Guardar asignación',exact:true}).click();await expect(page.getByRole('status')).toContainText('Guardado correctamente.')
  expect(calls.filter(c=>c.name==='save_client_workspace')).toHaveLength(1);expect(documents.documents[0].customer_id).toBe(101)
  const editingPromise=page.waitForEvent('popup');await page.getByRole('button',{name:'Editar',exact:true}).click();const editing=await editingPromise;if(key==='orden')await editing.setViewportSize({width:390,height:844})
  await expect(editing.getByRole('button',{name:'Guardar cambios',exact:true})).toBeVisible();await expect(editing.locator('textarea').first()).toHaveValue('Documento preparado por Sandra.')
  if(key==='orden'){await expect(editing.locator('#tabla-trabajos tbody tr')).toHaveCount(2);await expect(editing.locator('#descuento-input')).toHaveValue('$1.000');await expect(editing.locator('#total-display')).toHaveText('$10.710')}
  if(key==='peritaje')await expect(editing.locator('input[type="checkbox"]').first()).toBeChecked()
  if(key==='informe'){await expect(editing.locator('.editable-area img')).toHaveCount(1);await expect(editing.locator('.editable-area')).toContainText('Registro fotográfico')}
  await editing.locator('textarea').first().fill('Documento corregido por Sandra.');if(key==='orden')documents.failOnce=true
  await editing.getByRole('button',{name:'Guardar cambios',exact:true}).click();if(key==='orden'){await expect(editing.locator('#pdf-status')).toContainText('Reintenta sin cerrar');await editing.getByRole('button',{name:'Guardar cambios',exact:true}).click()}
  await expect(editing.locator('#pdf-status')).toContainText('Versión 2');expect(documents.documents).toHaveLength(1);expect(documents.documents[0].customer_id).toBe(101);expect(documents.documents[0].revision).toBe(2);expect(documents.versions).toHaveLength(2);expect(documents.uploads).toBe(2);await editing.close()
  await page.getByRole('button',{name:'Versiones',exact:true}).click();await expect(page.getByRole('dialog').getByRole('link')).toHaveCount(2);await page.getByRole('button',{name:'Cerrar historial'}).click()
  const reopenedPromise=page.waitForEvent('popup');await page.getByRole('button',{name:'Editar',exact:true}).click();const reopened=await reopenedPromise;await expect(reopened.getByRole('button',{name:'Guardar cambios',exact:true})).toBeVisible();await expect(reopened.locator('textarea').first()).toHaveValue('Documento corregido por Sandra.')
  const pdfPromise=reopened.waitForEvent('download');await reopened.locator('#download-btn').click();await (await pdfPromise).saveAs(testInfo.outputPath('editado-'+key+'.pdf'));await reopened.close()

  await page.screenshot({path:testInfo.outputPath('generados-'+key+'.png'),fullPage:true,animations:'disabled'})
  if(key==='orden')await page.getByRole('button',{name:'Abrir menú',exact:true}).click();await page.locator('nav').getByRole('button',{name:'Clientes',exact:true}).click();await page.locator('.cw-client-card').filter({hasText:'Cliente de prueba'}).getByRole('button',{name:'Ver detalle'}).click();await expect(page.locator('.cw-document')).toHaveCount(1)
 })
}


test('la orden se guarda si Gestión cambia de sección con la plantilla abierta',async({page,context})=>{
 test.skip(Boolean(process.env.TORAKKU_TEST_DEV),'Verifica el guardado compartido de producción.')
 test.setTimeout(45000)
 const documents:DocumentStore={customers:[],documents:[],uploads:0,failOnce:false}
 const {calls}=await backend(page,{documents})
 await context.route('https://**/*',route=>route.abort())
 await login(page)
 const nav=page.locator('nav')
 await nav.getByRole('button',{name:'Documentos',exact:true}).click()
 await expect(page.getByText('Cargando clientes y documentos…')).toHaveCount(0)
 const [template]=await Promise.all([page.waitForEvent('popup'),page.locator('.document-card').first().getByRole('link',{name:'Abrir plantilla'}).click()])
 const save=template.getByRole('button',{name:'Guardar documento',exact:true})
 await expect(save).toBeVisible()
 await template.locator('textarea').first().fill('OT abierta al cambiar de sección.')
 await nav.getByRole('button',{name:'Inicio',exact:true}).click()
 await page.getByRole('button',{name:'Buscar cliente',exact:false}).click()
 await expect(page.getByRole('heading',{name:'Clientes',exact:true})).toBeVisible()
 await save.click()
 await expect(template.locator('#pdf-status')).toContainText('Documento guardado.',{timeout:15000})
 expect(documents.uploads).toBe(1)
 expect(calls.filter(call=>call.name==='save_workspace_document')).toHaveLength(1)
 await nav.getByRole('button',{name:'Documentos',exact:true}).click()
 await page.locator('.document-card').first().getByRole('button',{name:/Ver documentos generados/}).click()
 await expect(page.locator('.cw-document')).toHaveCount(1)
})

test('la orden confirma el guardado aunque el listado de documentos siga cargando',async({page,context})=>{
 test.skip(Boolean(process.env.TORAKKU_TEST_DEV),'Verifica el guardado compartido de producción.')
 test.setTimeout(45000)
 const documents:DocumentStore={customers:[],documents:[],uploads:0,failOnce:false}
 await backend(page,{documents})
 await context.route('https://**/*',route=>route.abort())
 let releaseList!:()=>void
 const listing=new Promise<void>(resolve=>{releaseList=resolve})
 let requestStarted=false
 await page.route('**/rest/v1/documents?*',async route=>{
  if(documents.documents.length){requestStarted=true;await listing}
  await route.fallback()
 })
 try{
  await login(page)
  await page.locator('nav').getByRole('button',{name:'Documentos',exact:true}).click()
  await expect(page.getByText('Cargando clientes y documentos…')).toHaveCount(0)
  const [template]=await Promise.all([page.waitForEvent('popup'),page.locator('.document-card').first().getByRole('link',{name:'Abrir plantilla'}).click()])
  await template.getByRole('button',{name:'Guardar documento',exact:true}).click()
  await expect.poll(()=>requestStarted,{timeout:15000}).toBe(true)
  await expect(template.locator('#pdf-status')).toContainText('Documento guardado.')
  expect(documents.documents).toHaveLength(1)
 }finally{releaseList()}
})

for(const width of [320,390,768]){
 test('gestión móvil sin desbordes y con controles accesibles: '+width,async({page},testInfo)=>{
  await page.setViewportSize({width,height:844});await backend(page,{parts:true,initialStock:5});await login(page)
  async function fit(){expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1)}
  async function navigate(name:string){if(width<=760){await page.getByRole('button',{name:'Abrir menú',exact:true}).click()}await page.locator('nav').getByRole('button',{name,exact:true}).click()}
  await fit();for(const section of ['Repuestos','Clientes','Caja y cobros','Catálogo','Documentos']){await navigate(section);await fit();if(width===390)await page.screenshot({path:testInfo.outputPath('movil-'+section+'.png'),fullPage:true,animations:'disabled'})}
  await navigate('Repuestos');await page.getByRole('button',{name:'Editar',exact:true}).click();await expect(page.getByLabel('Cantidad actual',{exact:true})).toHaveValue('5');await fit();await page.getByLabel('Cantidad total',{exact:true}).fill('10');await expect(page.getByLabel('Reposición',{exact:true})).toHaveValue('5')
  const dialog=page.locator('.part-editor');expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(width);if(width===390)await page.screenshot({path:testInfo.outputPath('movil-editar.png'),animations:'disabled'})
 })
 test('catálogo público móvil permite ver detalles y pedido: '+width,async({page},testInfo)=>{
  await page.setViewportSize({width,height:844});await backend(page);await page.goto('/');await expect(page.getByRole('button',{name:'Ver detalle',exact:true}).first()).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1)
  await page.getByRole('button',{name:'Ver detalle',exact:true}).first().click();await expect(page.getByRole('button',{name:'Agregar a mi pedido',exact:true})).toBeVisible();if(width===390)await page.screenshot({path:testInfo.outputPath('movil-detalle-publico.png'),animations:'disabled'})
  await page.getByRole('button',{name:'Aumentar cantidad',exact:true}).click();await expect(page.locator('.pub-product-dialog .pub-price')).toContainText('$503.848');await page.getByRole('button',{name:'Agregar a mi pedido',exact:true}).click();await page.getByRole('button',{name:/Mi pedido/}).click();await page.getByLabel('Tu nombre o empresa').fill('Cliente de prueba');await page.getByLabel('Tu número de teléfono').fill('+56912345678');await page.getByLabel('Tu correo electrónico').fill('prueba@example.com');await expect(page.getByRole('button',{name:'Cotizar por WhatsApp',exact:true})).toBeEnabled();expect((await page.locator('.pub-cart-dialog').boundingBox())!.width).toBeLessThanOrEqual(width);if(width===390)await page.screenshot({path:testInfo.outputPath('movil-pedido.png'),animations:'disabled'})
 })
}


for(const filename of ['Ot.html','OT para Imprimir.html','informe tecnico.html','peritaje_tecnico.html']){
 test('plantilla se ajusta al celular, permite ampliar y descargar: '+filename,async({browser},testInfo)=>{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}),page=await context.newPage();await page.route('https://**/*',route=>route.abort());await page.goto('http://127.0.0.1:4173/plantillas/'+encodeURIComponent(filename))
  await expect(page.getByRole('button',{name:'Ampliar documento',exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(391)
  await page.getByRole('button',{name:'Ampliar documento',exact:true}).click();await expect(page.getByRole('button',{name:'Ajustar a pantalla',exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(391)
  await page.getByRole('button',{name:'Ajustar a pantalla',exact:true}).click();await page.screenshot({path:testInfo.outputPath('plantilla-celular.png'),animations:'disabled'})
  const downloading=page.waitForEvent('download');await page.locator('#download-btn').click();const download=await downloading;await download.saveAs(testInfo.outputPath('celular.pdf'));await expect(page.locator('#download-btn')).toBeEnabled();expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);await context.close()
 })
}


test('documento antiguo conserva PDF y no ofrece edición sin datos originales',async({page})=>{
 const documents:DocumentStore={customers:[],documents:[{id:'00000000-0000-0000-0000-000000000091',customer_name:'Documento sin asignar',filename:'Anterior.pdf',storage_path:'legacy/anterior.pdf',document_date:'2026-11-27',template_key:'orden',editable:false,revision:1}],uploads:0,failOnce:false};await backend(page,{documents});await login(page);await page.locator('nav').getByRole('button',{name:'Documentos',exact:true}).click();await page.locator('.document-card').first().getByRole('button',{name:/Ver documentos generados/}).click();await expect(page.getByRole('button',{name:'Editar',exact:true})).toHaveCount(0);await expect(page.getByRole('link',{name:'Abrir PDF',exact:true})).toBeVisible()
})


test('dos ediciones simultáneas no sobrescriben cambios y conservan el texto pendiente',async({page,context})=>{
 test.setTimeout(45000)
 const documents:DocumentStore={customers:[],documents:[],uploads:0,failOnce:false};await backend(page,{documents});await context.route('https://**/*',route=>route.abort());await login(page);await page.locator('nav').getByRole('button',{name:'Documentos',exact:true}).click()
 const initialPromise=page.waitForEvent('popup');await page.locator('.document-card').first().getByRole('link',{name:'Abrir plantilla'}).click();const initial=await initialPromise;await expect(initial.getByRole('button',{name:'Guardar documento',exact:true})).toBeVisible();await initial.locator('textarea').first().fill('Versión inicial');await initial.getByRole('button',{name:'Guardar documento',exact:true}).click();await expect(initial.locator('#pdf-status')).toContainText('Documento guardado.');await initial.close();await page.locator('.document-card').first().getByRole('button',{name:/Ver documentos generados/}).click()
 const firstPromise=page.waitForEvent('popup');await page.getByRole('button',{name:'Editar',exact:true}).click();const first=await firstPromise;await expect(first.getByRole('button',{name:'Guardar cambios',exact:true})).toBeVisible()
 const secondPromise=page.waitForEvent('popup');await page.getByRole('button',{name:'Editar',exact:true}).click();const second=await secondPromise;await expect(second.getByRole('button',{name:'Guardar cambios',exact:true})).toBeVisible()
 await first.locator('textarea').first().fill('Cambio confirmado');await first.getByRole('button',{name:'Guardar cambios',exact:true}).click();await expect(first.locator('#pdf-status')).toContainText('Versión 2')
 await second.locator('textarea').first().fill('Cambio pendiente que debe conservarse');await second.getByRole('button',{name:'Guardar cambios',exact:true}).click();await expect(second.locator('#pdf-status')).toContainText('cambió');await expect(second.locator('textarea').first()).toHaveValue('Cambio pendiente que debe conservarse');if(process.env.TORAKKU_TEST_DEV){await expect(page.locator('.cw-document')).toContainText('Versión 2');expect(documents.documents).toHaveLength(0)}else{expect(documents.documents[0].revision).toBe(2);expect(documents.versions).toHaveLength(2)}await first.close();await second.close()
})

test('contenido editable rechaza HTML ejecutable y fotografías con direcciones peligrosas',async({page})=>{
 await page.route('https://**/*',route=>route.abort());await page.goto('/plantillas/informe%20tecnico.html')
 const results=await page.evaluate(()=>{const w=window as unknown as {templateRichFragment:(nodes:unknown[],budget:{left:number})=>DocumentFragment};return ['script','iframe','img'].map(tag=>{try{w.templateRichFragment([{tag,src:'javascript:window.injected=true',children:[]}],{left:20});return false}catch{return true}})})
 expect(results).toEqual([true,true,true]);expect(await page.evaluate(()=>Boolean((window as unknown as {injected:unknown}).injected))).toBe(false)
})


test('prueba local agrupa por nombre, conserva RUT y ordena PDF por vehículo sin escribir en Supabase',async({page},testInfo)=>{

 const documents:DocumentStore={customers:[{id:101,name:'FRANCISCO AMBULANCIA · 76386528-2',rut:'76386528-2',phone:'912345678',plate:''},{id:102,name:'FRANCISCO AMBULANCIA · 78386952-7',rut:'78386952-7',phone:'',plate:''},{id:103,name:'FRANCISCO AMBULANCIA · RUT POR CONFIRMAR',rut:'',phone:'',plate:''},{id:104,name:'FRANCISCO AKR TRANSPORTES',rut:'76031191-K',phone:'',plate:''}],documents:[101,102,103].map((id,i)=>({id:`old-${id}`,customer_id:id,customer_name:'FRANCISCO AMBULANCIA',filename:`OT histórica ${id}.pdf`,storage_path:`legacy/2025/08/${id}.pdf`,document_date:`2025-0${8-i}-01`,legacy_reference:'legacy/'+id,editable:false})),uploads:0,failOnce:false}
 const {calls}=await backend(page,{documents});await login(page);await openWorkspace(page)
 await expect(page.locator('.cw-client-card')).toHaveCount(2);await page.locator('.cw-client-card').filter({hasText:'FRANCISCO AMBULANCIA'}).getByRole('button',{name:'Ver detalle'}).click()
 await expect(page.locator('.cw-ruts')).toContainText('76386528-2');await expect(page.locator('.cw-ruts')).toContainText('78386952-7');await expect(page.locator('.cw-document')).toHaveCount(3);await expect(page.getByRole('button',{name:'Editar',exact:true})).toHaveCount(0)
 for(const plate of ['TB56JJ','ABCD12']){await page.getByRole('button',{name:'Agregar vehículo',exact:true}).click();const modal=page.getByRole('dialog');await modal.getByLabel('Modelo',{exact:true}).selectOption('Vito');await modal.getByLabel('Patente',{exact:true}).fill(plate);await modal.getByLabel('RUT asociado (opcional)').selectOption('101');await modal.getByRole('button',{name:'Guardar',exact:true}).click();await expect(modal).toHaveCount(0)}
 await expect(page.locator('.cw-vehicle')).toHaveCount(2)
 await page.locator('.cw-document').filter({hasText:'OT histórica 101.pdf'}).getByRole('button',{name:'Asignar',exact:true}).click();let modal=page.getByRole('dialog');await modal.getByLabel('Vehículo',{exact:true}).selectOption({label:'Vito · TB56JJ'});await modal.getByLabel('RUT del documento',{exact:true}).selectOption('102');await modal.getByRole('button',{name:'Guardar asignación'}).click();await expect(modal).toHaveCount(0)
 await page.locator('.cw-vehicle').filter({hasText:'TB56JJ'}).getByRole('button',{name:'Ver documentos'}).click();await expect(page.locator('.cw-document')).toHaveCount(1);await expect(page.locator('.cw-document')).toContainText('78386952-7')
 await page.getByRole('button',{name:'Subir documento',exact:true}).click();modal=page.getByRole('dialog');await modal.getByLabel('Documentos PDF').setInputFiles({name:'Cotización local.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7\nPDF de prueba')});await modal.getByRole('button',{name:'Guardar',exact:true}).click();await expect(page.locator('.cw-document')).toHaveCount(2)
 await openWorkspace(page);await expect(page.locator('.cw-client-card')).toHaveCount(2);await page.locator('.cw-client-card').filter({hasText:'FRANCISCO AMBULANCIA'}).getByRole('button',{name:'Ver detalle'}).click();await expect(page.locator('.cw-vehicle')).toHaveCount(2);await expect(page.locator('.cw-document')).toHaveCount(4)
 await page.getByRole('button',{name:/Sin vehículo \(/}).click();await expect(page.locator('.cw-document')).toHaveCount(2);await page.getByLabel('Filtrar documentos por RUT').selectOption('102');await expect(page.locator('.cw-document')).toHaveCount(1);await page.getByLabel('Filtrar documentos por RUT').selectOption('all')
 await page.getByRole('button',{name:'Agregar vehículo',exact:true}).click();modal=page.getByRole('dialog');await modal.getByLabel('Patente',{exact:true}).fill('TB56JJ');await modal.getByRole('button',{name:'Guardar',exact:true}).click();await expect(modal.getByRole('alert')).toContainText('ya está registrada');await modal.getByRole('button',{name:'Cancelar',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Descartar cambios'}).click()
 await page.getByRole('button',{name:'Agregar RUT o empresa',exact:true}).click();modal=page.getByRole('dialog');await modal.getByLabel('RUT',{exact:true}).fill('12.345.678-5');await modal.getByRole('button',{name:'Guardar',exact:true}).click();await expect(page.locator('.cw-ruts')).toContainText('12.345.678-5');await page.screenshot({path:testInfo.outputPath('ficha-cliente.png'),fullPage:true})
 expect(documents.uploads).toBe(process.env.TORAKKU_TEST_DEV?0:1);expect(documents.documents).toHaveLength(process.env.TORAKKU_TEST_DEV?3:4);if(process.env.TORAKKU_TEST_DEV)expect(calls.filter(c=>c.name!=='torakku_security_version')).toHaveLength(0)
})

test('prueba local crea cliente con varios vehículos y funciona en celular',async({page},testInfo)=>{

 const documents:DocumentStore={customers:[],documents:[],uploads:0,failOnce:false};const {calls}=await backend(page,{documents});await page.setViewportSize({width:390,height:844});await login(page);await openWorkspace(page);await page.getByRole('button',{name:'Nuevo cliente',exact:true}).click();const modal=page.getByRole('dialog');await modal.getByLabel('Nombre del cliente').fill('Transportes Nuevo');await modal.getByLabel('RUT (opcional)').fill('12.345.678-5')
 for(const [i,plate] of ['ABCD12','EFGH34'].entries()){await modal.getByRole('button',{name:'Agregar vehículo',exact:true}).click();await modal.getByLabel(`Modelo ${i+1}`,{exact:true}).selectOption('Actros');await modal.getByLabel(`Patente ${i+1}`,{exact:true}).fill(plate)}
 await modal.getByRole('button',{name:'Guardar',exact:true}).click();await expect(modal).toHaveCount(0);await expect(page.locator('.cw-vehicle')).toHaveCount(2);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:testInfo.outputPath('ficha-cliente-celular.png'),fullPage:true})
 for(const width of [320,390,768]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)};await page.getByRole('button',{name:'Volver a clientes',exact:true}).click();await page.getByLabel('Buscar en clientes').fill('EFGH34');await expect(page.locator('.cw-client-card')).toHaveCount(1);await page.getByLabel('Buscar en clientes').fill('12.345.678-5');await expect(page.locator('.cw-client-card')).toHaveCount(1);await page.getByRole('button',{name:'Activar modo claro',exact:true}).click();await expect(page.locator('.cw-list-tools .button.secondary')).toHaveCSS('background-color','rgb(255, 255, 255)');await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:testInfo.outputPath('clientes-claro-celular.png'),fullPage:true});if(process.env.TORAKKU_TEST_DEV)expect(calls.filter(c=>c.name!=='torakku_security_version')).toHaveLength(0)
})

for(const key of ['orden','imprimir','informe','peritaje'])test('prueba local guarda una plantilla en su vehículo y conserva la asociación al editar: '+key,async({page,context})=>{
 ;test.setTimeout(45000)
 const documents:DocumentStore={customers:[{id:101,name:'Cliente de terreno',rut:'12.345.678-5',phone:'',plate:'TB56JJ'}],documents:[],uploads:0,failOnce:false};const {calls}=await backend(page,{documents});await context.route('https://**/*',route=>route.abort());await login(page);await openWorkspace(page);await page.getByRole('button',{name:'Ver detalle',exact:true}).click();await page.getByRole('button',{name:'Ver documentos',exact:true}).click()
 await page.getByLabel('Plantilla para este cliente').selectOption(key);const opened=page.waitForEvent('popup');await page.getByRole('button',{name:'Abrir plantilla',exact:true}).click();const template=await opened;await expect(template.getByRole('button',{name:'Guardar documento',exact:true})).toBeVisible();const plate=key==='orden'?template.locator('#client-plate'):key==='peritaje'?template.locator('#inputPatente'):template.locator('th.label').filter({hasText:/^Patente$/}).locator('xpath=following-sibling::td[1]//input');await expect(plate).toHaveValue('TB56JJ');await template.locator('textarea').first().fill('Trabajo guardado en el vehículo correcto.');await template.getByRole('button',{name:'Guardar documento',exact:true}).click();await expect(template.locator('#pdf-status')).toContainText('Documento guardado.');await template.close();await expect(page.locator('.cw-document')).toHaveCount(1);await expect(page.locator('.cw-document')).toContainText('TB56JJ')
 const editing=page.waitForEvent('popup');await page.getByRole('button',{name:'Editar',exact:true}).click();const edit=await editing;await expect(edit.locator('textarea').first()).toHaveValue('Trabajo guardado en el vehículo correcto.');await edit.locator('textarea').first().fill('Trabajo corregido.');await edit.getByRole('button',{name:'Guardar cambios',exact:true}).click();await expect(edit.locator('#pdf-status')).toContainText('Versión 2');await edit.close();await expect(page.locator('.cw-document')).toContainText('Versión 2');await expect(page.locator('.cw-document')).toContainText('TB56JJ');await page.getByRole('button',{name:'Versiones',exact:true}).click();await expect(page.getByRole('dialog').getByRole('link')).toHaveCount(2);expect(documents.uploads).toBe(process.env.TORAKKU_TEST_DEV?0:2);if(process.env.TORAKKU_TEST_DEV)expect(calls.filter(c=>c.name!=='torakku_security_version')).toHaveLength(0)
})

test('pedido usa el único WhatsApp vigente y permite vaciar el carrito sin enviar mensajes',async({page})=>{
 await backend(page);await page.goto('/');await page.getByRole('button',{name:'Ver detalle',exact:true}).first().click();await page.getByRole('button',{name:'Agregar a mi pedido',exact:true}).click();await page.getByRole('button',{name:/Mi pedido/}).click();const cart=page.locator('.pub-cart-dialog');await expect(cart).not.toContainText('9746');await expect(cart).toContainText('+56 9 8433 4431');await cart.getByLabel('Tu nombre o empresa').fill('Prueba');await cart.getByLabel('Tu número de teléfono').fill('+56912345678');await cart.getByLabel('Tu correo electrónico').fill('prueba@example.com');await page.evaluate(()=>{window.open=(url?:string|URL)=>{document.documentElement.dataset.testOrderUrl=String(url);return null}});await cart.getByRole('button',{name:'Cotizar por WhatsApp'}).click();expect(await page.evaluate(()=>document.documentElement.dataset.testOrderUrl)).toMatch(/^https:\/\/wa.me\/56984334431\?text=/);await cart.getByRole('button',{name:'Vaciar carrito',exact:true}).click();await expect(cart.getByRole('heading',{name:'Tu pedido está vacío'})).toBeVisible();await expect(page.getByRole('button',{name:/Mi pedido/})).toContainText('0');await page.reload();await expect(page.getByRole('button',{name:/Mi pedido/})).toContainText('0')
})

test('Clientes local abre solo fichas, muestra detalle y conserva eliminar y restaurar',async({page},testInfo)=>{

 const documents:DocumentStore={customers:[{id:101,name:'ACUARIO',rut:'',phone:'',plate:''}],documents:[{id:'doc-acuario',customer_id:101,customer_name:'ACUARIO',filename:'ACUARIO PRES 53.pdf',storage_path:'legacy/test.pdf',document_date:'2025-07-01',editable:false}],uploads:0,failOnce:false};const {calls}=await backend(page,{documents});await login(page);await page.locator('nav').getByRole('button',{name:'Clientes',exact:true}).click();await expect(page.locator('.cw-client-card')).toHaveCount(1);await expect(page.getByText('Elige un año',{exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Archivo por fecha',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Ver detalle',exact:true}).click();await expect(page.locator('.cw-detail-sidebar')).toContainText('ACUARIO');await expect(page.locator('.cw-detail-documents')).toContainText('ACUARIO PRES 53.pdf');await page.screenshot({path:testInfo.outputPath('detalle-cliente-simple.png'),fullPage:true});await page.getByRole('button',{name:'Volver a clientes',exact:true}).click();await page.getByRole('button',{name:'Eliminar cliente',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Eliminar cliente',exact:true}).click();await expect(page.locator('.cw-client-card')).toHaveCount(0);await page.getByRole('button',{name:'Papelera (1)',exact:true}).click();await page.getByRole('button',{name:'Restaurar',exact:true}).click();await page.getByRole('button',{name:'Volver a clientes',exact:true}).click();await expect(page.locator('.cw-client-card')).toHaveCount(1);expect(documents.documents).toHaveLength(1);if(process.env.TORAKKU_TEST_DEV)expect(calls.filter(c=>c.name!=='torakku_security_version')).toHaveLength(0)
})

test('cotización calcula ítems descuento e IVA, valida errores y descarga PDF en celular',async({page},testInfo)=>{
 await page.route('https://**/*',route=>route.abort());await page.setViewportSize({width:390,height:844});await page.goto('/plantillas/cotizacion_torakku.html');await page.locator('#numero').fill('100');await page.getByLabel('Razón social').fill('Transportes de prueba');await page.locator('.desc').fill('Bomba de agua');await page.locator('.qty').fill('2');await page.locator('.price').fill('10000');await page.locator('#add-item-btn').click();await page.locator('.desc').nth(1).fill('Filtro de aceite');await page.locator('.price').nth(1).fill('5000');await page.getByLabel('Descuento',{exact:true}).fill('1000');await expect(page.locator('#neto')).toHaveText('$25.000');await expect(page.locator('#iva')).toHaveText('$4.560');await expect(page.locator('#total')).toHaveText('$28.560');expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(391)
 await page.locator('.qty').first().fill('0');await page.locator('#download-btn').click();await expect(page.locator('#pdf-status')).toContainText('enteros positivos');await expect(page.locator('.desc').first()).toHaveValue('Bomba de agua');await expect(page.locator('#download-btn')).toBeEnabled();await page.locator('.qty').first().fill('2');const download=page.waitForEvent('download');await page.locator('#download-btn').click();await(await download).saveAs(testInfo.outputPath('cotizacion.pdf'));await expect(page.locator('#items tr')).toHaveCount(2);await expect(page.locator('#total')).toHaveText('$28.560');await page.screenshot({path:testInfo.outputPath('cotizacion-celular.png'),fullPage:true})
})

test('cotización local aparece en Documentos, guarda ítems editables y se asigna al vehículo',async({page,context})=>{
 ;test.setTimeout(45000)
 const documents:DocumentStore={customers:[{id:101,name:'Cliente cotización',rut:'12.345.678-5',phone:'',plate:'TB56JJ'}],documents:[],uploads:0,failOnce:false};const {calls}=await backend(page,{documents});await context.route('https://**/*',route=>route.abort());await login(page);await page.locator('nav').getByRole('button',{name:'Documentos',exact:true}).click();await expect(page.locator('.document-card')).toHaveCount(5);const card=page.locator('.document-card').filter({has:page.getByRole('heading',{name:'Cotización',exact:true})});const opened=page.waitForEvent('popup');await card.getByRole('link',{name:'Abrir plantilla'}).click();const template=await opened;await expect(template.getByRole('button',{name:'Guardar documento',exact:true})).toBeVisible();await template.locator('#numero').fill('101');await template.getByLabel('Razón social').fill('Cliente cotización');await template.locator('.desc').fill('Bomba');await template.locator('.qty').fill('2');await template.locator('.price').fill('10000');await template.locator('#add-item-btn').click();await template.locator('.desc').nth(1).fill('Filtro');await template.locator('.price').nth(1).fill('5000');await template.getByLabel('Descuento',{exact:true}).fill('1000');await template.getByRole('button',{name:'Guardar documento',exact:true}).click();await expect(template.locator('#pdf-status')).toContainText('Documento guardado.');await template.close();await card.getByRole('button',{name:/Ver documentos generados/}).click();await expect(page.locator('.cw-document')).toHaveCount(1)
 await page.getByRole('button',{name:'Asignar a cliente',exact:true}).click();const modal=page.getByRole('dialog');await modal.getByLabel('Cliente',{exact:true}).selectOption({label:'Cliente cotización'});await modal.getByLabel('Vehículo',{exact:true}).selectOption({label:'Modelo por confirmar · TB56JJ'});await modal.getByLabel('RUT del documento',{exact:true}).selectOption('101');await modal.getByRole('button',{name:'Guardar asignación'}).click();await expect(page.locator('.cw-document')).toContainText('TB56JJ');const editing=page.waitForEvent('popup');await page.getByRole('button',{name:'Editar',exact:true}).click();const edit=await editing;await expect(edit.getByRole('button',{name:'Guardar cambios',exact:true})).toBeVisible();await expect(edit.locator('#items tr')).toHaveCount(2);await expect(edit.locator('#total')).toHaveText('$28.560');await expect(edit.getByLabel('Razón social')).toHaveValue('Cliente cotización');await edit.locator('.price').first().fill('12000');await expect(edit.locator('#total')).toHaveText('$33.320');await edit.getByRole('button',{name:'Guardar cambios',exact:true}).click();await expect(edit.locator('#pdf-status')).toContainText('Versión 2');await edit.close();await expect(page.locator('.cw-document')).toContainText('TB56JJ');await page.getByRole('button',{name:'Versiones',exact:true}).click();await expect(page.getByRole('dialog').getByRole('link')).toHaveCount(2);await page.getByRole('button',{name:'Cerrar historial'}).click();await page.locator('nav').getByRole('button',{name:'Clientes',exact:true}).click();await page.getByRole('button',{name:'Ver detalle',exact:true}).click();await expect(page.locator('.cw-document')).toHaveCount(1);await expect(page.locator('.cw-document')).toContainText('TB56JJ');expect(documents.uploads).toBe(process.env.TORAKKU_TEST_DEV?0:2);if(process.env.TORAKKU_TEST_DEV)expect(calls.filter(c=>c.name!=='torakku_security_version')).toHaveLength(0)
})
