-- Entradas, salidas y conteos. No modifica las cantidades existentes.
begin;
create table if not exists public.product_stock_movements (
 id uuid primary key default gen_random_uuid(), request_id uuid not null unique default gen_random_uuid(),
 product_id text references public.products(id) on delete set null,
 product_key text not null, product_name text not null,
 kind text not null check(kind in ('entry','exit','adjustment')),
 quantity integer check(quantity>=0), before_stock integer, after_stock integer,
 product_version uuid not null, created_by uuid, created_at timestamptz not null default now()
);
create index if not exists stock_history_product on public.product_stock_movements(product_key,created_at desc);
alter table public.product_stock_movements enable row level security;
revoke all on public.product_stock_movements from anon,authenticated;
grant select on public.product_stock_movements to authenticated;
drop policy if exists stock_history_staff on public.product_stock_movements;
create policy stock_history_staff on public.product_stock_movements for select to authenticated using ((select private.is_staff()));

-- Captura ajustes provenientes de fichas antiguas o importaciones administrativas.
create or replace function private.capture_stock_adjustment() returns trigger
language plpgsql security definer set search_path='' as $$begin
 if current_setting('torakku.stock_operation',true)='on' then return null;end if;
 if (tg_op='INSERT' and new.stock is not null) or (tg_op='UPDATE' and new.stock is distinct from old.stock) then
  insert into public.product_stock_movements(product_id,product_key,product_name,kind,quantity,before_stock,after_stock,product_version,created_by)
  values(new.id,new.id,new.name,'adjustment',new.stock,case when tg_op='UPDATE' then old.stock end,new.stock,new.version,auth.uid());
 end if;return null;
end;$$;
revoke all on function private.capture_stock_adjustment() from public,anon,authenticated;
drop trigger if exists stock_adjustment_history on public.products;
create trigger stock_adjustment_history after insert or update of stock on public.products for each row execute function private.capture_stock_adjustment();

create or replace function public.move_product_stock(p_product_id text,p_kind text,p_quantity integer,p_request_id uuid,p_expected_version uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare product public.products; previous public.product_stock_movements; next_stock bigint; next_version uuid;
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 if p_product_id is null or p_request_id is null or p_expected_version is null or p_kind is null or p_kind not in ('entry','exit','adjustment') or p_quantity is null or p_quantity<0 or (p_kind<>'adjustment' and p_quantity=0) then raise exception 'Cantidad inválida';end if;
 -- Mismo bloqueo que save_products: ningún guardado de precios pisa un movimiento.
 lock table public.products in share row exclusive mode;
 select * into previous from public.product_stock_movements where request_id=p_request_id;
 if found then
  if previous.product_key<>p_product_id or previous.kind<>p_kind or previous.quantity is distinct from p_quantity then raise exception 'Este intento ya contiene otro movimiento';end if;
  return jsonb_build_object('stock',previous.after_stock,'version',previous.product_version);
 end if;
 select * into product from public.products where id=p_product_id for update;
 if not found then raise exception 'El repuesto ya no está disponible';end if;
 if product.version<>p_expected_version then raise exception 'El stock cambió en otro equipo. Actualiza antes de guardar.';end if;
 if product.stock is null and p_kind<>'adjustment' then raise exception 'Primero registra el conteo inicial';end if;
 next_stock:=case p_kind when 'entry' then product.stock::bigint+p_quantity when 'exit' then product.stock::bigint-p_quantity else p_quantity end;
 if next_stock<0 then raise exception 'No hay stock suficiente para esta salida';end if;
 if next_stock>2147483647 then raise exception 'La cantidad supera el máximo permitido';end if;
 perform set_config('torakku.stock_operation','on',true);
 update public.products set stock=next_stock::integer where id=p_product_id returning version into next_version;
 perform set_config('torakku.stock_operation','off',true);
 insert into public.product_stock_movements(request_id,product_id,product_key,product_name,kind,quantity,before_stock,after_stock,product_version,created_by)
 values(p_request_id,product.id,product.id,product.name,p_kind,p_quantity,product.stock,next_stock::integer,next_version,auth.uid());
 return jsonb_build_object('stock',next_stock,'version',next_version);
end;$$;
revoke all on function public.move_product_stock(text,text,integer,uuid,uuid) from public,anon;
grant execute on function public.move_product_stock(text,text,integer,uuid,uuid) to authenticated;

-- El respaldo también conserva el historial de existencias.
create or replace function public.business_backup_snapshot() returns jsonb
language plpgsql stable security definer set search_path='' as $$begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 return jsonb_build_object('schema_version',5,'created_at',now(),
 'products',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.products t),
 'catalog_products',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.catalog_products t),
 'customers',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.customers t),
 'documents',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.documents t),
 'cash_movements',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.cash_movements t),
 'audit_events',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.audit_events t),
 'document_purge_jobs',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.document_purge_jobs t),
 'product_stock_movements',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.product_stock_movements t),
 'staff_members',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.staff_members t),
 'objects',(select coalesce(jsonb_agg(jsonb_build_object('bucket',o.bucket_id,'path',o.name)),'[]') from storage.objects o where o.bucket_id in ('client-documents','product-images')));
end;$$;
commit;
