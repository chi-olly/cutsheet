-- "Help improve Cutsheet": scan sizes next to tape sizes, kept only when the designer has switched it on
-- and the client ticked the box on their own phone. No name, picture, style, note or contact is copied.
alter table public.designers add column share_sizes boolean not null default false;
grant update (share_sizes) on public.designers to authenticated;
alter table private.scans add column agreed_time bigint; -- the time stamp of the scan the client agreed to share

create table private.lessons (
  owner uuid not null, job text not null, cut text not null, height numeric, scanned_on date, warn text[] not null default '{}',
  sizes jsonb not null, updated_at timestamptz not null default now(), primary key (owner, job),
  foreign key (owner, job) references private.scans (owner, job) on delete cascade
);
alter table private.lessons enable row level security;

-- Makes, refreshes or removes one lesson so that it always matches the designer's record and both permissions.
create function private.learn(p_owner uuid, p_job text, p_data jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare s jsonb := p_data->'scan'; pairs jsonb;
begin
  if s->'agreed' = 'false'::jsonb then update private.scans set agreed_time = null where owner = p_owner and job = p_job; end if;
  if exists (select 1 from public.designers where user_id = p_owner and share_sizes)
    and exists (select 1 from private.scans where owner = p_owner and job = p_job and agreed_time is not null and to_jsonb(agreed_time) = s->'time')
    and jsonb_typeof(p_data->'tape') = 'object' and jsonb_typeof(s->'values') = 'object' then
    select jsonb_object_agg(t.key, jsonb_build_object('scan', s->'values'->t.key, 'tape', round(t.value::text::numeric, 1), 'spread', case when jsonb_typeof(s->'spread'->t.key) = 'number' then s->'spread'->t.key end)) into pairs
      from jsonb_each(p_data->'tape') t
      where t.key ~ '^[a-z]{2,20}$' and case when jsonb_typeof(t.value) = 'number' and jsonb_typeof(s->'values'->t.key) = 'number' then t.value::text::numeric between 5 and 300 and (s->'values'->>t.key)::numeric between 5 and 300 else false end;
  end if;
  if pairs is null then delete from private.lessons where owner = p_owner and job = p_job; return; end if;
  insert into private.lessons (owner, job, cut, height, scanned_on, warn, sizes) values (p_owner, p_job, case when p_data->>'cut' = 'm' then 'm' else 'w' end,
      case when jsonb_typeof(s->'height') = 'number' then round((s->>'height')::numeric) end, to_timestamp((s->>'time')::numeric / 1000)::date,
      array(select w from jsonb_array_elements_text(case when jsonb_typeof(s->'warn') = 'array' then s->'warn' else '[]'::jsonb end) w where w ~ '^[a-z]{1,12}$' limit 20), pairs)
    on conflict (owner, job) do update set cut = excluded.cut, height = excluded.height, scanned_on = excluded.scanned_on, warn = excluded.warn, sizes = excluded.sizes, updated_at = now();
end $$;
-- Learning must never stop a designer's record from being saved.
create function private.learn_from_job() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  begin perform private.learn(new.owner, new.id, new.data); exception when others then raise warning 'lesson skipped: %', sqlerrm; end;
  return new;
end $$;
create trigger learn_from_job after insert or update of data on public.jobs for each row execute function private.learn_from_job();
create function private.sharing_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.share_sizes then perform private.learn(owner, id, data) from public.jobs where owner = new.user_id;
  else delete from private.lessons where owner = new.user_id; end if;
  return new;
end $$;
create trigger sharing_changed after update of share_sizes on public.designers for each row when (old.share_sizes is distinct from new.share_sizes) execute function private.sharing_changed();

-- The client's page is told (k) whether to ask, and the answer is recorded with their sizes.
create or replace function public.open_scan(p_code text) returns jsonb language sql stable security definer set search_path = '' as
$$ select s.request || jsonb_build_object('k', d.share_sizes) from private.scans s join public.designers d on d.user_id = s.owner where s.code = p_code and s.created_at > now() - interval '60 days' $$;
create or replace function public.send_scan(p_code text, p_result jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
declare o uuid; j text;
begin
  if jsonb_typeof(p_result) is distinct from 'object' then return false; end if;
  update private.scans s set result = p_result, done_at = clock_timestamp(), sends = sends + 1,
      agreed_time = case when p_result->'k' = '1'::jsonb and p_result->>'t' ~ '^\d{12,14}$' and (select share_sizes from public.designers where user_id = s.owner) then (p_result->>'t')::bigint end
    where code = p_code and created_at > now() - interval '60 days' and sends < 20 returning owner, job into o, j;
  if o is null then return false; end if;
  delete from private.lessons where owner = o and job = j; -- the new scan replaces the old one
  return true;
end $$;

-- For the person who runs Cutsheet: how far scans are from the tape, over everyone who agreed.
create function public.what_scans_learn() returns table (size text, people bigint, tailors bigint, gap numeric, off_by numeric) language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query select e.key, count(*), count(distinct l.owner), round(avg((e.value->>'tape')::numeric - (e.value->>'scan')::numeric), 1), round(avg(abs((e.value->>'tape')::numeric - (e.value->>'scan')::numeric)), 1)
    from private.lessons l, jsonb_each(l.sizes) e group by e.key order by count(*) desc, e.key;
end $$;
revoke all on function private.learn(uuid, text, jsonb), private.learn_from_job(), private.sharing_changed(), public.what_scans_learn() from public, anon, authenticated;
grant execute on function public.what_scans_learn() to authenticated;
