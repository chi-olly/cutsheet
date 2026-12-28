-- One-tap try-on opens to everyone only after the owner has made a picture with the key, and closes if Google refuses the key or its billing.
alter table private.config add column google_works boolean not null default false;
create function public.try_switch(p_user uuid default null, p_set boolean default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_set is not null then update private.config set google_works = p_set where google_works <> p_set; end if;
  return jsonb_build_object('on', (select google_works from private.config), 'admin', exists (select 1 from private.admins where user_id = p_user));
end $$;
revoke all on function public.try_switch(uuid, boolean) from public, anon, authenticated;
grant execute on function public.try_switch(uuid, boolean) to service_role;
