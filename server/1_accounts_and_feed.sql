create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

create table public.designers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9-]{2,50}$'),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  phone text not null default '' check (phone ~ '^([0-9]{9,15})?$'),
  about text not null default '' check (char_length(about) <= 200),
  created_at timestamptz not null default now()
);
create table private.admins (user_id uuid primary key references auth.users(id) on delete cascade);
create table private.invites (
  code text primary key, uses_left int not null default 1 check (uses_left >= 0),
  makes_admin boolean not null default false, created_at timestamptz not null default now()
);
create table public.styles (
  owner uuid not null references public.designers(user_id) on delete cascade,
  id text not null check (id ~ '^[a-z0-9]{6,40}$'),
  style text not null check (char_length(btrim(style)) between 1 and 120),
  data jsonb not null default '{}' check (octet_length(data::text) < 4000),
  has_photo boolean not null default false,
  shared boolean not null default false,
  hidden boolean not null default false,
  shared_at timestamptz,
  updated bigint not null,
  primary key (owner, id),
  check (not shared or has_photo)
);
create index styles_feed on public.styles (shared_at desc) where shared and not hidden;
create table public.jobs (
  owner uuid not null references public.designers(user_id) on delete cascade,
  id text not null check (id ~ '^[a-z0-9]{6,40}$'),
  data jsonb not null check (octet_length(data::text) < 30000),
  has_photo boolean not null default false,
  updated bigint not null,
  primary key (owner, id)
);
create table private.reports (
  id bigint generated always as identity primary key,
  owner uuid not null, style_id text not null,
  reason text not null check (char_length(reason) between 3 and 300),
  created_at timestamptz not null default now(),
  foreign key (owner, style_id) references public.styles(owner, id) on delete cascade
);
create index reports_style on private.reports (owner, style_id);

create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from private.admins where user_id = (select auth.uid())) $$;
create function private.has_shared(u uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.styles where owner = u and shared and not hidden) $$;
create function private.shared_file(path text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.styles s where s.shared and not s.hidden
   and path in (s.owner::text || '/s-' || s.id || '.jpg', s.owner::text || '/s-' || s.id || '-t.jpg')
   and s.owner::text = split_part(path, '/', 1)) $$;
create function private.file_count(u uuid) returns bigint language sql stable security definer set search_path = '' as
$$ select count(*) from storage.objects where bucket_id = 'pictures' and name like u::text || '/%' $$;
revoke all on all functions in schema private from public;
grant execute on function private.is_admin(), private.has_shared(uuid), private.shared_file(text) to anon, authenticated;
grant execute on function private.file_count(uuid) to authenticated;

create function private.guard_style() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.styles where owner = new.owner) >= 300 then raise exception 'style limit reached'; end if;
  if new.shared and (tg_op = 'INSERT' or not old.shared) then new.shared_at := now(); elsif not new.shared then new.shared_at := null; end if;
  return new;
end $$;
create trigger guard_style before insert or update on public.styles for each row execute function private.guard_style();
create function private.guard_job() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.jobs where owner = new.owner) >= 3000 then raise exception 'client limit reached'; end if;
  return new;
end $$;
create trigger guard_job before insert on public.jobs for each row execute function private.guard_job();

alter table public.designers enable row level security;
alter table public.styles enable row level security;
alter table public.jobs enable row level security;
alter table private.admins enable row level security;
alter table private.invites enable row level security;
alter table private.reports enable row level security;

revoke all on public.designers, public.styles, public.jobs from anon, authenticated;
grant select on public.designers, public.styles to anon, authenticated;
grant update (name, phone, about) on public.designers to authenticated;
grant insert (owner, id, style, data, has_photo, shared, updated), update (owner, id, style, data, has_photo, shared, updated), delete on public.styles to authenticated;
grant select, insert, update, delete on public.jobs to authenticated;
grant all on public.designers, public.styles, public.jobs to service_role;

