-- Importación histórica autenticada. La fecha representa el mes de la carpeta,
-- no un día de atención inventado. Los documentos nuevos conservan precisión de día.
begin;
alter table public.documents add column if not exists date_precision text not null default 'day' check(date_precision in ('day','month'));
alter table public.documents drop constraint if exists documents_customer_id_fkey;
alter table public.documents add constraint documents_customer_id_fkey foreign key(customer_id) references public.customers(id) on delete set null;
create or replace function private.validate_document_date() returns trigger
language plpgsql set search_path='' as $$
begin
 if (select auth.uid()) is not null and current_setting('torakku.legacy_import',true) is distinct from 'on' and
    (tg_op='INSERT' or new.document_date is distinct from old.document_date) and
    new.document_date<>(now() at time zone 'America/Santiago')::date then
  raise exception 'Solo se permite la fecha actual de Chile.';
 end if;
 return new;
end;$$;
revoke all on function private.validate_document_date() from public;
create or replace function public.import_legacy_document(p_id uuid,p_reference text,p_client text,p_filename text,p_path text,p_year integer,p_month integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare customer bigint;existing uuid;
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 if p_path not like 'legacy/%' or length(trim(p_reference))=0 or length(trim(p_client))=0 or p_year not between 1900 and 2100 or p_month not between 1 and 12 then raise exception 'Documento histórico inválido';end if;
 select id into existing from public.documents where legacy_reference=p_reference;
 if existing is not null then return existing;end if;
 select id into customer from public.customers where lower(name)=lower(trim(p_client)) and deleted_at is null limit 1;
 if customer is null then insert into public.customers(name)values(trim(p_client))returning id into customer;end if;
 perform set_config('torakku.legacy_import','on',true);
 insert into public.documents(id,customer_id,customer_name,filename,storage_path,document_date,date_precision,legacy_reference)
 values(p_id,customer,trim(p_client),p_filename,p_path,make_date(p_year,p_month,1),'month',p_reference);
 perform set_config('torakku.legacy_import','off',true);
 return p_id;
end;$$;
revoke all on function public.import_legacy_document(uuid,text,text,text,text,integer,integer) from public,anon;
grant execute on function public.import_legacy_document(uuid,text,text,text,text,integer,integer) to authenticated;
commit;
