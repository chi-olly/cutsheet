-- Try-ons are paid for by Cutsheet, so every one is counted before Google is called.
create table private.config (one boolean primary key default true check (one), free_tries int not null default 2, site_per_day int not null default 60, clients_per_day int not null default 5);
insert into private.config default values;
create table private.wallets (user_id uuid primary key references public.designers(user_id) on delete cascade, tries int not null check (tries >= 0));
create table private.tries (
  id uuid primary key default gen_random_uuid(), user_id uuid references public.designers(user_id) on delete set null,
  by_client boolean not null, state text not null default 'started' check (state in ('started', 'done', 'refunded')), created_at timestamptz not null default now()
);
create index tries_day on private.tries (created_at);
create index tries_user on private.tries (user_id, created_at);
create table private.topups (id bigint generated always as identity primary key, user_id uuid references public.designers(user_id) on delete set null, tries int not null, created_at timestamptz not null default now());
create index topups_user on private.topups (user_id);
alter table private.config enable row level security;
alter table private.wallets enable row level security;
alter table private.tries enable row level security;
alter table private.topups enable row level security;

alter table public.designers add column client_tries boolean not null default false;
grant update (client_tries) on public.designers to authenticated;

create function private.open_wallet() returns trigger language plpgsql security definer set search_path = '' as $$
begin insert into private.wallets select new.user_id, free_tries from private.config; return new; end $$;
create trigger open_wallet after insert on public.designers for each row execute function private.open_wallet();
insert into private.wallets select d.user_id, c.free_tries from public.designers d, private.config c on conflict do nothing;

create function public.my_tries() returns int language sql stable security definer set search_path = '' as
$$ select tries from private.wallets where user_id = (select auth.uid()) $$;
create function public.add_tries(p_email text, p_tries int) returns int language plpgsql security definer set search_path = '' as $$
declare u uuid; n int;
begin
  if not private.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_tries is null or p_tries < 1 or p_tries > 500 then raise exception 'Enter a number from 1 to 500.'; end if;
  select id into u from auth.users where email = lower(btrim(p_email));
  update private.wallets set tries = tries + p_tries where user_id = u returning tries into n;
  if n is not null then insert into private.topups (user_id, tries) values (u, p_tries); end if;
  return n;
end $$;

-- Used only by the try-on function on the server.
create function public.start_try(p_user uuid, p_client boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c private.config; t uuid; n int;
begin
  perform pg_advisory_xact_lock(7201);
  select * into c from private.config;
  -- Gives back any try-on that never finished.
  with stale as (update private.tries set state = 'refunded' where user_id = p_user and state = 'started' and created_at < now() - interval '10 minutes' returning 1)
    update private.wallets set tries = tries + (select count(*) from stale) where user_id = p_user;
  if p_client then
    if not exists (select 1 from public.designers where user_id = p_user and client_tries) then return '{"no":"closed"}'; end if;
    if (select count(*) from private.tries where user_id = p_user and by_client and state <> 'refunded' and created_at > now() - interval '1 day') >= c.clients_per_day then return '{"no":"clients"}'; end if;
  end if;
  if (select count(*) from private.tries where state <> 'refunded' and created_at > now() - interval '1 day') >= c.site_per_day then return '{"no":"site"}'; end if;
  update private.wallets set tries = tries - 1 where user_id = p_user and tries > 0 returning tries into n;
  if n is null then return '{"no":"empty"}'; end if;
  insert into private.tries (user_id, by_client) values (p_user, p_client) returning id into t;
  return jsonb_build_object('id', t, 'left', n);
end $$;
create function public.end_try(p_id uuid, p_ok boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  update private.tries set state = case when p_ok then 'done' else 'refunded' end where id = p_id and state = 'started' returning user_id into u;
  if u is not null and not p_ok then update private.wallets set tries = tries + 1 where user_id = u; end if;
end $$;
revoke all on function public.my_tries(), public.add_tries(text, int), public.start_try(uuid, boolean), public.end_try(uuid, boolean), private.open_wallet() from public, anon, authenticated;
grant execute on function public.my_tries(), public.add_tries(text, int) to authenticated;
grant execute on function public.start_try(uuid, boolean), public.end_try(uuid, boolean) to service_role;
