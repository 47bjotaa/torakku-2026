-- Ejecutar una vez en SQL Editor del proyecto Torakku. Es repetible.
-- Activa movimientos de stock y asigna las 46 ubicaciones de Sandra.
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
-- Ubicaciones transcritas de las dos fotografías enviadas por Sandra.
-- Solo cambia ubicación. Conserva precios, cantidades y códigos actuales.
-- DELSA: foto 8896, catálogo DR5171 (mismo nombre). OM651: último dígito
-- marcado en la foto; se conserva MOT00351, identificado por descripción.
create temporary table torakku_sandra_locations (
 product_id text primary key,expected_code text not null,expected_name text not null,location text not null
) on commit drop;
insert into torakku_sandra_locations values
 ('0','17959','BOMBA AGUA ACTROS C/ RETAR FEBI','A31.1'),
 ('1','9978','TENSOR CORREA ACTROS POLEA METALICA (INPART)','A31.2'),
 ('2','25200','REPARACION RETARDADOR ACTROS VR 115HV MEMBRANA ( IMPART)','A38.1'),
 ('3','25220','REPARACION RETARDADOR ACTROS VOIT 115 SELLOS (DPH )','A38.2'),
 ('4','7937','JUEGO DE EMPAQUETADURA MP2 ACTROS OM 501 LA COMPLETO ( DPH)','A26.1'),
 ('5','24934','SOPORTE MOTOR DELANTERO Y TRASERO ACTROS DE FIERRO','A30.2'),
 ('6','2861','CILINDRO EMBRAGUE ACTROS HOYO GRANDE (SAMPA)','A39.1'),
 ('7','21863','SERVO EMBRAGUE ACTROS PENTOSIN (FEBI)','A27.2'),
 ('8','20267','SERVO EMBRAGUE ACTROS PENTOSIN (MAY)','A27.1'),
 ('9','20245','VALVULA PROTECTORA 6 VIAS CON ENCHUFE ELEC ( MAY)','A39.2'),
 ('10','21950','TERMOSTATO 83 GRADOS ACTROS (FEBI)','A38.3'),
 ('11','24101','FILTRO DE ACEITE ACTROS MP 1-2-3 (ALCO)','A35.1'),
 ('12','24100','FILTRO PETROLEO ACTROS MP1-2-3 OM541/AXOR OM457 OM460','A34.1'),
 ('13','24129','FILTRO RACOR ACTROS LARGO R90MER( ALCO)','A30.1'),
 ('50','DR5171','FILTRO DE AIRE ACTROS ( DELSA)','A25.1'),
 ('14','23678','FILTRO SECADOR AIRE ADBLUE MERCEDES/VOLVO','A31.3'),
 ('15','FIL00041','FILTRO DE ACEITE 315-415-515 (TOURER OM651) MEYLE','A14.2'),
 ('16','FIL00042','FILTRO-COMBUSTIBLE 315-415-515 VITO-VIANO-TOUNER CON MOTOR OM651(BOSCH)','A14.1'),
 ('17','FIL00039','FILTRO DE AIRE 315-415-515 (MEYLE)','A10.1'),
 ('18','FIL00027','FILTRO POLEN 315-415-515 (MEYLE)','A9.2'),
 ('19','MOT00140','VALVULA CONVERTIDORA DE PRESION TURBO 315-415-515 (FAE)','A5.3'),
 ('20','MOT00402','BOMBA DE AGUA 315-415-515 POLEA LISA ALEMANA (MEYLE)','A18.1'),
 ('21','MOT00351','EMPAQUETADURA MOTOR COMPLETOCM651 315-415-515 VITO VIANO TOURET (CICCARELLI)','A11.3'),
 ('22','REF00012','TERMOSTATO 315-415-515 (BROALAU)','A11.1'),
 ('23','REF00065','TERMOSTATO 315-415-515 VITO W639 TOURER (MEYLE)','A18.2'),
 ('24','REF00067','ASPA VENTILADOR COMPLETA (BORGWARNER)','A15.1'),
 ('25','MOT00278','TENSOR CORREA 315-415-515 MARCA (OE GERMANY)','A15.2'),
 ('26','REF00061','POLEA LISA GRANDE 315-415-515 VITO VIANO TOURET MARCA INA (OE GERMANY)','A6.2'),
 ('27','MOT00246','POLEA ACANALADA 308 315-415-515 VITO VIANO','A6.3'),
 ('28','RIF00016','CORREA 6PK 2215 315-415-515 (CONTINENTAL)','A15.3'),
 ('29','MOT00160','ENFRIADOR DE ACEITE 315-415-515 COMPLETO (OEM)','A19.2'),
 ('30','MOT00268','BOMBA DE ACEITE OM651( OE GERMANY)','A11.2'),
 ('31','MOT00031','RADIADOR MOTOR 315-415-515 NET MOTOR (OEM)','A22.1'),
 ('32','REF00040','MANGUERA SUPERIOR RADIADOR( ENTRADA METALICO) 315-415-515','A6.1'),
 ('33','REF00073','DEPOSITO DE EXPANSION 315-415-515 (TRUCKTEC)','A9.1'),
 ('34','FRE00081','DISCO FRENO DELANTERO 315-415-515-316-416-516','A19.1'),
 ('35','EMB00010','BOMBA PEDAL EMBRAGUE 315-415-515 (MEYLE)','A5.4'),
 ('36','FIL00015','FILTRO ACEITE 313-413 MAHLE','A3.2'),
 ('37','FIL00034','FILTRO COMBUSTIBLE 313-413 WIX','A3.1'),
 ('38','FIL00050','FILTRO DE AIRE 313 413 (MEYLE)','A1.1'),
 ('39','TUR00010','VALVULA REGULADORA PRESION TURBO 313 (ETG)','A5.2'),
 ('40','MOT00124','BOMBA DE AGUA 313 413 VITO VIANO OM646 (MEYLE)','A4.3'),
 ('41','MOT00270','TERMOSTATO 313 413 (VALEO)','A4.1'),
 ('42','REF00032','VISCOSO 313 413 (ALEMAN)','A3.3'),
 ('43','REF00003','TENSOR DE CORREA 311-308-313-411-413 VITO VANO (OE GERMANY)','A5.1'),
 ('44','MOT00245','MANGUERA RETORNO COMBUSTIBLE 313-314 (BBR)','A4.2');
-- Detener toda la actualización si un repuesto cambió de identidad.
do $$begin
 if (select count(*) from torakku_sandra_locations)<>46 or exists(
  select 1 from torakku_sandra_locations u left join public.products p on p.id=u.product_id
  where p.id is null or trim(p.code)<>u.expected_code or regexp_replace(trim(p.name),'\s+',' ','g')<>u.expected_name
 ) then raise exception 'Un repuesto cambió de código o nombre. No se aplicó ninguna ubicación; revisar antes de continuar.';end if;
end;$$;
update public.products p set location=u.location,
 source_data=jsonb_set(coalesce(p.source_data,'{}'::jsonb),'{ubicacion}',to_jsonb(u.location),true)
from torakku_sandra_locations u where p.id=u.product_id
 and (p.location is distinct from u.location or p.source_data->>'ubicacion' is distinct from u.location);
select p.code as codigo,p.name as repuesto,p.location as ubicacion
from public.products p join torakku_sandra_locations u on u.product_id=p.id order by p.location,p.code;
commit;
