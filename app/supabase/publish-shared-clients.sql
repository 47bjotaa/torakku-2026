-- TORAKKU: ejecutar completo antes de publicar.
-- Conserva clientes, PDF y precios actuales; agrega fichas compartidas y cotización.

-- Preparada para producción; no se aplica desde la prueba local.
begin;
create or replace function public.register_generated_document(p_document jsonb,p_template_key text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare existing public.documents; doc_id uuid;
begin
 if not (select private.is_staff()) then raise exception 'Acceso no autorizado';end if;
 if p_template_key is null or p_template_key not in ('orden','imprimir','informe','peritaje','cotizacion') then raise exception 'Plantilla no válida';end if;
 if p_document->>'customer_id' is not null then raise exception 'El documento se asigna después de guardarlo';end if;
 doc_id:=(p_document->>'id')::uuid;
 select * into existing from public.documents where id=doc_id for update;
 if found then
  if existing.template_key is distinct from p_template_key or existing.storage_path is distinct from p_document->>'storage_path' or existing.filename is distinct from p_document->>'filename' or existing.document_date is distinct from (p_document->>'document_date')::date or existing.deleted_at is not null then raise exception 'Documento registrado con otros datos';end if;
  return;
 end if;
 perform public.register_documents(jsonb_build_array(p_document||jsonb_build_object('customer_name','Documento sin asignar','customer_id',null)));
 update public.documents set template_key=p_template_key where id=doc_id;
end $$;
revoke all on function public.register_generated_document(jsonb,text) from public,anon;
grant execute on function public.register_generated_document(jsonb,text) to authenticated;
commit;


-- Compartir fichas, vehículos y asignaciones. No elimina clientes ni PDF anteriores.
begin;
create table if not exists public.client_workspace(
 id boolean primary key default true check(id),revision bigint not null default 0,
 payload jsonb not null default '{"vehicles":[],"links":{},"deletedGroups":[]}'::jsonb,
 updated_at timestamptz not null default now()
);
insert into public.client_workspace(id) values(true) on conflict do nothing;
create table if not exists public.client_workspace_requests(
 id uuid primary key,fingerprint text not null,response jsonb not null,actor_id uuid,
 created_at timestamptz not null default now()
);
alter table public.client_workspace enable row level security;
alter table public.client_workspace_requests enable row level security;
revoke all on public.client_workspace,public.client_workspace_requests from anon,authenticated;
grant select on public.client_workspace,public.client_workspace_requests to authenticated;
drop policy if exists workspace_staff on public.client_workspace;
create policy workspace_staff on public.client_workspace for select to authenticated using((select private.is_staff()));
drop policy if exists workspace_requests_staff on public.client_workspace_requests;
create policy workspace_requests_staff on public.client_workspace_requests for select to authenticated using((select private.is_staff()));

create or replace function private.client_group_key(p_name text) returns text
language sql immutable set search_path='' as $$
 select translate(lower(regexp_replace(trim(regexp_replace(coalesce(p_name,''),'\s*·\s*([0-9.]+-[0-9kK]|RUT POR CONFIRMAR)\s*$','','i')),'\s+',' ','g')),
 'áàäâãåéèëêíìïîóòöôõúùüûñç','aaaaaaeeeeiiiiooooouuuunc');
$$;
revoke all on function private.client_group_key(text) from public,anon,authenticated;

create or replace function public.get_client_workspace() returns jsonb
language plpgsql security definer set search_path='' as $$begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 return (select jsonb_build_object('revision',revision,'payload',payload) from public.client_workspace where id);
end $$;

create or replace function private.workspace_link_customer(p_link jsonb,p_payload jsonb) returns bigint
language plpgsql set search_path='' as $$
declare group_key text;vehicle text;billing bigint;owner bigint;v jsonb;
begin
 if jsonb_typeof(p_link) is distinct from 'object' then raise exception 'Asignación inválida';end if;
 group_key:=coalesce(p_link->>'groupKey','');vehicle:=nullif(p_link->>'vehicleId','');billing:=nullif(p_link->>'billingId','')::bigint;
 if group_key='' then
  if vehicle is not null or billing is not null then raise exception 'Selecciona un cliente';end if;
  return null;
 end if;
 select id into owner from public.customers where deleted_at is null and private.client_group_key(name)=group_key order by id limit 1;
 if owner is null then raise exception 'Cliente no disponible';end if;
 if billing is not null then
  if not exists(select 1 from public.customers where id=billing and deleted_at is null and private.client_group_key(name)=group_key and trim(rut)<>'') then raise exception 'El RUT no pertenece al cliente';end if;
  owner:=billing;
 end if;
 if vehicle is not null then
  select value into v from jsonb_array_elements(p_payload->'vehicles') where value->>'id'=vehicle and value->>'groupKey'=group_key;
  if v is null and not (vehicle ~ '^existing-[0-9]+$' and exists(select 1 from public.customers where 'existing-'||id::text=vehicle and deleted_at is null and trim(plate)<>'' and private.client_group_key(name)=group_key)) then raise exception 'El vehículo no pertenece al cliente';end if;
 end if;
 return owner;
end $$;
revoke all on function private.workspace_link_customer(jsonb,jsonb) from public,anon,authenticated;

create or replace function private.validate_workspace(p_payload jsonb) returns void
language plpgsql set search_path='' as $$
declare v jsonb;link record;group_key text;
begin
 if p_payload is null or jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>2097152
 or jsonb_typeof(p_payload->'vehicles') is distinct from 'array' or jsonb_typeof(p_payload->'links') is distinct from 'object'
 or jsonb_typeof(p_payload->'deletedGroups') is distinct from 'array' then raise exception 'Ficha de clientes inválida';end if;
 if jsonb_array_length(p_payload->'vehicles')>10000 or jsonb_array_length(p_payload->'deletedGroups')>5000 then raise exception 'Demasiados registros';end if;
 if exists(select 1 from jsonb_array_elements(p_payload->'vehicles') a group by a->>'id' having count(*)>1)
 or exists(select 1 from jsonb_array_elements(p_payload->'vehicles') a group by a->>'plate' having count(*)>1) then raise exception 'Hay vehículos o patentes repetidos';end if;
 for v in select value from jsonb_array_elements(p_payload->'vehicles') loop
  if jsonb_typeof(v) is distinct from 'object' or coalesce(v->>'groupKey','')='' or coalesce(v->>'id','') !~ '^[a-zA-Z0-9_-]{1,80}$'
  or length(trim(coalesce(v->>'model',''))) not between 1 and 80 or coalesce(v->>'plate','') !~ '^[A-Z0-9]{4,10}$'
  then raise exception 'Modelo o patente inválidos';end if;
  perform private.workspace_link_customer(jsonb_build_object('groupKey',v->>'groupKey','billingId',v->'billingId'),p_payload);
  if coalesce(v->>'id','') ~ '^existing-' and not exists(select 1 from public.customers where 'existing-'||id::text=v->>'id' and private.client_group_key(name)=v->>'groupKey') then raise exception 'El vehículo cambió de cliente';end if;
 end loop;
 for group_key in select value from jsonb_array_elements_text(p_payload->'deletedGroups') loop
  if not exists(select 1 from public.customers where private.client_group_key(name)=group_key) then raise exception 'Cliente eliminado no disponible';end if;
 end loop;
 for link in select key,value from jsonb_each(p_payload->'links') loop
  if link.key !~ '^[a-f0-9-]{36}$' or not exists(select 1 from public.documents where id::text=link.key and deleted_at is null) then raise exception 'Documento no disponible';end if;
  perform private.workspace_link_customer(link.value,p_payload);
 end loop;
end $$;
revoke all on function private.validate_workspace(jsonb) from public,anon,authenticated;

create or replace function public.save_client_workspace(p_expected_revision bigint,p_payload jsonb,p_customers jsonb,p_document_versions jsonb,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_row public.client_workspace;memo public.client_workspace_requests;fingerprint text;item jsonb;link record;doc public.documents;owner bigint;expected jsonb;result jsonb;
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 if p_request_id is null or jsonb_typeof(p_customers) is distinct from 'array' or jsonb_array_length(p_customers)>500 or jsonb_typeof(p_document_versions) is distinct from 'object' then raise exception 'Solicitud inválida';end if;
 fingerprint:=md5(jsonb_build_object('payload',p_payload,'customers',p_customers,'documents',p_document_versions)::text);
 select * into current_row from public.client_workspace where id for update;
 select * into memo from public.client_workspace_requests where id=p_request_id;
 if found then
  if memo.fingerprint is distinct from fingerprint or memo.actor_id is distinct from auth.uid() then raise exception 'Solicitud registrada con otros datos';end if;
  return memo.response;
 end if;
 if current_row.revision is distinct from p_expected_revision then raise exception 'La ficha cambió en otro equipo. Actualiza antes de guardar.';end if;
 for item in select value from jsonb_array_elements(p_customers) loop
  if (item->>'id')::bigint not between 1 and 9007199254740991 or item->>'deleted_at' is not null then raise exception 'Cliente inválido';end if;
 end loop;
 perform public.save_customers(p_customers,'{}'::bigint[],'{}'::jsonb);
 perform private.validate_workspace(p_payload);
 for link in select key,value from jsonb_each(p_payload->'links') order by key loop
  if current_row.payload->'links'->link.key is not distinct from link.value then continue;end if;
  select * into doc from public.documents where id::text=link.key and deleted_at is null for update;
  expected:=p_document_versions->link.key;
  if expected is null or doc.customer_id is distinct from nullif(expected->>'customerId','')::bigint or doc.revision is distinct from (expected->>'revision')::integer then raise exception 'El documento cambió en otro equipo. Actualiza antes de asignar.';end if;
  if p_payload->'deletedGroups' ? (link.value->>'groupKey') then raise exception 'Restaura el cliente antes de asignar documentos';end if;
  owner:=private.workspace_link_customer(link.value,p_payload);
  update public.documents set customer_id=owner,customer_name=coalesce((select name from public.customers where id=owner),'Documento sin asignar') where id=doc.id;
 end loop;
 if exists(select 1 from jsonb_object_keys(current_row.payload->'links') k where not (p_payload->'links' ? k)) then raise exception 'No se pueden quitar asignaciones sin registrar el nuevo destino';end if;
 update public.client_workspace set revision=revision+1,payload=p_payload,updated_at=now() where id returning jsonb_build_object('revision',revision) into result;
 insert into public.client_workspace_requests(id,fingerprint,response,actor_id) values(p_request_id,fingerprint,result,auth.uid());
 insert into public.audit_events(actor_id,entity,record_id,action,before_data,after_data) values(auth.uid(),'client_workspace',p_request_id::text,'UPDATE',jsonb_build_object('revision',current_row.revision),result);
 return result;
end $$;

create or replace function public.save_workspace_document(p_document jsonb,p_template_key text,p_form_data jsonb,p_editing jsonb,p_link jsonb,p_expected_workspace_revision bigint,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_row public.client_workspace;memo public.client_workspace_requests;fingerprint text;doc_id uuid;result jsonb;next_payload jsonb;owner bigint;doc public.documents;
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 if p_request_id is null then raise exception 'Solicitud inválida';end if;
 fingerprint:=md5(jsonb_build_object('document',p_document,'template',p_template_key,'form',p_form_data,'editing',p_editing,'link',p_link)::text);
 select * into current_row from public.client_workspace where id for update;
 select * into memo from public.client_workspace_requests where id=p_request_id;
 if found then
  if memo.fingerprint is distinct from fingerprint or memo.actor_id is distinct from auth.uid() then raise exception 'Solicitud registrada con otros datos';end if;
  return memo.response;
 end if;
 if current_row.revision is distinct from p_expected_workspace_revision then raise exception 'La ficha cambió en otro equipo. Actualiza antes de guardar.';end if;
 if p_editing is not null then
  result:=public.save_generated_revision((p_editing->>'id')::uuid,(p_document->>'id')::uuid,(p_editing->>'revision')::integer,p_document->>'storage_path',p_document->>'filename',p_form_data);
 elsif p_template_key is not null then
  result:=public.register_editable_document(p_document,p_template_key,p_form_data);
 else
  perform public.register_documents(jsonb_build_array(p_document));
  result:=jsonb_build_object('document_id',p_document->>'id','revision',1);
 end if;
 doc_id:=(result->>'document_id')::uuid;
 next_payload:=current_row.payload;
 if p_link is not null then
  if next_payload->'deletedGroups' ? (p_link->>'groupKey') then raise exception 'Restaura el cliente antes de guardar documentos';end if;
  owner:=private.workspace_link_customer(p_link,next_payload);
  next_payload:=jsonb_set(next_payload,array['links',doc_id::text],p_link,true);
  update public.documents set customer_id=owner,customer_name=coalesce((select name from public.customers where id=owner),'Documento sin asignar') where id=doc_id;
 end if;
 perform private.validate_workspace(next_payload);
 update public.client_workspace set revision=revision+1,payload=next_payload,updated_at=now() where id;
 result:=result||jsonb_build_object('workspace_revision',current_row.revision+1);
 insert into public.client_workspace_requests(id,fingerprint,response,actor_id) values(p_request_id,fingerprint,result,auth.uid());
 return result;
end $$;

revoke all on function public.get_client_workspace() from public,anon;
revoke all on function public.save_client_workspace(bigint,jsonb,jsonb,jsonb,uuid) from public,anon;
revoke all on function public.save_workspace_document(jsonb,text,jsonb,jsonb,jsonb,bigint,uuid) from public,anon;
grant execute on function public.get_client_workspace() to authenticated;
grant execute on function public.save_client_workspace(bigint,jsonb,jsonb,jsonb,uuid) to authenticated;
grant execute on function public.save_workspace_document(jsonb,text,jsonb,jsonb,jsonb,bigint,uuid) to authenticated;

-- Include shared metadata in backups without changing or removing prior exports.
do $$begin
 if to_regprocedure('private.business_backup_snapshot_base()') is null then
  alter function public.business_backup_snapshot() set schema private;
  alter function private.business_backup_snapshot() rename to business_backup_snapshot_base;
 end if;
end $$;
revoke all on function private.business_backup_snapshot_base() from public,anon,authenticated;
create or replace function public.business_backup_snapshot() returns jsonb
language plpgsql security definer set search_path='' as $$begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 return private.business_backup_snapshot_base()||jsonb_build_object('schema_version',5,
 'client_workspace',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.client_workspace t),
 'client_workspace_requests',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.client_workspace_requests t));
end $$;
revoke all on function public.business_backup_snapshot() from public,anon;
grant execute on function public.business_backup_snapshot() to authenticated;
commit;
