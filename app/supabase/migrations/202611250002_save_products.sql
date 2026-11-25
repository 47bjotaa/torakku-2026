-- TORAKKU 2026 · 02 · Guardado transaccional y control de concurrencia.
begin;
create or replace function public.save_products(p_products jsonb,p_expected_versions jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actual_versions jsonb;
begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;
 if jsonb_typeof(p_products) is distinct from 'array' or jsonb_typeof(p_expected_versions) is distinct from 'object' then raise exception 'Formato inválido';end if;
 lock table public.products in share row exclusive mode;
 select coalesce(jsonb_object_agg(id,version::text),'{}'::jsonb) into actual_versions from public.products;
 if actual_versions is distinct from p_expected_versions then raise exception 'Los repuestos cambiaron en otro equipo';end if;
 delete from public.products where id not in(select item->>'id' from jsonb_array_elements(p_products)item);
 insert into public.products(id,name,code,supplier,models,image_url,base_cost,supplier_discount,markup_percent,location,stock,minimum_stock,source_data)
 select id,name,code,supplier,models,image_url,base_cost,supplier_discount,markup_percent,location,stock,minimum_stock,source_data
 from jsonb_to_recordset(p_products) as p(id text,name text,code text,supplier text,models text[],image_url text,base_cost numeric,supplier_discount numeric,markup_percent numeric,location text,stock integer,minimum_stock integer,source_data jsonb)
 on conflict(id) do update set name=excluded.name,code=excluded.code,supplier=excluded.supplier,models=excluded.models,image_url=excluded.image_url,base_cost=excluded.base_cost,supplier_discount=excluded.supplier_discount,markup_percent=excluded.markup_percent,location=excluded.location,stock=excluded.stock,minimum_stock=excluded.minimum_stock,source_data=excluded.source_data
 where row(products.name,products.code,products.supplier,products.models,products.image_url,products.base_cost,products.supplier_discount,products.markup_percent,products.location,products.stock,products.minimum_stock,products.source_data) is distinct from row(excluded.name,excluded.code,excluded.supplier,excluded.models,excluded.image_url,excluded.base_cost,excluded.supplier_discount,excluded.markup_percent,excluded.location,excluded.stock,excluded.minimum_stock,excluded.source_data);
 select coalesce(jsonb_object_agg(id,version::text),'{}'::jsonb) into actual_versions from public.products;
 return actual_versions;
end;$$;
revoke all on function public.save_products(jsonb,jsonb) from public,anon;
grant execute on function public.save_products(jsonb,jsonb) to authenticated;
commit;
