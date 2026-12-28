-- Failed tries are given back, so attempts are limited too.
create or replace function public.start_try(p_user uuid, p_client boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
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
  if (select count(*) from private.tries where user_id = p_user and by_client = p_client and state = 'refunded' and created_at > now() - interval '1 day') >= 10 then return '{"no":"slow"}'; end if;
  if (select count(*) from private.tries where state <> 'refunded' and created_at > now() - interval '1 day') >= c.site_per_day then return '{"no":"site"}'; end if;
  update private.wallets set tries = tries - 1 where user_id = p_user and tries > 0 returning tries into n;
  if n is null then return '{"no":"empty"}'; end if;
  insert into private.tries (user_id, by_client) values (p_user, p_client) returning id into t;
  return jsonb_build_object('id', t, 'left', n);
end $$;
