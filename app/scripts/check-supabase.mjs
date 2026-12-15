import {PGlite} from '@electric-sql/pglite'
import {readFile,readdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const db=new PGlite()
await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;create table auth.mfa_factors(user_id uuid,status text);create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,storage to anon,authenticated;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant all on storage.objects to authenticated;`)
const migrationRoot=new URL('../supabase/migrations/',import.meta.url)
for(const file of (await readdir(migrationRoot)).filter(f=>f.endsWith('.sql')).sort())await db.exec((await readFile(new URL(file,migrationRoot),'utf8')).replace(/^\uFEFF/,''))
const staff='00000000-0000-0000-0000-000000000001',other='00000000-0000-0000-0000-000000000002'
await db.exec(`insert into auth.users values('${staff}','torakku.servicios@gmail.com'),('${other}','test@example.com');`)
await db.exec((await readFile(new URL('../supabase/authorize-admin.sql',import.meta.url),'utf8')).replace(/^\uFEFF/,''))
await db.exec(`set role authenticated;set request.jwt.claim.sub='${staff}';`)
const product={id:'17959',name:'Bomba de agua',code:'0017959',supplier:'Privado',models:['Actros'],image_url:'',base_cost:182501,supplier_discount:20,markup_percent:45,location:'A1.1',stock:4,minimum_stock:2,source_data:{id:1,cantidadTotal:10}}
const saved=await db.query('select public.save_products($1::jsonb,$2::jsonb) as versions',[JSON.stringify([product]),'{}'])
assert.equal((await db.query('select price from public.catalog_products')).rows[0].price,251924)
assert.equal((await db.query('select source_data from public.products')).rows[0].source_data.cantidadTotal,10)
await assert.rejects(()=>db.query('select public.save_products($1::jsonb,$2::jsonb)',[JSON.stringify([product]),'{}']),/cambiaron/)
const next={...product,name:'Bomba actualizada',base_cost:200000}
await db.query('select public.save_products($1::jsonb,$2::jsonb)',[JSON.stringify([next]),JSON.stringify(saved.rows[0].versions)])
assert.equal((await db.query('select name from public.catalog_products')).rows[0].name,'Bomba actualizada')
assert.equal((await db.query('select price from public.catalog_products')).rows[0].price,276080)
await assert.rejects(()=>db.exec(`insert into public.documents(customer_name,filename,storage_path,document_date)values('Test','test.pdf','test.pdf','2020-01-01')`),/permission denied/)
await db.query('select public.import_legacy_document($1,$2,$3,$4,$5,$6,$7)',['00000000-0000-0000-0000-000000000099','legacy-example','Cliente histórico','test.pdf','legacy/2025/08/test.pdf',2025,8])
const document=(await db.query('select document_date::text,date_precision,customer_id from public.documents')).rows[0];assert.equal(document.document_date,'2025-08-01');assert.equal(document.date_precision,'month')
const customerVersion=(await db.query('select version from public.customers where id=$1',[document.customer_id])).rows[0].version;await db.query('select public.save_customers($1,$2,$3)',[JSON.stringify([{id:document.customer_id,name:'Cliente hist?rico',deleted_at:new Date().toISOString()}]),[],JSON.stringify({[document.customer_id]:customerVersion})]);const deletedVersion=(await db.query('select version from public.customers where id=$1',[document.customer_id])).rows[0].version;await db.query('select public.save_customers($1,$2,$3)',['[]',[document.customer_id],JSON.stringify({[document.customer_id]:deletedVersion})]);assert.equal((await db.query('select customer_id from public.documents')).rows[0].customer_id,null)
await assert.rejects(()=>db.query('select public.register_documents($1)',[JSON.stringify([{id:'00000000-0000-0000-0000-000000000098',customer_name:'Test',filename:'test.pdf',storage_path:'test.pdf',document_date:'2020-01-01'}])]),/fecha distinta/);
// Caja idempotente, anulación ?nica y sin permisos de reescritura.
const request='00000000-0000-0000-0000-000000000088';
const cash=(await db.query('select public.record_cash_movement($1,$2,$3) as id',[request,'Venta prueba',5000])).rows[0].id;
assert.equal((await db.query('select public.record_cash_movement($1,$2,$3) as id',[request,'Venta prueba',5000])).rows[0].id,cash);
await assert.rejects(()=>db.query('select public.record_cash_movement($1,$2,$3)',[request,'Otro',5000]),/otro movimiento/);
await assert.rejects(()=>db.exec('update public.cash_movements set amount=1'),/permission denied/);
await assert.rejects(()=>db.exec('delete from public.cash_movements'),/permission denied/);
const reversal=(await db.query('select public.reverse_cash_movement($1) as id',[cash])).rows[0].id;
assert.equal((await db.query('select public.reverse_cash_movement($1) as id',[cash])).rows[0].id,reversal);
assert.equal(Number((await db.query('select sum(amount) as total from public.cash_movements')).rows[0].total),0);
await assert.rejects(()=>db.query('select public.reverse_cash_movement($1)',[reversal]),/no anulable/);
// Un documento activo impide vaciarlo; la cola persiste hasta borrar Storage.
const docId='00000000-0000-0000-0000-000000000099';
await db.exec("insert into storage.objects(bucket_id,name)values('client-documents','legacy/2025/08/test.pdf')");
await assert.rejects(()=>db.query('select * from public.queue_document_purge($1)',[[docId]]),/restaurado/);
await db.query('update public.documents set deleted_at=now() where id=$1',[docId]);
assert.equal((await db.exec("delete from storage.objects where name='legacy/2025/08/test.pdf' returning id"))[0].rows.length,0);
assert.equal((await db.query('select * from public.queue_document_purge($1)',[[docId]])).rows.length,1);
assert.equal((await db.query('select * from public.documents')).rows.length,0);
await assert.rejects(()=>db.query('select public.complete_document_purge($1)',[[docId]]),/pendientes/);
await db.exec("delete from storage.objects where name='legacy/2025/08/test.pdf'");
await db.query('select public.complete_document_purge($1)',[[docId]]);
assert.equal((await db.query('select * from public.queue_document_purge($1)',[[]])).rows.length,0);
// Registro de PDF válido, repetible y vinculado al archivo existente.
const uploadId='00000000-0000-0000-0000-000000000098';
const today=(await db.query("select to_char(now() at time zone 'America/Santiago','YYYY-MM-DD') as day,to_char(now() at time zone 'America/Santiago','YYYY/MM') as folder")).rows[0];
const upload={id:uploadId,customer_name:'Cliente PDF',filename:'Documento.pdf',storage_path:today.folder+'/'+uploadId+'.pdf',document_date:today.day};
await assert.rejects(()=>db.query('select public.register_documents($1)',[JSON.stringify([upload])]),/Storage/);
await db.query('insert into storage.objects(bucket_id,name)values($1,$2)',['client-documents',upload.storage_path]);
await db.query('select public.register_documents($1)',[JSON.stringify([upload])]);
await db.query('select public.register_documents($1)',[JSON.stringify([upload])]);
assert.equal((await db.query('select * from public.documents')).rows.length,1);
await assert.rejects(()=>db.query('select public.register_documents($1)',[JSON.stringify([{...upload,customer_name:'Otra persona'}])]),/otros datos/);
await assert.rejects(()=>db.exec("update public.documents set document_date='2020-01-01'"),/permission denied/);
const snapshot=(await db.query('select public.business_backup_snapshot() as data')).rows[0].data;
assert.equal(snapshot.schema_version,5);assert.equal(snapshot.documents.length,1);assert.equal(snapshot.objects.length,1);assert.ok(snapshot.cash_movements.length===2);
const contact={id:10001,name:'Cliente simultáneo',rut:'',phone:'',plate:'',deleted_at:null};
await db.query('select public.save_customers($1,$2,$3)',[JSON.stringify([contact]),[],'{}']);
await db.query('select public.save_customers($1,$2,$3)',[JSON.stringify([contact]),[],'{}']);
await assert.rejects(()=>db.query('select public.save_customers($1,$2,$3)',[JSON.stringify([{...contact,name:'Cambio sin versión'}]),[],'{}']),/otro equipo/);
assert.ok((await db.query('select * from public.audit_events')).rows.length>0);
await assert.rejects(()=>db.exec('delete from public.audit_events'),/permission denied/);
await db.exec('reset role;');
await db.query("insert into auth.mfa_factors values($1,'verified')",[staff]);
await db.exec(`set role authenticated;set request.jwt.claim.sub='${staff}';`);
assert.equal((await db.query('select * from public.products')).rows.length,1);
assert.equal((await db.query('select public.torakku_security_version() as version')).rows[0].version,5);
// Entradas/salidas atómicas, reintentos y conteo inicial.
let stockVersion=(await db.query('select version from public.products where id=$1',['17959'])).rows[0].version;
const move=async(kind,quantity,requestId,version=stockVersion)=>{const r=(await db.query('select public.move_product_stock($1,$2,$3,$4,$5) as result',['17959',kind,quantity,requestId,version])).rows[0].result;stockVersion=r.version;return r};
assert.equal((await move('adjustment',10,'10000000-0000-0000-0000-000000000001')).stock,10);
assert.equal((await move('entry',5,'10000000-0000-0000-0000-000000000002')).stock,15);
const beforeExit=stockVersion;
assert.equal((await move('exit',2,'10000000-0000-0000-0000-000000000003')).stock,13);
const count=(await db.query('select count(*)::integer as n from public.product_stock_movements')).rows[0].n;
assert.equal((await move('exit',2,'10000000-0000-0000-0000-000000000003',beforeExit)).stock,13);
assert.equal((await db.query('select count(*)::integer as n from public.product_stock_movements')).rows[0].n,count);
await assert.rejects(()=>move('exit',14,'10000000-0000-0000-0000-000000000004'),/suficiente/);
await assert.rejects(()=>move('entry',1,'10000000-0000-0000-0000-000000000005',beforeExit),/otro equipo/);
await assert.rejects(()=>move('exit',0,'10000000-0000-0000-0000-000000000006'),/inválida/);
await db.exec('update public.products set stock=null');
stockVersion=(await db.query('select version from public.products')).rows[0].version;
await assert.rejects(()=>move('entry',1,'10000000-0000-0000-0000-000000000007'),/conteo inicial/);
assert.equal((await move('adjustment',0,'10000000-0000-0000-0000-000000000008')).stock,0);
await assert.rejects(()=>db.exec('delete from public.product_stock_movements'),/permission denied/);
assert.ok((await db.query('select public.business_backup_snapshot() as data')).rows[0].data.product_stock_movements.length>0);
await db.exec(`set request.jwt.claim.sub='${other}';`)
assert.equal((await db.query('select * from public.products')).rows.length,0)
await assert.rejects(()=>db.query('select public.business_backup_snapshot()'),/no autorizado/)
await assert.rejects(()=>db.query('select public.move_product_stock($1,$2,$3,$4,$5)',['17959','entry',1,'10000000-0000-0000-0000-000000000009',stockVersion]),/no autorizado/)
await assert.rejects(()=>db.query('select public.save_products($1::jsonb,$2::jsonb)',['[]','{}']),/no autorizado/)
await db.exec('reset role;set role anon;')
const fields=Object.keys((await db.query('select * from public.catalog_products')).rows[0]);assert.ok(!fields.includes('supplier'));assert.ok(!fields.includes('base_cost'))
await assert.rejects(()=>db.query('select * from public.customers'),/permission denied/)
await assert.rejects(()=>db.query('select * from public.documents'),/permission denied/)
await assert.rejects(()=>db.query('select * from public.cash_movements'),/permission denied/)
await assert.rejects(()=>db.query('select * from public.product_stock_movements'),/permission denied/)
await assert.rejects(()=>db.exec("update public.catalog_products set price=1"),/permission denied/)
await db.exec('reset role;')
const bucket=(await db.query("select public from storage.buckets where id='client-documents'")).rows[0];assert.equal(bucket.public,false)
await db.exec(await readFile(new URL('../supabase/setup.sql',import.meta.url),'utf8'))
// Ubicaciones de Sandra: 46 coincidencias exactas, sin tocar cantidades/precios.
const warehouseSQL=await readFile(new URL('../supabase/update-sandra-locations.sql',import.meta.url),'utf8');
const warehouseRows=JSON.parse(warehouseSQL.match(/\$warehouse_data\$([\s\S]*?)\$warehouse_data\$::jsonb/)[1]);
await db.exec('create temporary table location_seed(product_id text,expected_code text,expected_name text,location text);');
await db.query('insert into location_seed select * from jsonb_to_recordset($1) as r(product_id text,expected_code text,expected_name text,location text)',[JSON.stringify(warehouseRows)]);
await db.exec(`insert into public.products(id,name,code,stock,base_cost,supplier_discount,markup_percent,location,source_data) select product_id,expected_name,expected_code,7,10000,5,20,'ANTERIOR','{"extra":"conservar"}'::jsonb from location_seed;`);

const beforeLocations=(await db.query("select id,stock,base_cost,supplier_discount,markup_percent from public.products order by id")).rows;
const beforeHistory=(await db.query('select count(*)::integer as n from public.product_stock_movements')).rows[0].n;
await db.exec(warehouseSQL);
assert.equal((await db.query("select location from public.products where id='0'")).rows[0].location,'A31.1');
assert.equal((await db.query("select location from public.products where id='50'")).rows[0].location,'A25.1');
assert.equal((await db.query("select location from public.products where id='21'")).rows[0].location,'A11.3');
assert.deepEqual((await db.query('select id,stock,base_cost,supplier_discount,markup_percent from public.products order by id')).rows,beforeLocations);
assert.equal((await db.query('select count(*)::integer as n from public.product_stock_movements')).rows[0].n,beforeHistory);
assert.equal((await db.query("select count(*)::integer as n from public.products p join location_seed s on s.product_id=p.id where p.location=s.location and p.source_data->>'extra'='conservar'")).rows[0].n,46);
await db.exec(warehouseSQL);
await db.exec(await readFile(new URL('../supabase/apply-stock-and-locations.sql',import.meta.url),'utf8'));
await db.exec("update public.products set code='CAMBIO' where id='0';update public.products set location='ALTERADA' where id='1';");
await assert.rejects(()=>db.exec(warehouseSQL),/cambió de código/);
assert.equal((await db.query("select location from public.products where id='1'")).rows[0].location,'ALTERADA');

// Generated PDF is private, repeatable and assignable without duplicating its blob.
await db.exec(`set role authenticated;set request.jwt.claim.sub='${staff}';`);
await db.query('select public.save_customers($1,$2,$3)',[JSON.stringify([{id:9001,name:'Cliente generado'},{id:9002,name:'Otro cliente'}]),[],'{}']);
const generatedId='00000000-0000-0000-0000-000000000097',generated={...upload,id:generatedId,filename:'Orden.pdf',storage_path:today.folder+'/'+generatedId+'.pdf'};
await db.query('insert into storage.objects(bucket_id,name)values($1,$2)',['client-documents',generated.storage_path]);
await db.query('select public.register_generated_document($1,$2)',[JSON.stringify(generated),'orden']);
await db.query('select public.register_generated_document($1,$2)',[JSON.stringify(generated),'orden']);
assert.equal((await db.query('select template_key from public.documents where id=$1',[generatedId])).rows[0].template_key,'orden');
await db.query('select public.assign_generated_document($1,$2,$3)',[generatedId,9001,null]);
await db.query('select public.assign_generated_document($1,$2,$3)',[generatedId,9001,null]);
await db.query('select public.register_generated_document($1,$2)',[JSON.stringify(generated),'orden']);
assert.equal((await db.query('select customer_id from public.documents where id=$1',[generatedId])).rows[0].customer_id,9001);
await assert.rejects(()=>db.query('select public.assign_generated_document($1,$2,$3)',[generatedId,9002,null]),/cambió/);
await assert.rejects(()=>db.query('select public.register_generated_document($1,$2)',[JSON.stringify(generated),'informe']),/otros datos/);
await db.exec(`set request.jwt.claim.sub='${other}';`);
await assert.rejects(()=>db.query('select public.assign_generated_document($1,$2,$3)',[generatedId,9002,9001]),/no autorizado/);
await db.exec('reset role;');

// Reapply the current migration after the historical one-off stock fixture.
await db.exec(await readFile(new URL('../supabase/migrations/202611270008_editable_documents.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/202611270009_quotation_template.sql',import.meta.url),'utf8'));
// Editable forms: immutable history, version conflicts, privacy and complete purge.
await db.exec(`set role authenticated;set request.jwt.claim.sub='${staff}';`);
const editableId='00000000-0000-0000-0000-000000000096',revisionId='00000000-0000-0000-0000-000000000095',editableUpload={...upload,id:editableId,filename:'Editable.pdf',storage_path:today.folder+'/'+editableId+'.pdf'},form={version:1,kind:'orden',fields:[],areas:[]};
await db.query('insert into storage.objects(bucket_id,name)values($1,$2)',['client-documents',editableUpload.storage_path]);
await db.query('select public.register_editable_document($1,$2,$3)',[JSON.stringify(editableUpload),'orden',JSON.stringify(form)]);
await db.query('select public.register_editable_document($1,$2,$3)',[JSON.stringify(editableUpload),'orden',JSON.stringify(form)]);
await db.query('select public.assign_generated_document($1,$2,$3)',[editableId,9001,null]);
const path2=today.folder+'/'+revisionId+'.pdf',form2={...form,fields:[{tag:'textarea',type:'textarea',value:'Corrección'}]};
await db.query('insert into storage.objects(bucket_id,name)values($1,$2)',['client-documents',path2]);
const revisionArgs=[editableId,revisionId,1,path2,'Corregido.pdf',JSON.stringify(form2)];
await db.query('select public.save_generated_revision($1,$2,$3,$4,$5,$6)',revisionArgs);
await db.query('select public.save_generated_revision($1,$2,$3,$4,$5,$6)',revisionArgs);
assert.deepEqual((await db.query('select customer_id,revision,storage_path from public.documents where id=$1',[editableId])).rows[0],{customer_id:9001,revision:2,storage_path:path2});
assert.equal((await db.query('select count(*)::integer as n from public.document_versions where document_id=$1',[editableId])).rows[0].n,2);
await assert.rejects(()=>db.query('select public.save_generated_revision($1,$2,$3,$4,$5,$6)',[editableId,'00000000-0000-0000-0000-000000000094',1,path2,'x.pdf',JSON.stringify(form2)]),/cambió/);
await assert.rejects(()=>db.query('select public.save_generated_revision($1,$2,$3,$4,$5,$6)',[...revisionArgs.slice(0,5),JSON.stringify(form)]),/otros datos/);
await assert.rejects(()=>db.exec('update public.document_versions set revision=20'),/permission denied/);
await db.query('delete from storage.objects where name=$1',[editableUpload.storage_path]);assert.equal((await db.query('select count(*)::integer as n from storage.objects where name=$1',[editableUpload.storage_path])).rows[0].n,1);
const versionBackup=(await db.query('select public.business_backup_snapshot() as data')).rows[0].data;assert.equal(versionBackup.document_versions.length,2);
await db.exec(`set request.jwt.claim.sub='${other}';`);assert.equal((await db.query('select * from public.document_versions')).rows.length,0);
await assert.rejects(()=>db.query('select public.save_generated_revision($1,$2,$3,$4,$5,$6)',revisionArgs),/no autorizado/);
await db.exec(`set request.jwt.claim.sub='${staff}';`);
await db.query('update public.documents set deleted_at=now() where id=$1',[editableId]);
const versionPurge=(await db.query('select * from public.queue_document_purge($1)',[[editableId]])).rows;assert.ok(versionPurge.some(r=>r.storage_path===editableUpload.storage_path)&&versionPurge.some(r=>r.storage_path===path2));
assert.equal((await db.query('select * from public.document_versions where document_id=$1',[editableId])).rows.length,0);
for(const job of versionPurge)await db.query('delete from storage.objects where name=$1',[job.storage_path]);
await db.query('select public.complete_document_purge($1)',[versionPurge.map(j=>j.id)]);
await db.exec('reset role;');
await db.exec(`set role authenticated;set request.jwt.claim.sub='${staff}';`);
const quoteId='00000000-0000-0000-0000-000000000091',quote={...upload,id:quoteId,filename:'Cotizacion.pdf',storage_path:today.folder+'/'+quoteId+'.pdf'};
await db.query('insert into storage.objects(bucket_id,name)values($1,$2)',['client-documents',quote.storage_path]);
await db.query('select public.register_editable_document($1,$2,$3)',[JSON.stringify(quote),'cotizacion',JSON.stringify({version:1,kind:'cotizacion',fields:[],areas:[],rows:1})]);
assert.deepEqual((await db.query('select template_key,editable,revision from public.documents where id=$1',[quoteId])).rows[0],{template_key:'cotizacion',editable:true,revision:1});
await db.query('select public.assign_generated_document($1,$2,$3)',[quoteId,9001,null]);
await db.exec(`set request.jwt.claim.sub='${other}';`);assert.equal((await db.query('select * from public.document_versions where document_id=$1',[quoteId])).rows.length,0);
await db.exec('reset role;');
await db.exec(await readFile(new URL('../supabase/migrations/202611270010_shared_client_workspace.sql',import.meta.url),'utf8'));
await db.exec(`set role authenticated;set request.jwt.claim.sub='${staff}';`);
const sharedCustomers=[{id:9101,name:'Transportes Prueba · 12.345.678-5',rut:'12.345.678-5',phone:'912345678',plate:''},{id:9102,name:'Transportes Prueba · 11.111.111-1',rut:'11.111.111-1',phone:'',plate:''}];
const groupKey='transportes prueba',vehicle={id:'vehicle-one',groupKey,model:'Vito',plate:'ABCD12',billingId:9101};
const sharedPayload={vehicles:[vehicle],links:{},deletedGroups:[]};
const requestId='00000000-0000-0000-0000-000000000080';
const args=[0,JSON.stringify(sharedPayload),JSON.stringify(sharedCustomers),'{}',requestId];
assert.equal((await db.query('select public.save_client_workspace($1,$2,$3,$4,$5) as r',args)).rows[0].r.revision,1);
assert.equal((await db.query('select public.save_client_workspace($1,$2,$3,$4,$5) as r',args)).rows[0].r.revision,1);
assert.equal((await db.query('select count(*)::integer n from public.customers where id in (9101,9102)')).rows[0].n,2);
await assert.rejects(()=>db.query('select public.save_client_workspace($1,$2,$3,$4,$5)',[0,JSON.stringify(sharedPayload),'[]','{}','00000000-0000-0000-0000-000000000079']),/cambió/);
await assert.rejects(()=>db.query('select public.save_client_workspace($1,$2,$3,$4,$5)',[1,JSON.stringify({...sharedPayload,vehicles:[vehicle,{...vehicle,id:'two'}]}),'[]','{}','00000000-0000-0000-0000-000000000078']),/repetid/);
const sharedLink={groupKey,vehicleId:vehicle.id,billingId:9102},linkedPayload={...sharedPayload,links:{[quoteId]:sharedLink}};
await db.query('select public.save_client_workspace($1,$2,$3,$4,$5)',[1,JSON.stringify(linkedPayload),'[]',JSON.stringify({[quoteId]:{customerId:9001,revision:1}}),'00000000-0000-0000-0000-000000000077']);
assert.equal((await db.query('select customer_id from public.documents where id=$1',[quoteId])).rows[0].customer_id,9102);
assert.equal((await db.query('select storage_path from public.documents where id=$1',[quoteId])).rows[0].storage_path,quote.storage_path);
const sharedId='00000000-0000-0000-0000-000000000076',sharedDoc={...upload,id:sharedId,filename:'Compartido.pdf',storage_path:today.folder+'/'+sharedId+'.pdf'},sharedForm={version:1,kind:'cotizacion',fields:[],areas:[],rows:1};
await db.query('insert into storage.objects(bucket_id,name)values($1,$2)',['client-documents',sharedDoc.storage_path]);
const sharedArgs=[JSON.stringify(sharedDoc),'cotizacion',JSON.stringify(sharedForm),null,JSON.stringify(sharedLink),2,sharedId];
assert.equal((await db.query('select public.save_workspace_document($1,$2,$3,$4,$5,$6,$7) as r',sharedArgs)).rows[0].r.revision,1);
assert.equal((await db.query('select public.save_workspace_document($1,$2,$3,$4,$5,$6,$7) as r',sharedArgs)).rows[0].r.revision,1);
assert.equal((await db.query('select revision from public.client_workspace where id')).rows[0].revision,3);
const editSharedId='00000000-0000-0000-0000-000000000075',sharedEdit={...sharedDoc,id:editSharedId,storage_path:today.folder+'/'+editSharedId+'.pdf'};
await db.query('insert into storage.objects(bucket_id,name)values($1,$2)',['client-documents',sharedEdit.storage_path]);
await db.query('select public.save_workspace_document($1,$2,$3,$4,$5,$6,$7)',[JSON.stringify(sharedEdit),'cotizacion',JSON.stringify(sharedForm),JSON.stringify({id:sharedId,revision:1}),JSON.stringify(sharedLink),3,editSharedId]);
assert.equal((await db.query('select revision,customer_id from public.documents where id=$1',[sharedId])).rows[0].revision,2);
assert.equal((await db.query('select count(*)::integer n from public.document_versions where document_id=$1',[sharedId])).rows[0].n,2);
const lateId='00000000-0000-0000-0000-000000000074',late={...sharedDoc,id:lateId,storage_path:today.folder+'/'+lateId+'.pdf'};
await db.query('insert into storage.objects(bucket_id,name)values($1,$2)',['client-documents',late.storage_path]);
await assert.rejects(()=>db.query('select public.save_workspace_document($1,$2,$3,$4,$5,$6,$7)',[JSON.stringify(late),'cotizacion',JSON.stringify(sharedForm),JSON.stringify({id:sharedId,revision:1}),JSON.stringify(sharedLink),4,lateId]),/cambió/);
await assert.rejects(()=>db.query('select public.save_workspace_document($1,$2,$3,$4,$5,$6,$7)',[JSON.stringify(late),'cotizacion',JSON.stringify(sharedForm),null,JSON.stringify({...sharedLink,billingId:9002}),4,lateId]),/RUT/);
assert.equal((await db.query('select count(*)::integer n from public.documents where id=$1',[lateId])).rows[0].n,0);
assert.equal((await db.query('select revision from public.client_workspace where id')).rows[0].revision,4);
const sharedBackup=(await db.query('select public.business_backup_snapshot() as data')).rows[0].data;
assert.equal(sharedBackup.client_workspace[0].revision,4);assert.ok(sharedBackup.client_workspace_requests.length>=4);assert.ok(sharedBackup.document_versions.some(v=>v.document_id===sharedId));
await db.exec(`set request.jwt.claim.sub='${other}';`);
await assert.rejects(()=>db.query('select public.get_client_workspace()'),/no autorizado/);
assert.equal((await db.query('select * from public.client_workspace')).rows.length,0);
await assert.rejects(()=>db.exec('update public.client_workspace set revision=0'),/permission denied/);
await db.exec('reset role;set role anon;');await assert.rejects(()=>db.query('select public.get_client_workspace()'),/permission denied/);await db.exec('reset role;');
// Trash preserves links and versions; final purge cleans links without breaking other clients.
await db.exec(await readFile(new URL('202612150011_document_trash.sql',migrationRoot),'utf8'));
await db.exec(await readFile(new URL('202612150011_document_trash.sql',migrationRoot),'utf8'));
await db.exec(`set role authenticated;set request.jwt.claim.sub='${staff}';`);
await assert.rejects(()=>db.query('select * from public.queue_document_purge($1)',[[sharedId]]),/restaurado/);
await db.query('select public.set_workspace_document_deleted($1,true)',[sharedId]);
assert.ok((await db.query('select deleted_at from public.documents where id=$1',[sharedId])).rows[0].deleted_at);
assert.equal((await db.query('select count(*)::integer n from public.document_versions where document_id=$1',[sharedId])).rows[0].n,2);
let trashSnapshot=(await db.query('select public.get_client_workspace() data')).rows[0].data;
await db.query('select public.save_client_workspace($1,$2,$3,$4,$5)',[trashSnapshot.revision,JSON.stringify(trashSnapshot.payload),'[]','{}','00000000-0000-0000-0000-000000000081']);
await db.query('select public.set_workspace_document_deleted($1,false)',[sharedId]);
const restored=(await db.query('select deleted_at,customer_id,revision from public.documents where id=$1',[sharedId])).rows[0];assert.equal(restored.deleted_at,null);assert.equal(restored.revision,2);assert.equal(Number(restored.customer_id),sharedLink.billingId);
trashSnapshot=(await db.query('select public.get_client_workspace() data')).rows[0].data;assert.equal(trashSnapshot.payload.links[sharedId].vehicleId,sharedLink.vehicleId);
await db.query('select public.set_workspace_document_deleted($1,true)',[sharedId]);
await db.query('select * from public.queue_document_purge($1)',[[sharedId]]);
assert.equal((await db.query('select count(*)::integer n from public.documents where id=$1',[sharedId])).rows[0].n,0);
assert.equal((await db.query('select count(*)::integer n from public.document_versions where document_id=$1',[sharedId])).rows[0].n,0);
trashSnapshot=(await db.query('select public.get_client_workspace() data')).rows[0].data;assert.equal(trashSnapshot.payload.links[sharedId],undefined);
await db.query('select public.save_client_workspace($1,$2,$3,$4,$5)',[trashSnapshot.revision,JSON.stringify(trashSnapshot.payload),'[]','{}','00000000-0000-0000-0000-000000000082']);
await db.exec(`set request.jwt.claim.sub='${other}';`);await assert.rejects(()=>db.query('select public.set_workspace_document_deleted($1,true)',[sharedId]),/no autorizado/);await assert.rejects(()=>db.query('select * from public.queue_document_purge($1)',[[sharedId]]),/no autorizado/);await db.exec('reset role;');
await db.close()
console.log('Supabase: migraciones repetibles, acceso privado, usuario autorizado, guardado transaccional, conflictos, sincronización pública, precios y fecha verificados en PostgreSQL aislado.')
