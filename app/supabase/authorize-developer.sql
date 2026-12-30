-- Autoriza la cuenta personal de desarrollo sin cambiar la del cliente.
-- Primero debe existir en Authentication > Users.
begin;
do $$
declare developer_id uuid;
begin
 select id into developer_id from auth.users
 where lower(email)='sscarvajal18@gmail.com';
 if developer_id is null then
  raise exception 'Primero crea sscarvajal18@gmail.com en Authentication > Users.';
 end if;
 insert into public.staff_members(user_id,display_name)
 values(developer_id,'Benjamín · Desarrollo')
 on conflict(user_id) do update set display_name=excluded.display_name;
end;
$$;
commit;

select s.display_name as cuenta_autorizada,u.email
from public.staff_members s join auth.users u on u.id=s.user_id
where lower(u.email)='sscarvajal18@gmail.com';
