-- Torakku: ingreso únicamente con correo y contraseña.
-- No modifica el MFA de la cuenta del panel Supabase, que es independiente.
begin;
create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.staff_members where user_id=(select auth.uid()));
$$;
revoke all on function private.is_staff() from public,anon;
grant execute on function private.is_staff() to authenticated;

-- Quita factores previamente configurados únicamente a los usuarios de Torakku.
delete from auth.mfa_factors where user_id in (select user_id from public.staff_members);

create or replace function public.torakku_security_version() returns integer
language plpgsql stable security definer set search_path='' as $$begin
 if not private.is_staff() then raise exception 'Acceso no autorizado';end if;return 5;
end;$$;
revoke all on function public.torakku_security_version() from public,anon;
grant execute on function public.torakku_security_version() to authenticated;
commit;
