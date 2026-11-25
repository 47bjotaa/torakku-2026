-- Ejecutar DESPUÉS de crear el usuario en Authentication > Users > Add user.
-- Este archivo no crea ni cambia contraseñas.
do $$
declare admin_id uuid;
begin
 select id into admin_id from auth.users where lower(email)='torakku.servicios@gmail.com';
 if admin_id is null then raise exception 'Primero crea torakku.servicios@gmail.com en Authentication > Users.';end if;
 insert into public.staff_members(user_id,display_name)values(admin_id,'Torakku · Administración') on conflict(user_id) do update set display_name=excluded.display_name;
end;$$;
select display_name as cuenta_autorizada from public.staff_members where user_id=(select id from auth.users where lower(email)='torakku.servicios@gmail.com');
