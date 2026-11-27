begin;
alter table public.documents add column if not exists editable boolean not null default false;
alter table public.documents add column if not exists revision integer not null default 1 check(revision>0);
alter table public.documents add column if not exists revision_updated_at timestamptz;
create table if not exists public.document_versions(
 id uuid primary key,
 document_id uuid not null references public.documents(id) on delete cascade,
 revision integer not null check(revision>0),
 filename text not null,
 storage_path text not null unique,
 form_data jsonb not null,
 saved_at timestamptz not null default now(),
 saved_by uuid,
 unique(document_id,revision)
);
alter table public.document_versions enable row level security;
revoke all on public.document_versions from anon,authenticated;
grant select on public.document_versions to authenticated;
drop policy if exists document_versions_staff on public.document_versions;
create policy document_versions_staff on public.document_versions for select to authenticated using((select private.is_staff()));
create or replace function private.validate_template_data(p_data jsonb,p_key text) returns void
language plpgsql set search_path='' as $$begin
 if p_data is null or jsonb_typeof(p_data)<>'object' or p_data->>'version' is distinct from '1' or p_data->>'kind' is distinct from p_key or jsonb_typeof(p_data->'fields') is distinct from 'array' or jsonb_typeof(p_data->'areas') is distinct from 'array' or octet_length(p_data::text)>5242880 then raise exception 'Los datos editables no son válidos o superan 5 MB';end if;
 if jsonb_array_length(p_data->'fields')>512 or jsonb_array_length(p_data->'areas')>20 then raise exception 'El formulario tiene demasiados campos';end if;
end $$;
revoke all on function private.validate_template_data(jsonb,text) from public,anon,authenticated;

