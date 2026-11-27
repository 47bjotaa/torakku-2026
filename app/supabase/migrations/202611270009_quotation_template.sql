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
