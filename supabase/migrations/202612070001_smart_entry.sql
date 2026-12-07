begin;

create table public.smart_entry_submissions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  farm_id uuid not null references public.farms(id),
  batch_id uuid not null references public.bird_batches(id),
  operational_date date not null,
  request_key uuid not null,
  measurements jsonb not null,
  created_at timestamptz not null default now(),
  unique (owner_id, request_key)
);

create table public.smart_farm_events (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.smart_entry_submissions(id),
  kind text not null,
  quantity numeric(15,3) not null check (quantity >= 0),
  unit text not null,
  unique (submission_id, kind),
  check ((kind, unit) in (
    ('MORTALITY_RECORDED', 'birds'), ('FEED_CONSUMED', 'kg'),
    ('WATER_CONSUMED', 'litres'), ('BODY_WEIGHT_RECORDED', 'kg'),
    ('EGG_PRODUCTION_RECORDED', 'eggs')
  ))
);

create index smart_entries_farm_day_idx on public.smart_entry_submissions (farm_id, operational_date);
alter table public.smart_entry_submissions enable row level security;
alter table public.smart_farm_events enable row level security;
revoke all on public.smart_entry_submissions, public.smart_farm_events from public, anon, authenticated;
grant select on public.smart_entry_submissions, public.smart_farm_events to authenticated;

create policy smart_entries_owner_read on public.smart_entry_submissions for select to authenticated
using (owner_id = (select auth.uid()) and exists (
  select 1 from public.farms f where f.id = farm_id and f.owner_id = (select auth.uid())
));
create policy smart_events_owner_read on public.smart_farm_events for select to authenticated
using (exists (select 1 from public.smart_entry_submissions s where s.id = submission_id));

create function public.commit_smart_entry(
  p_key uuid, p_farm uuid, p_batch uuid, p_date date, p_values jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $body$
declare
  actor uuid := auth.uid();
  farm_birds integer;
  flock_birds integer;
  entry_id uuid;
  original public.smart_entry_submissions%rowtype;
  item record;
  amount numeric;
  deaths integer := 0;
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if actor is null then raise exception 'Sign in to submit farm records.' using errcode = '42501'; end if;
  if p_key is null or p_farm is null or p_batch is null or p_date is null or p_date > today
    or jsonb_typeof(p_values) is distinct from 'object' or p_values = '{}'::jsonb then
    raise exception 'Choose a farm, batch and valid date, then enter a measurement.' using errcode = '22023';
  end if;

  select f.bird_count into farm_birds from public.farms f where f.id = p_farm and f.owner_id = actor for update;
  if not found then raise exception 'Farm unavailable.' using errcode = '42501'; end if;
  select b.bird_count into flock_birds from public.bird_batches b
  where b.id = p_batch and b.farm_id = p_farm and b.owner_id = actor for update;
  if not found then raise exception 'Batch unavailable for this farm.' using errcode = '42501'; end if;

  insert into public.smart_entry_submissions (owner_id, farm_id, batch_id, operational_date, request_key, measurements)
  values (actor, p_farm, p_batch, p_date, p_key, p_values)
  on conflict (owner_id, request_key) do nothing returning id into entry_id;
  if not found then
    select * into original from public.smart_entry_submissions where owner_id = actor and request_key = p_key;
    if (original.farm_id, original.batch_id, original.operational_date, original.measurements)
       is distinct from (p_farm, p_batch, p_date, p_values) then
      raise exception 'This submission key is already in use with different values.' using errcode = '23505';
    end if;
    return original.id;
  end if;

  for item in select key, value from jsonb_each(p_values) loop
    if item.key not in ('mortality', 'feedKg', 'waterLitres', 'weightKg', 'eggs') or jsonb_typeof(item.value) <> 'number' then
      raise exception 'Unsupported measurement.' using errcode = '22023';
    end if;
    amount := item.value::numeric;
    if amount < 0 or amount > 1000000 or round(amount, 3) <> amount or
       (item.key in ('mortality', 'eggs') and trunc(amount) <> amount) or
       (item.key = 'weightKg' and (amount = 0 or p_date <> today)) or
       (item.key = 'mortality' and p_date <> today) then
      raise exception 'Invalid amount. Mortality and weight entries require today''s date.' using errcode = '22023';
    end if;
    insert into public.smart_farm_events (submission_id, kind, quantity, unit) values (
      entry_id,
      case item.key when 'mortality' then 'MORTALITY_RECORDED' when 'feedKg' then 'FEED_CONSUMED' when 'waterLitres' then 'WATER_CONSUMED' when 'weightKg' then 'BODY_WEIGHT_RECORDED' else 'EGG_PRODUCTION_RECORDED' end,
      amount,
      case item.key when 'mortality' then 'birds' when 'waterLitres' then 'litres' when 'eggs' then 'eggs' else 'kg' end
    );
  end loop;

  deaths := coalesce((p_values ->> 'mortality')::numeric, 0);
  if deaths > flock_birds or deaths > farm_birds then
    raise exception 'Mortality exceeds the current flock or farm population.' using errcode = '22023';
  end if;
  if deaths > 0 then
    update public.farms set bird_count = bird_count - deaths where id = p_farm;
    update public.bird_batches set bird_count = bird_count - deaths where id = p_batch;
  end if;
  if p_values ? 'weightKg' then
    update public.bird_batches set avg_weight_kg = (p_values ->> 'weightKg')::numeric where id = p_batch;
  end if;
  if p_values ? 'eggs' then
    insert into public.egg_production (owner_id, farm_id, production_date, egg_count, notes)
    values (actor, p_farm, p_date, (p_values ->> 'eggs')::numeric, 'Smart Entry ' || entry_id::text);
  end if;
  return entry_id;
end;
$body$;
revoke all on function public.commit_smart_entry(uuid, uuid, uuid, date, jsonb) from public, anon;
grant execute on function public.commit_smart_entry(uuid, uuid, uuid, date, jsonb) to authenticated;

create function public.smart_feed_totals(p_start date, p_end date)
returns table (farm_id uuid, operational_date date, kilograms numeric)
language sql
stable
security invoker
set search_path = ''
as $feed$
  select entry.farm_id, entry.operational_date, sum(event.quantity)
  from public.smart_entry_submissions entry
  join public.smart_farm_events event on event.submission_id = entry.id
  where event.kind = 'FEED_CONSUMED' and entry.operational_date between p_start and p_end
  group by entry.farm_id, entry.operational_date
$feed$;
revoke all on function public.smart_feed_totals(date, date) from public, anon;
grant execute on function public.smart_feed_totals(date, date) to authenticated;

create function public.smart_entry_activity()
returns table (id uuid, farm_id uuid, batch_id uuid, operational_date date, measurements jsonb, created_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $activity$
  select entry.id, entry.farm_id, entry.batch_id, entry.operational_date, entry.measurements, entry.created_at
  from public.smart_entry_submissions entry
  order by entry.created_at desc, entry.id desc
  limit 20
$activity$;
revoke all on function public.smart_entry_activity() from public, anon;
grant execute on function public.smart_entry_activity() to authenticated;

commit;
