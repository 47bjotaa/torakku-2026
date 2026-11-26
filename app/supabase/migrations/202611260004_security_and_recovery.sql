-- No borra datos existentes. Ejecutar antes de publicar la nueva aplicación.
begin;

update storage.buckets set public=false,file_size_limit=26214400,allowed_mime_types=array['application/pdf'] where id='client-documents';
update storage.buckets set public=true,file_size_limit=2097152,allowed_mime_types=array['image/png','image/jpeg','image/webp'] where id='product-images';

-- Un segundo factor configurado se exige también en la base de datos.
create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.staff_members where user_id=(select auth.uid()))
 and (not exists(select 1 from auth.mfa_factors where user_id=(select auth.uid()) and status::text='verified')
      or coalesce((select auth.jwt())->>'aal','aal1')='aal2');
$$;
revoke all on function private.is_staff() from public,anon;
grant execute on function private.is_staff() to authenticated;

create table if not exists public.audit_events (
 id uuid primary key default gen_random_uuid(), occurred_at timestamptz not null default now(),
 actor_id uuid, entity text not null, record_id text not null, action text not null,
 before_data jsonb, after_data jsonb
);
alter table public.audit_events enable row level security;
revoke all on public.audit_events from anon,authenticated;
grant select on public.audit_events to authenticated;
drop policy if exists audit_staff_read on public.audit_events;
create policy audit_staff_read on public.audit_events for select to authenticated using ((select private.is_staff()));
create or replace function private.audit_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.audit_events(actor_id,entity,record_id,action,before_data,after_data)
 values(auth.uid(),tg_table_name,case when tg_op='DELETE' then old.id::text else new.id::text end,tg_op,
 case when tg_op<>'INSERT' then to_jsonb(old)-'source_data' end,
 case when tg_op<>'DELETE' then to_jsonb(new)-'source_data' end);
 return null;
end;$$;
revoke all on function private.audit_change() from public,anon,authenticated;
do $$declare t text;begin
 foreach t in array array['products','customers','documents','cash_movements'] loop
  execute format('drop trigger if exists audit_changes on public.%I',t);
  execute format('create trigger audit_changes after insert or update or delete on public.%I for each row execute function private.audit_change()',t);
 end loop;
end;$$;

-- Caja: conservar el original, anular una única vez con el importe opuesto.
alter table public.cash_movements add column if not exists reverses_movement_id bigint unique references public.cash_movements(id);
alter table public.cash_movements add column if not exists request_id uuid not null default gen_random_uuid() unique;
alter table public.cash_movements add column if not exists created_by uuid;
create or replace function private.stamp_cash_actor() returns trigger
language plpgsql set search_path='' as $$begin new.created_by:=auth.uid();return new;end;$$;
revoke all on function private.stamp_cash_actor() from public,anon,authenticated;
drop trigger if exists cash_actor on public.cash_movements;
create trigger cash_actor before insert on public.cash_movements for each row execute function private.stamp_cash_actor();
revoke update,delete on public.cash_movements from authenticated;
drop policy if exists staff_only on public.cash_movements;
drop policy if exists cash_read on public.cash_movements;
drop policy if exists cash_insert on public.cash_movements;
create policy cash_read on public.cash_movements for select to authenticated using ((select private.is_staff()));
-- Todas las escrituras pasan por funciones que validan importes e idempotencia.
revoke insert on public.cash_movements from authenticated;
create or replace function public.record_cash_movement(p_request_id uuid,p_description text,p_amount bigint)
returns bigint language plpgsql security definer set search_path='' as $$
declare existing public.cash_movements; result bigint;
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 if p_request_id is null or p_amount is null or p_amount=0 or abs(p_amount::numeric)>999999999999 or length(trim(coalesce(p_description,''))) not between 1 and 500 then raise exception 'Movimiento inválido';end if;
 -- Serializa reintentos de una misma solicitud sin bloquear movimientos distintos.
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 select * into existing from public.cash_movements where request_id=p_request_id;
 if found then
  if existing.description<>trim(p_description) or existing.amount<>p_amount or existing.reverses_movement_id is not null then raise exception 'La solicitud ya contiene otro movimiento';end if;
  return existing.id;
 end if;
 insert into public.cash_movements(description,amount,request_id) values(trim(p_description),p_amount,p_request_id) returning id into result;
 return result;
end;$$;
create or replace function public.reverse_cash_movement(p_id bigint)
returns bigint language plpgsql security definer set search_path='' as $$
declare original public.cash_movements; result bigint;
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 select * into original from public.cash_movements where id=p_id for update;
 if not found or original.reverses_movement_id is not null then raise exception 'Movimiento no anulable';end if;
 select id into result from public.cash_movements where reverses_movement_id=p_id;
 if found then return result;end if;
 insert into public.cash_movements(description,amount,reverses_movement_id)
 values('Anulación: '||original.description,-original.amount,original.id) returning id into result;
 return result;
