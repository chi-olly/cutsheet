-- Saving an existing row again must not count against the limit.
create or replace function private.guard_style() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and not exists (select 1 from public.styles where owner = new.owner and id = new.id)
     and (select count(*) from public.styles where owner = new.owner) >= 300 then raise exception 'style limit reached'; end if;
  if new.shared and (tg_op = 'INSERT' or not old.shared) then new.shared_at := now(); elsif not new.shared then new.shared_at := null; end if;
  return new;
end $$;
create or replace function private.guard_job() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.jobs where owner = new.owner and id = new.id)
     and (select count(*) from public.jobs where owner = new.owner) >= 3000 then raise exception 'client limit reached'; end if;
  return new;
end $$;
-- Only people who joined with an invite can store pictures.
drop policy "designers add their own pictures" on storage.objects;
create policy "designers add their own pictures" on storage.objects for insert to authenticated with check (
  bucket_id = 'pictures' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.designers d where d.user_id = (select auth.uid()))
  and private.file_count((select auth.uid())) < 3600);

create table private.resets (
  code text primary key, user_id uuid not null unique references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '24 hours'
);
alter table private.resets enable row level security;
create function public.make_reset(p_email text) returns text language plpgsql security definer set search_path = '' as $$
declare c text := private.new_code(); u uuid;
begin
  if not private.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select id into u from auth.users where email = lower(btrim(p_email));
  if u is null then return null; end if;
  insert into private.resets (code, user_id) values (c, u)
    on conflict (user_id) do update set code = excluded.code, expires_at = now() + interval '24 hours';
  return c;
end $$;
create function public.claim_reset(p_code text, p_email text) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  delete from private.resets r using auth.users a where r.code = p_code and r.expires_at > now() and a.id = r.user_id and a.email = lower(btrim(p_email)) returning r.user_id into u;
  if u is not null then delete from auth.sessions where user_id = u; end if;
  return u;
end $$;
revoke all on function public.make_reset(text), public.claim_reset(text, text) from public, anon, authenticated;
grant execute on function public.make_reset(text) to authenticated;
grant execute on function public.claim_reset(text, text) to service_role;
