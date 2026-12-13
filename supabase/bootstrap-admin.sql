-- Run once as database owner in your NEW project's SQL Editor.
-- First register and confirm the intended administrator through the application.
-- Replace ONLY the UUID below with that verified user's ID from Auth > Users.
begin;
lock table public.utilizatori in exclusive mode;
do $$
declare target uuid := '00000000-0000-0000-0000-000000000000';
begin
  if exists(select 1 from public.utilizatori where rol='admin') then
    raise exception 'Administrator already exists; use normal administrator management';
  end if;
  if not exists(select 1 from auth.users where id=target and email_confirmed_at is not null
    and deleted_at is null and (banned_until is null or banned_until<=now())) then
    raise exception 'Replace placeholder with an existing, confirmed Auth user UUID';
  end if;
  update public.utilizatori set rol='admin',status='approved',is_active=true
    where auth_user_id=target;
  if not found then raise exception 'Profile missing; complete registration first'; end if;
end $$;
commit;