end;$$;

-- Versiones por contacto para no pisar cambios hechos desde otro equipo.
alter table public.customers add column if not exists version uuid not null default gen_random_uuid();
alter table public.customers add column if not exists updated_at timestamptz not null default now();
drop trigger if exists customers_updated on public.customers;
create trigger customers_updated before update on public.customers for each row execute function private.refresh_product();
revoke insert,update,delete on public.customers from authenticated;
create or replace function public.save_customers(p_changes jsonb,p_delete_ids bigint[],p_versions jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare item jsonb; row_id bigint; current_version uuid; expected text; previous public.customers;
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_typeof(p_versions) is distinct from 'object' then raise exception 'Datos inválidos';end if;
 perform id from public.customers where id in (select (v->>'id')::bigint from jsonb_array_elements(p_changes) v) or id=any(coalesce(p_delete_ids,'{}')) order by id for update;
 for item in select value from jsonb_array_elements(p_changes) loop
  row_id:=(item->>'id')::bigint; expected:=p_versions->>row_id::text;
  select * into previous from public.customers where id=row_id;
  current_version:=previous.version;
  if found and expected is null and previous.name=trim(item->>'name') and previous.rut=coalesce(item->>'rut','') and previous.phone=coalesce(item->>'phone','') and previous.plate=coalesce(item->>'plate','') and previous.deleted_at is not distinct from (item->>'deleted_at')::timestamptz then continue;end if;
  if (found and current_version::text is distinct from expected) or (not found and expected is not null) then raise exception 'El contacto cambió en otro equipo. Actualiza antes de guardar.';end if;
  if row_id is null or length(trim(coalesce(item->>'name',''))) not between 1 and 180 then raise exception 'Nombre inválido';end if;
  insert into public.customers(id,name,rut,phone,plate,deleted_at)
  values(row_id,trim(item->>'name'),coalesce(item->>'rut',''),coalesce(item->>'phone',''),coalesce(item->>'plate',''),(item->>'deleted_at')::timestamptz)
  on conflict(id) do update set name=excluded.name,rut=excluded.rut,phone=excluded.phone,plate=excluded.plate,deleted_at=excluded.deleted_at;
 end loop;
 foreach row_id in array coalesce(p_delete_ids,'{}') loop
  select version into current_version from public.customers where id=row_id and deleted_at is not null;
  if not found or current_version::text is distinct from p_versions->>row_id::text then raise exception 'El contacto cambió o fue restaurado. Actualiza la papelera.';end if;
  delete from public.customers where id=row_id;
 end loop;
end;$$;

-- Borrado recuperable: retirar el registro y crear el trabajo en una transacción.
-- Si Storage falla, el trabajo sigue disponible para reintentar. Una restauración
-- concurrente gana el bloqueo o aborta el vaciado antes de borrar ningún archivo.
create table if not exists public.document_purge_jobs (
 id uuid primary key, storage_path text not null unique, filename text not null,
 requested_by uuid, requested_at timestamptz not null default now()
);
alter table public.document_purge_jobs enable row level security;
revoke all on public.document_purge_jobs from anon,authenticated;
grant select on public.document_purge_jobs to authenticated;
drop policy if exists purge_staff_read on public.document_purge_jobs;
create policy purge_staff_read on public.document_purge_jobs for select to authenticated using ((select private.is_staff()));
create or replace function public.queue_document_purge(p_ids uuid[])
returns table(id uuid,storage_path text) language plpgsql security definer set search_path='' as $$
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 perform d.id from public.documents d where d.id=any(coalesce(p_ids,'{}')) order by d.id for update;
 if exists(select 1 from public.documents d where d.id=any(coalesce(p_ids,'{}')) and d.deleted_at is null) then raise exception 'Un documento fue restaurado. Actualiza la papelera.';end if;
 insert into public.document_purge_jobs(id,storage_path,filename,requested_by)
 select d.id,d.storage_path,d.filename,auth.uid() from public.documents d where d.id=any(coalesce(p_ids,'{}')) and d.deleted_at is not null
 on conflict do nothing;
 delete from public.documents d where d.id=any(coalesce(p_ids,'{}')) and d.deleted_at is not null;
 return query select j.id,j.storage_path from public.document_purge_jobs j order by j.requested_at;
end;$$;
create or replace function public.complete_document_purge(p_ids uuid[])
returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 if exists(select 1 from public.document_purge_jobs j join storage.objects o on o.bucket_id='client-documents' and o.name=j.storage_path where j.id=any(p_ids)) then raise exception 'Todavía hay archivos pendientes de borrar';end if;
 delete from public.document_purge_jobs where id=any(p_ids);
end;$$;

-- Evita eliminar el objeto de un documento que todavía está registrado.
drop policy if exists torakku_files_staff on storage.objects;
drop policy if exists torakku_files_read on storage.objects;
drop policy if exists torakku_files_insert on storage.objects;
drop policy if exists torakku_files_update on storage.objects;
drop policy if exists torakku_files_delete on storage.objects;
create policy torakku_files_read on storage.objects for select to authenticated using (bucket_id in ('client-documents','product-images') and (select private.is_staff()));
create policy torakku_files_insert on storage.objects for insert to authenticated with check (bucket_id in ('client-documents','product-images') and (select private.is_staff()));
create policy torakku_files_update on storage.objects for update to authenticated using (bucket_id='product-images' and (select private.is_staff())) with check (bucket_id='product-images' and (select private.is_staff()));
create policy torakku_files_delete on storage.objects for delete to authenticated using (
 (select private.is_staff()) and (bucket_id='product-images' or (bucket_id='client-documents' and not exists(select 1 from public.documents d where d.storage_path=name)))
);
-- Documentos: el cliente solo puede cambiar su estado de papelera.
revoke insert,update,delete on public.documents from authenticated;
grant update(deleted_at) on public.documents to authenticated;
create or replace function public.register_documents(p_documents jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare item jsonb; doc public.documents; doc_id uuid; doc_path text; today date:=(now() at time zone 'America/Santiago')::date;
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 if jsonb_typeof(p_documents) is distinct from 'array' or jsonb_array_length(p_documents) not between 1 and 30 then raise exception 'Documentos inválidos';end if;
 for item in select value from jsonb_array_elements(p_documents) loop
  doc_id:=(item->>'id')::uuid;
  doc_path:=to_char(today,'YYYY/MM')||'/'||doc_id::text||'.pdf';
  if (item->>'document_date')::date is distinct from today or item->>'storage_path' is distinct from doc_path
    or doc_id is null or length(trim(coalesce(item->>'customer_name',''))) not between 1 and 180 or length(coalesce(item->>'filename','')) not between 1 and 255 then raise exception 'Documento inválido o fecha distinta a hoy';end if;
  if exists(select 1 from public.document_purge_jobs where id=doc_id) then raise exception 'El documento está en proceso de borrado';end if;
  if not exists(select 1 from storage.objects where bucket_id='client-documents' and name=doc_path) then raise exception 'El PDF no está disponible en Storage';end if;
  insert into public.documents(id,customer_id,customer_name,filename,storage_path,document_date)
  values(doc_id,(item->>'customer_id')::bigint,trim(item->>'customer_name'),item->>'filename',doc_path,today) on conflict(id) do nothing;
  select * into doc from public.documents where id=doc_id;
  if doc.storage_path<>doc_path or doc.filename<>item->>'filename' or doc.customer_name<>trim(item->>'customer_name') or doc.deleted_at is not null then raise exception 'El documento ya existe con otros datos';end if;
 end loop;
end;$$;

create or replace function public.business_backup_snapshot() returns jsonb
language plpgsql stable security definer set search_path='' as $$begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 return jsonb_build_object('schema_version',4,'created_at',now(),
 'products',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.products t),
 'catalog_products',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.catalog_products t),
 'customers',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.customers t),
 'documents',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.documents t),
 'cash_movements',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.cash_movements t),
 'audit_events',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.audit_events t),
 'document_purge_jobs',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.document_purge_jobs t),
 'staff_members',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.staff_members t),
 'objects',(select coalesce(jsonb_agg(jsonb_build_object('bucket',o.bucket_id,'path',o.name)),'[]') from storage.objects o where o.bucket_id in ('client-documents','product-images')));
end;$$;

create or replace function public.torakku_security_version() returns integer
language plpgsql stable security definer set search_path='' as $$begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;return 4;
end;$$;
do $$declare signature text;begin
 foreach signature in array array['record_cash_movement(uuid,text,bigint)','reverse_cash_movement(bigint)','save_customers(jsonb,bigint[],jsonb)','queue_document_purge(uuid[])','complete_document_purge(uuid[])','register_documents(jsonb)','business_backup_snapshot()','torakku_security_version()'] loop
  execute 'revoke all on function public.'||signature||' from public,anon';
  execute 'grant execute on function public.'||signature||' to authenticated';
 end loop;
end;$$;
commit;
