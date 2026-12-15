-- Papelera de documentos generados: conserva asignaciones al restaurar.
begin;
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
  if link.key !~ '^[a-f0-9-]{36}$' or not exists(select 1 from public.documents where id::text=link.key) then raise exception 'Documento no disponible';end if;
  perform private.workspace_link_customer(link.value,p_payload);
 end loop;
end $$;
revoke all on function private.validate_workspace(jsonb) from public,anon,authenticated;


create or replace function public.set_workspace_document_deleted(p_id uuid,p_deleted boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 if p_deleted is null then raise exception 'Solicitud invalida';end if;
 perform 1 from public.client_workspace where id for update;
 perform 1 from public.documents where id=p_id for update;
 if not found then raise exception 'Documento no disponible';end if;
 update public.documents set deleted_at=case when p_deleted then coalesce(deleted_at,now()) else null end where id=p_id;
 update public.client_workspace set revision=revision+1,updated_at=now() where id;
end $$;
revoke all on function public.set_workspace_document_deleted(uuid,boolean) from public,anon;
grant execute on function public.set_workspace_document_deleted(uuid,boolean) to authenticated;

-- Keep the durable purge queue and remove only metadata for purged documents.
do $$begin
 if to_regprocedure('private.queue_document_purge_base(uuid[])') is null then
  alter function public.queue_document_purge(uuid[]) set schema private;
  alter function private.queue_document_purge(uuid[]) rename to queue_document_purge_base;
 end if;
end $$;
revoke all on function private.queue_document_purge_base(uuid[]) from public,anon,authenticated;
create or replace function public.queue_document_purge(p_ids uuid[])
returns table(id uuid,storage_path text) language plpgsql security definer set search_path='' as $$
declare payload_before jsonb;links_after jsonb;
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 select payload into payload_before from public.client_workspace where client_workspace.id for update;
 return query select * from private.queue_document_purge_base(p_ids);
 select coalesce(jsonb_object_agg(e.key,e.value),'{}'::jsonb) into links_after
 from jsonb_each(payload_before->'links') e where exists(select 1 from public.documents d where d.id::text=e.key);
 if links_after is distinct from payload_before->'links' then
  update public.client_workspace set payload=jsonb_set(payload,array['links'],links_after),revision=revision+1,updated_at=now() where client_workspace.id;
 end if;
end $$;
revoke all on function public.queue_document_purge(uuid[]) from public,anon;
grant execute on function public.queue_document_purge(uuid[]) to authenticated;
commit;
