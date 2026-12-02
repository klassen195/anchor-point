-- KCFR specialty level for station-supplies restock / logistics staff.
-- Trigger permission_levels_seed_capabilities() enables module access_*
-- (including access_station_supplies and access_reports) and leaves other
-- capabilities off — same starting matrix as a new Admin-created level.

insert into public.permission_levels (client_id, name, sort_order, is_default)
values (
  'a0000000-0000-4000-8000-000000000001', -- Kootenai County Fire & Rescue
  'Logistics',
  8,
  false
)
on conflict (client_id, name) do nothing;