create or replace function public.register_editable_document(p_document jsonb,p_template_key text,p_form_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare doc_id uuid; existing public.document_versions;
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 perform private.validate_template_data(p_form_data,p_template_key);
 perform public.register_generated_document(p_document,p_template_key);
 doc_id:=(p_document->>'id')::uuid;
 perform 1 from public.documents where id=doc_id for update;
 insert into public.document_versions(id,document_id,revision,filename,storage_path,form_data,saved_by)
 values(doc_id,doc_id,1,p_document->>'filename',p_document->>'storage_path',p_form_data,auth.uid()) on conflict(document_id,revision) do nothing;
 select * into existing from public.document_versions where document_id=doc_id and revision=1;
 if existing.form_data is distinct from p_form_data or existing.storage_path is distinct from p_document->>'storage_path' or existing.filename is distinct from p_document->>'filename' then raise exception 'Documento registrado con otros datos';end if;
 update public.documents set editable=true where id=doc_id;
 return jsonb_build_object('document_id',doc_id,'revision',1);
end $$;

create or replace function public.save_generated_revision(p_document_id uuid,p_revision_id uuid,p_expected_revision integer,p_storage_path text,p_filename text,p_form_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare doc public.documents; existing public.document_versions; next_revision integer;
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 select * into doc from public.documents where id=p_document_id for update;
 if not found or not doc.editable or doc.deleted_at is not null or doc.template_key is null then raise exception 'Documento no disponible para editar';end if;
 perform private.validate_template_data(p_form_data,doc.template_key);
 select * into existing from public.document_versions where id=p_revision_id;
 if found then
  if existing.document_id is distinct from p_document_id or existing.storage_path is distinct from p_storage_path or existing.filename is distinct from p_filename or existing.form_data is distinct from p_form_data or existing.revision is distinct from p_expected_revision+1 then raise exception 'La versión fue registrada con otros datos';end if;
  return jsonb_build_object('document_id',p_document_id,'revision',existing.revision);
 end if;
 if doc.revision is distinct from p_expected_revision then raise exception 'El documento cambió en otro equipo. Vuelve a abrir la versión más reciente';end if;
 if p_revision_id is null or p_storage_path is distinct from to_char(now() at time zone 'America/Santiago','YYYY/MM')||'/'||p_revision_id::text||'.pdf' or p_filename is null or length(trim(p_filename)) not between 1 and 255 then raise exception 'Ruta o nombre del PDF no válido';end if;
 if exists(select 1 from public.document_purge_jobs where storage_path=p_storage_path) or not exists(select 1 from storage.objects where bucket_id='client-documents' and name=p_storage_path) then raise exception 'El PDF no está disponible en Storage';end if;
 next_revision:=doc.revision+1;
 insert into public.document_versions(id,document_id,revision,filename,storage_path,form_data,saved_by)
 values(p_revision_id,p_document_id,next_revision,p_filename,p_storage_path,p_form_data,auth.uid());
 update public.documents set revision=next_revision,filename=p_filename,storage_path=p_storage_path,revision_updated_at=now() where id=p_document_id;
 return jsonb_build_object('document_id',p_document_id,'revision',next_revision);
end $$;
revoke all on function public.register_editable_document(jsonb,text,jsonb) from public,anon;
revoke all on function public.save_generated_revision(uuid,uuid,integer,text,text,jsonb) from public,anon;
grant execute on function public.register_editable_document(jsonb,text,jsonb) to authenticated;
grant execute on function public.save_generated_revision(uuid,uuid,integer,text,text,jsonb) to authenticated;

-- Los PDF de las versiones anteriores también se protegen y se borran con la papelera.
drop policy if exists torakku_files_delete on storage.objects;
create policy torakku_files_delete on storage.objects for delete to authenticated using(
 (select private.is_staff()) and (bucket_id='product-images' or (bucket_id='client-documents'
 and not exists(select 1 from public.documents d where d.storage_path=name)
 and not exists(select 1 from public.document_versions v where v.storage_path=name)))
);
create or replace function public.queue_document_purge(p_ids uuid[])
returns table(id uuid,storage_path text) language plpgsql security definer set search_path='' as $$begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 perform d.id from public.documents d where d.id=any(coalesce(p_ids,'{}')) order by d.id for update;
 if exists(select 1 from public.documents d where d.id=any(coalesce(p_ids,'{}')) and d.deleted_at is null) then raise exception 'Un documento fue restaurado. Actualiza la papelera.';end if;
 insert into public.document_purge_jobs(id,storage_path,filename,requested_by)
 select v.id,v.storage_path,v.filename,auth.uid() from public.document_versions v join public.documents d on d.id=v.document_id where d.id=any(coalesce(p_ids,'{}')) and d.deleted_at is not null on conflict do nothing;
 insert into public.document_purge_jobs(id,storage_path,filename,requested_by)
 select d.id,d.storage_path,d.filename,auth.uid() from public.documents d where d.id=any(coalesce(p_ids,'{}')) and d.deleted_at is not null on conflict do nothing;
 delete from public.documents d where d.id=any(coalesce(p_ids,'{}')) and d.deleted_at is not null;
 return query select j.id,j.storage_path from public.document_purge_jobs j order by j.requested_at;
end $$;

create or replace function public.business_backup_snapshot() returns jsonb
language plpgsql stable security definer set search_path='' as $$begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 return jsonb_build_object('schema_version',5,'created_at',now(),
 'products',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.products t),
 'catalog_products',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.catalog_products t),
 'customers',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.customers t),
 'documents',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.documents t),
 'document_versions',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.document_versions t),
 'cash_movements',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.cash_movements t),
 'audit_events',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.audit_events t),
 'document_purge_jobs',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.document_purge_jobs t),
 'product_stock_movements',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.product_stock_movements t),
 'staff_members',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.staff_members t),
 'objects',(select coalesce(jsonb_agg(jsonb_build_object('bucket',o.bucket_id,'path',o.name)),'[]') from storage.objects o where o.bucket_id in ('client-documents','product-images')));
end $$;
commit;
