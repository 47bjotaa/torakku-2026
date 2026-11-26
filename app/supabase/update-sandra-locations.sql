-- Ubicaciones transcritas de las dos fotografías enviadas por Sandra.
-- Solo cambia ubicación. Conserva precios, cantidades y códigos actuales.
-- DELSA: foto 8896, catálogo DR5171 (mismo nombre). OM651: último dígito
-- marcado en la foto; se conserva MOT00351, identificado por descripción.
begin;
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
