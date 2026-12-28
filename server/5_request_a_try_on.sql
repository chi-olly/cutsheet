-- Where designers send try-on requests while pictures are made by hand. Signed-in designers only.
create function public.helper_phone() returns text language sql stable security definer set search_path = '' as $$
  select d.phone from private.admins a join public.designers d on d.user_id = a.user_id
  where d.phone <> '' and exists (select 1 from public.designers me where me.user_id = (select auth.uid()))
  order by d.created_at limit 1 $$;
revoke all on function public.helper_phone() from public, anon, authenticated;
grant execute on function public.helper_phone() to authenticated;
