-- Ends a deleted client's link even if their record never reached the server.
create function public.end_scan(p_job text) returns void language sql volatile security definer set search_path = '' as
$$ delete from private.scans where owner = (select auth.uid()) and job = p_job $$;
revoke all on function public.end_scan(text) from public, anon, authenticated;
grant execute on function public.end_scan(text) to authenticated;
