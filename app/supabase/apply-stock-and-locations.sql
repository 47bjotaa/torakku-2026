-- Copiar TODO este archivo actualizado en una consulta nueva de SQL Editor.
-- Activa movimientos y asigna ubicaciones sin tablas temporales.
rollback;
begin;
-- Entradas, salidas y conteos. No modifica las cantidades existentes.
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
-- Ubicaciones de Sandra. Solo cambia ubicación: conserva precios y cantidades.
-- DELSA conserva DR5171 (foto 8896); OM651 conserva MOT00351.
-- Un único bloque: no requiere tablas temporales ni estado de otra consulta.
do $warehouse_locations$
declare
 mapping jsonb := $warehouse_data$
[
 {"product_id": "0", "expected_code": "17959", "expected_name": "BOMBA AGUA ACTROS C/ RETAR FEBI", "location": "A31.1"},
 {"product_id": "1", "expected_code": "9978", "expected_name": "TENSOR CORREA ACTROS POLEA METALICA (INPART)", "location": "A31.2"},
 {"product_id": "2", "expected_code": "25200", "expected_name": "REPARACION RETARDADOR ACTROS VR 115HV MEMBRANA ( IMPART)", "location": "A38.1"},
 {"product_id": "3", "expected_code": "25220", "expected_name": "REPARACION RETARDADOR ACTROS VOIT 115 SELLOS (DPH )", "location": "A38.2"},
 {"product_id": "4", "expected_code": "7937", "expected_name": "JUEGO DE EMPAQUETADURA MP2 ACTROS OM 501 LA COMPLETO ( DPH)", "location": "A26.1"},
 {"product_id": "5", "expected_code": "24934", "expected_name": "SOPORTE MOTOR DELANTERO Y TRASERO ACTROS DE FIERRO", "location": "A30.2"},
 {"product_id": "6", "expected_code": "2861", "expected_name": "CILINDRO EMBRAGUE ACTROS HOYO GRANDE (SAMPA)", "location": "A39.1"},
 {"product_id": "7", "expected_code": "21863", "expected_name": "SERVO EMBRAGUE ACTROS PENTOSIN (FEBI)", "location": "A27.2"},
 {"product_id": "8", "expected_code": "20267", "expected_name": "SERVO EMBRAGUE ACTROS PENTOSIN (MAY)", "location": "A27.1"},
 {"product_id": "9", "expected_code": "20245", "expected_name": "VALVULA PROTECTORA 6 VIAS CON ENCHUFE ELEC ( MAY)", "location": "A39.2"},
 {"product_id": "10", "expected_code": "21950", "expected_name": "TERMOSTATO 83 GRADOS ACTROS (FEBI)", "location": "A38.3"},
 {"product_id": "11", "expected_code": "24101", "expected_name": "FILTRO DE ACEITE ACTROS MP 1-2-3 (ALCO)", "location": "A35.1"},
 {"product_id": "12", "expected_code": "24100", "expected_name": "FILTRO PETROLEO ACTROS MP1-2-3 OM541/AXOR OM457 OM460", "location": "A34.1"},
 {"product_id": "13", "expected_code": "24129", "expected_name": "FILTRO RACOR ACTROS LARGO R90MER( ALCO)", "location": "A30.1"},
 {"product_id": "50", "expected_code": "DR5171", "expected_name": "FILTRO DE AIRE ACTROS ( DELSA)", "location": "A25.1"},
 {"product_id": "14", "expected_code": "23678", "expected_name": "FILTRO SECADOR AIRE ADBLUE MERCEDES/VOLVO", "location": "A31.3"},
 {"product_id": "15", "expected_code": "FIL00041", "expected_name": "FILTRO DE ACEITE 315-415-515 (TOURER OM651) MEYLE", "location": "A14.2"},
 {"product_id": "16", "expected_code": "FIL00042", "expected_name": "FILTRO-COMBUSTIBLE 315-415-515 VITO-VIANO-TOUNER CON MOTOR OM651(BOSCH)", "location": "A14.1"},
 {"product_id": "17", "expected_code": "FIL00039", "expected_name": "FILTRO DE AIRE 315-415-515 (MEYLE)", "location": "A10.1"},
 {"product_id": "18", "expected_code": "FIL00027", "expected_name": "FILTRO POLEN 315-415-515 (MEYLE)", "location": "A9.2"},
 {"product_id": "19", "expected_code": "MOT00140", "expected_name": "VALVULA CONVERTIDORA DE PRESION TURBO 315-415-515 (FAE)", "location": "A5.3"},
 {"product_id": "20", "expected_code": "MOT00402", "expected_name": "BOMBA DE AGUA 315-415-515 POLEA LISA ALEMANA (MEYLE)", "location": "A18.1"},
 {"product_id": "21", "expected_code": "MOT00351", "expected_name": "EMPAQUETADURA MOTOR COMPLETOCM651 315-415-515 VITO VIANO TOURET (CICCARELLI)", "location": "A11.3"},
 {"product_id": "22", "expected_code": "REF00012", "expected_name": "TERMOSTATO 315-415-515 (BROALAU)", "location": "A11.1"},
 {"product_id": "23", "expected_code": "REF00065", "expected_name": "TERMOSTATO 315-415-515 VITO W639 TOURER (MEYLE)", "location": "A18.2"},
 {"product_id": "24", "expected_code": "REF00067", "expected_name": "ASPA VENTILADOR COMPLETA (BORGWARNER)", "location": "A15.1"},
 {"product_id": "25", "expected_code": "MOT00278", "expected_name": "TENSOR CORREA 315-415-515 MARCA (OE GERMANY)", "location": "A15.2"},
 {"product_id": "26", "expected_code": "REF00061", "expected_name": "POLEA LISA GRANDE 315-415-515 VITO VIANO TOURET MARCA INA (OE GERMANY)", "location": "A6.2"},
 {"product_id": "27", "expected_code": "MOT00246", "expected_name": "POLEA ACANALADA 308 315-415-515 VITO VIANO", "location": "A6.3"},
 {"product_id": "28", "expected_code": "RIF00016", "expected_name": "CORREA 6PK 2215 315-415-515 (CONTINENTAL)", "location": "A15.3"},
 {"product_id": "29", "expected_code": "MOT00160", "expected_name": "ENFRIADOR DE ACEITE 315-415-515 COMPLETO (OEM)", "location": "A19.2"},
 {"product_id": "30", "expected_code": "MOT00268", "expected_name": "BOMBA DE ACEITE OM651( OE GERMANY)", "location": "A11.2"},
 {"product_id": "31", "expected_code": "MOT00031", "expected_name": "RADIADOR MOTOR 315-415-515 NET MOTOR (OEM)", "location": "A22.1"},
 {"product_id": "32", "expected_code": "REF00040", "expected_name": "MANGUERA SUPERIOR RADIADOR( ENTRADA METALICO) 315-415-515", "location": "A6.1"},
 {"product_id": "33", "expected_code": "REF00073", "expected_name": "DEPOSITO DE EXPANSION 315-415-515 (TRUCKTEC)", "location": "A9.1"},
 {"product_id": "34", "expected_code": "FRE00081", "expected_name": "DISCO FRENO DELANTERO 315-415-515-316-416-516", "location": "A19.1"},
 {"product_id": "35", "expected_code": "EMB00010", "expected_name": "BOMBA PEDAL EMBRAGUE 315-415-515 (MEYLE)", "location": "A5.4"},
 {"product_id": "36", "expected_code": "FIL00015", "expected_name": "FILTRO ACEITE 313-413 MAHLE", "location": "A3.2"},
 {"product_id": "37", "expected_code": "FIL00034", "expected_name": "FILTRO COMBUSTIBLE 313-413 WIX", "location": "A3.1"},
 {"product_id": "38", "expected_code": "FIL00050", "expected_name": "FILTRO DE AIRE 313 413 (MEYLE)", "location": "A1.1"},
 {"product_id": "39", "expected_code": "TUR00010", "expected_name": "VALVULA REGULADORA PRESION TURBO 313 (ETG)", "location": "A5.2"},
 {"product_id": "40", "expected_code": "MOT00124", "expected_name": "BOMBA DE AGUA 313 413 VITO VIANO OM646 (MEYLE)", "location": "A4.3"},
 {"product_id": "41", "expected_code": "MOT00270", "expected_name": "TERMOSTATO 313 413 (VALEO)", "location": "A4.1"},
 {"product_id": "42", "expected_code": "REF00032", "expected_name": "VISCOSO 313 413 (ALEMAN)", "location": "A3.3"},
 {"product_id": "43", "expected_code": "REF00003", "expected_name": "TENSOR DE CORREA 311-308-313-411-413 VITO VANO (OE GERMANY)", "location": "A5.1"},
 {"product_id": "44", "expected_code": "MOT00245", "expected_name": "MANGUERA RETORNO COMBUSTIBLE 313-314 (BBR)", "location": "A4.2"}
]
$warehouse_data$::jsonb;
begin
 if jsonb_array_length(mapping)<>46 or exists(
  select 1 from jsonb_to_recordset(mapping) as u(product_id text,expected_code text,expected_name text,location text)
  left join public.products p on p.id=u.product_id
  where p.id is null or trim(p.code)<>u.expected_code or regexp_replace(trim(p.name),'\s+',' ','g')<>u.expected_name
 ) then raise exception 'Un repuesto cambió de código o nombre. No se aplicó ninguna ubicación; revisar antes de continuar.';end if;
 update public.products p set location=u.location,
 source_data=jsonb_set(coalesce(p.source_data,'{}'::jsonb),'{ubicacion}',to_jsonb(u.location),true)
 from jsonb_to_recordset(mapping) as u(product_id text,expected_code text,expected_name text,location text)
 where p.id=u.product_id and (p.location is distinct from u.location or p.source_data->>'ubicacion' is distinct from u.location);
 raise notice '46 ubicaciones verificadas. Cantidades y precios conservados.';
end;
$warehouse_locations$;

commit;