create policy "own or sharing designers are readable" on public.designers for select to anon, authenticated using (user_id = (select auth.uid()) or private.has_shared(user_id));
create policy "designers edit their own profile" on public.designers for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own or shared styles are readable" on public.styles for select to anon, authenticated using ((shared and not hidden) or owner = (select auth.uid()));
create policy "designers add their own styles" on public.styles for insert to authenticated with check (owner = (select auth.uid()));
create policy "designers edit their own styles" on public.styles for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "designers delete their own styles" on public.styles for delete to authenticated using (owner = (select auth.uid()));
create policy "clients belong to one designer" on public.jobs for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('pictures', 'pictures', false, 700000, array['image/jpeg']);
create policy "own or shared pictures are readable" on storage.objects for select to anon, authenticated using (bucket_id = 'pictures' and ((storage.foldername(name))[1] = (select auth.uid())::text or private.shared_file(name) or private.is_admin()));
create policy "designers add their own pictures" on storage.objects for insert to authenticated with check (bucket_id = 'pictures' and (storage.foldername(name))[1] = (select auth.uid())::text and private.file_count((select auth.uid())) < 3600);
create policy "designers replace their own pictures" on storage.objects for update to authenticated using (bucket_id = 'pictures' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'pictures' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "designers delete their own pictures" on storage.objects for delete to authenticated using (bucket_id = 'pictures' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- what the page may call
create function public.am_admin() returns boolean language sql stable security invoker set search_path = '' as $$ select private.is_admin() $$;
create function public.report_style(p_owner uuid, p_id text, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.styles where owner = p_owner and id = p_id and shared and not hidden) then return; end if;
  if (select count(*) from private.reports where owner = p_owner and style_id = p_id) >= 20 or (select count(*) from private.reports) >= 5000 then return; end if;
  insert into private.reports (owner, style_id, reason) values (p_owner, p_id, left(btrim(p_reason), 300));
end $$;
create function public.list_reports() returns table (owner uuid, id text, style text, designer text, hidden boolean, reasons text[]) language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query select s.owner, s.id, s.style, d.name, s.hidden, coalesce(array_agg(r.reason order by r.created_at) filter (where r.id is not null), '{}')
    from public.styles s join public.designers d on d.user_id = s.owner left join private.reports r on r.owner = s.owner and r.style_id = s.id
    where s.hidden or r.id is not null group by s.owner, s.id, s.style, d.name, s.hidden order by max(r.created_at) desc nulls last limit 200;
end $$;
create function public.review_style(p_owner uuid, p_id text, p_hide boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.styles set hidden = p_hide where owner = p_owner and id = p_id;
  if not p_hide then delete from private.reports where owner = p_owner and style_id = p_id; end if;
end $$;
create function private.new_code() returns text language sql volatile set search_path = '' as
$$ select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(b, i) % 32 + 1, 1), '' order by i) from (select extensions.gen_random_bytes(10) as b) x, generate_series(0, 9) i $$;
revoke all on function private.new_code() from public;
create function public.make_invite(p_uses int default 1) returns text language plpgsql security definer set search_path = '' as $$
declare c text := private.new_code();
begin
  if not private.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into private.invites (code, uses_left) values (c, greatest(1, least(p_uses, 50))); return c;
end $$;
-- used only by the account function on the server
create function public.claim_invite(p_code text) returns boolean language sql volatile security definer set search_path = '' as
$$ update private.invites set uses_left = uses_left - 1 where code = p_code and uses_left > 0 returning makes_admin $$;
create function public.release_invite(p_code text) returns void language sql volatile security definer set search_path = '' as
$$ update private.invites set uses_left = uses_left + 1 where code = p_code $$;
create function public.make_admin(p_user uuid) returns void language sql volatile security definer set search_path = '' as
$$ insert into private.admins values (p_user) on conflict do nothing $$;
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.report_style(uuid, text, text) to anon, authenticated;
grant execute on function public.am_admin(), public.list_reports(), public.review_style(uuid, text, boolean), public.make_invite(int) to authenticated;
grant execute on function public.claim_invite(text), public.release_invite(text), public.make_admin(uuid) to service_role;
