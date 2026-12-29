-- Short scan links. A designer's request waits here under a code; the client's sizes come back the same way
-- and are cleared as soon as the designer's own record has them.
create table private.scans (
  code text primary key default private.new_code(),
  owner uuid not null references public.designers(user_id) on delete cascade,
  job text not null check (job ~ '^[a-z0-9]{6,40}$'),
  request jsonb not null check (octet_length(request::text) < 4000),
  result jsonb check (octet_length(result::text) < 6000),
  sends int not null default 0,
  created_at timestamptz not null default now(), done_at timestamptz,
  unique (owner, job)
);
alter table private.scans enable row level security;
create function public.make_scan(p_job text, p_request jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); c text;
begin
  if not exists (select 1 from public.designers where user_id = u) then raise exception 'not allowed' using errcode = '42501'; end if;
  if (select count(*) from private.scans where owner = u and job <> p_job) >= 3000 then raise exception 'scan limit reached'; end if;
  insert into private.scans (owner, job, request) values (u, p_job, p_request)
    on conflict (owner, job) do update set request = excluded.request, created_at = now(), sends = 0 returning code into c;
  return c;
end $$;
create function public.open_scan(p_code text) returns jsonb language sql stable security definer set search_path = '' as
$$ select request from private.scans where code = p_code and created_at > now() - interval '60 days' $$;
create function public.send_scan(p_code text, p_result jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_result) is distinct from 'object' then return false; end if;
  update private.scans set result = p_result, done_at = clock_timestamp(), sends = sends + 1
    where code = p_code and created_at > now() - interval '60 days' and sends < 20;
  return found;
end $$;
create function public.my_scans() returns table (code text, job text, result jsonb, done_at timestamptz) language sql stable security definer set search_path = '' as
$$ select code, job, result, done_at from private.scans where owner = (select auth.uid()) and result is not null order by done_at limit 100 $$;
create function public.got_scan(p_code text, p_done timestamptz) returns void language sql volatile security definer set search_path = '' as
$$ update private.scans set result = null where code = p_code and owner = (select auth.uid()) and done_at = p_done $$;
create function private.forget_scan() returns trigger language plpgsql security definer set search_path = '' as
$$ begin delete from private.scans where owner = old.owner and job = old.id; return old; end $$;
create trigger forget_scan after delete on public.jobs for each row execute function private.forget_scan();

-- Six-digit codes sent by email, for joining and for a new password. Only the account function uses these.
create table private.email_codes (
  email text not null, kind text not null check (kind in ('join', 'reset')),
  hash text not null, tries int not null default 0, sends int not null default 1,
  day date not null default current_date, expires_at timestamptz not null, primary key (email, kind)
);
alter table private.email_codes enable row level security;
create function public.start_code(p_email text, p_kind text) returns text language plpgsql security definer set search_path = '' as $$
declare c text; b bytea := extensions.gen_random_bytes(4); ok boolean;
begin
  delete from private.email_codes where day < current_date - 1;
  if (select coalesce(sum(sends), 0) from private.email_codes where day = current_date) >= 300 then return null; end if;
  c := lpad((((get_byte(b,0)::bigint << 24) + (get_byte(b,1) << 16) + (get_byte(b,2) << 8) + get_byte(b,3)) % 1000000)::text, 6, '0');
  insert into private.email_codes as e (email, kind, hash, expires_at) values (p_email, p_kind, encode(extensions.digest(p_email || c, 'sha256'), 'hex'), now() + interval '15 minutes')
    on conflict (email, kind) do update set hash = excluded.hash, tries = 0, expires_at = excluded.expires_at, day = current_date, sends = case when e.day = current_date then e.sends + 1 else 1 end
    where e.day < current_date or e.sends < 10 returning true into ok;
  return case when ok then c end;
end $$;
create function public.claim_code(p_email text, p_kind text, p_code text) returns boolean language plpgsql security definer set search_path = '' as $$
declare r private.email_codes;
begin
  update private.email_codes set tries = tries + 1 where email = p_email and kind = p_kind returning * into r;
  if r.email is null or r.tries > 5 or r.expires_at < now() or r.hash <> encode(extensions.digest(p_email || p_code, 'sha256'), 'hex') then return false; end if;
  update private.email_codes set expires_at = now() - interval '1 second' where email = p_email and kind = p_kind; return true;
end $$;
create function public.find_user(p_email text) returns uuid language plpgsql stable security definer set search_path = '' as
$$ begin return (select id from auth.users where email = p_email); end $$;
create function public.end_sessions(p_user uuid) returns void language sql volatile security definer set search_path = '' as $$ delete from auth.sessions where user_id = p_user $$;
create function public.joined_today() returns bigint language sql stable security definer set search_path = '' as $$ select count(*) from public.designers where created_at > now() - interval '1 day' $$;

revoke all on function public.make_scan(text, jsonb), public.open_scan(text), public.send_scan(text, jsonb), public.my_scans(), public.got_scan(text, timestamptz), public.start_code(text, text), public.claim_code(text, text, text), public.find_user(text), public.end_sessions(uuid), public.joined_today() from public, anon, authenticated;
grant execute on function public.make_scan(text, jsonb), public.my_scans(), public.got_scan(text, timestamptz) to authenticated;
grant execute on function public.open_scan(text), public.send_scan(text, jsonb) to anon, authenticated;
grant execute on function public.start_code(text, text), public.claim_code(text, text, text), public.find_user(text), public.end_sessions(uuid), public.joined_today() to service_role;
