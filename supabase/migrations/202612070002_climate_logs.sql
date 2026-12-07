begin;

create table if not exists public.climate_logs (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms (id),
  created_at timestamptz not null default now(),
  temperature double precision not null check (temperature between -100 and 100),
  humidity double precision not null check (humidity between 0 and 100),
  wind_speed double precision check (wind_speed >= 0),
  rainfall double precision check (rainfall >= 0),
  weather_condition text not null,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180)
);

create index if not exists climate_logs_farm_date_idx
  on public.climate_logs (farm_id, created_at desc);

alter table public.climate_logs enable row level security;
revoke all on public.climate_logs from anon;
grant select, insert on public.climate_logs to authenticated;

create policy climate_logs_read_own_farm on public.climate_logs
  for select to authenticated using (
    exists (select 1 from public.farms where farms.id = climate_logs.farm_id and farms.owner_id = (select auth.uid()))
  );

create policy climate_logs_insert_own_farm on public.climate_logs
  for insert to authenticated with check (
    exists (select 1 from public.farms where farms.id = climate_logs.farm_id and farms.owner_id = (select auth.uid()))
  );

commit;
