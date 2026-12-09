-- Saldo real que informa la API del proveedor (ej. Social APIs: meta.creditsRemaining). Si es de este ciclo, manda sobre la cuenta propia.
alter table scrape_providers add column if not exists live_remaining numeric, add column if not exists live_at timestamptz;

create or replace view provider_usage as
with p as (
  select sp.*,
    case when extract(day from now()) >= sp.cycle_day::numeric
      then date_trunc('month', now()) + make_interval(days => sp.cycle_day - 1)
      else date_trunc('month', now()) - interval '1 mon' + make_interval(days => sp.cycle_day - 1) end as cycle_start
  from scrape_providers sp
), u as (
  select p.*,
    case when p.live_remaining is not null and p.live_at >= p.cycle_start
      then greatest(0, p.free_per_cycle - p.live_remaining)
        + coalesce((select sum(s.units_used) from searches s where s.provider = p.key and s.created_at > p.live_at), 0)
      else coalesce((select sum(s.units_used) from searches s where s.provider = p.key and s.created_at >= p.cycle_start), 0)
    end as used
  from p
)
select key, name, kind, priority, enabled, unit, free_per_cycle, min_remaining, cycle_start,
  cycle_start + interval '1 mon' as renews_at, used, notes, tested_at,
  greatest(0, free_per_cycle - used) as remaining,
  floor(case when unit = 'usd'
    then greatest(0, free_per_cycle - used - min_remaining) / nullif(coalesce(cost_per_ad, 0.0058), 0)
    else greatest(0, free_per_cycle - used - min_remaining) * coalesce((config ->> 'ads_per_call')::numeric, 10) end)::integer as ads_left
from u;

update scrape_providers set live_remaining = 32, live_at = now() where key = 'socialapis';
