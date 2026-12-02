-- Station Supplies: barcode restock requests from station kiosk tablets

-- ---------------------------------------------------------------------------
-- access_station_supplies capability
-- ---------------------------------------------------------------------------

alter table public.permission_level_capabilities
  drop constraint if exists permission_level_capabilities_capability_check;

alter table public.permission_level_capabilities
  add constraint permission_level_capabilities_capability_check check (
    capability in (
      'access_shift_exchange',
      'access_shift_plan',
      'access_programs',
      'access_assets',
      'access_personnel',
      'browse_program_catalog',
      'self_enroll',
      'author_training',
      'ems_qi',
      'document_training',
      'delete_training_reports',
      'manage_upcoming_training',
      'view_apparatus',
      'view_all_ppe',
      'submit_vehicle_checks',
      'submit_maintenance',
      'manage_assets',
      'manage_locations',
      'manage_vehicle_check_templates',
      'manage_quiz_banks',
      'resolve_maintenance',
      'manage_users',
      'manage_incidents',
      'view_fleet',
      'approval_tracker',
      'access_professional_services',
      'access_reports',
      'edit_ems_clearance_log',
      'access_pdip',
      'access_signage',
      'access_station_supplies',
      'verify_personnel_languages',
      'edit_own_personnel',
      'view_rope_inventory',
      'manage_rope_inventory'
    )
  );

alter table public.capability_display_order
  drop constraint if exists capability_display_order_capability_check;

alter table public.capability_display_order
  add constraint capability_display_order_capability_check check (
    capability in (
      'access_shift_exchange',
      'access_shift_plan',
      'access_programs',
      'access_assets',
      'access_personnel',
      'browse_program_catalog',
      'self_enroll',
      'author_training',
      'ems_qi',
      'document_training',
      'delete_training_reports',
      'manage_upcoming_training',
      'view_apparatus',
      'view_all_ppe',
      'submit_vehicle_checks',
      'submit_maintenance',
      'manage_assets',
      'manage_locations',
      'manage_vehicle_check_templates',
      'manage_quiz_banks',
      'resolve_maintenance',
      'manage_users',
      'manage_incidents',
      'view_fleet',
      'approval_tracker',
      'access_professional_services',
      'access_reports',
      'edit_ems_clearance_log',
      'access_pdip',
      'access_signage',
      'access_station_supplies',
      'verify_personnel_languages',
      'edit_own_personnel',
      'view_rope_inventory',
      'manage_rope_inventory'
    )
  );

insert into public.permission_level_capabilities (client_id, permission_level_id, capability, enabled)
select pl.client_id, pl.id, 'access_station_supplies', true
from public.permission_levels pl
on conflict (permission_level_id, capability) do nothing;

insert into public.capability_display_order (client_id, capability, sort_order, group_name, label)
select c.id, 'access_station_supplies', 10, 'Modules', 'Station Supplies'
from public.clients c
on conflict (client_id, capability) do update
set group_name = excluded.group_name,
    label = excluded.label,
    sort_order = excluded.sort_order;

create or replace function public.permission_levels_seed_capabilities()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.permission_level_capabilities (client_id, permission_level_id, capability, enabled)
  select new.client_id, new.id, cap, cap in (
    'access_shift_exchange', 'access_shift_plan', 'access_professional_services',
    'access_programs', 'access_assets', 'access_personnel', 'access_reports',
    'access_pdip', 'access_signage', 'access_station_supplies'
  )
  from unnest(array[
    'access_shift_exchange', 'access_shift_plan', 'access_programs', 'access_assets',
    'access_personnel', 'browse_program_catalog', 'self_enroll', 'author_training',
    'ems_qi', 'document_training', 'delete_training_reports', 'manage_upcoming_training',
    'view_apparatus', 'view_all_ppe', 'submit_vehicle_checks', 'submit_maintenance',
    'manage_assets', 'manage_locations', 'manage_vehicle_check_templates', 'manage_quiz_banks',
    'resolve_maintenance', 'manage_users', 'manage_incidents', 'view_fleet',
    'approval_tracker', 'access_professional_services', 'access_reports',
    'edit_ems_clearance_log', 'access_pdip', 'access_signage', 'access_station_supplies',
    'verify_personnel_languages', 'edit_own_personnel', 'view_rope_inventory', 'manage_rope_inventory'
  ]::text[]) as cap
  on conflict (permission_level_id, capability) do nothing;

  insert into public.capability_display_order (client_id, capability, sort_order, group_name, label)
  select new.client_id, item.capability, item.sort_order, item.group_name, item.label
  from (values
    ('access_shift_exchange', 1, 'Modules', 'Shift Exchange'),
    ('access_shift_plan', 2, 'Modules', 'Shift Plan'),
    ('access_professional_services', 3, 'Modules', 'Professional Services'),
    ('access_programs', 4, 'Modules', 'Programs'),
    ('access_assets', 5, 'Modules', 'Assets'),
    ('access_personnel', 6, 'Modules', 'Personnel'),
    ('access_reports', 7, 'Modules', 'Reports'),
    ('access_pdip', 8, 'Modules', 'PDIP'),
    ('access_signage', 9, 'Modules', 'Signage'),
    ('access_station_supplies', 10, 'Modules', 'Station Supplies'),
    ('browse_program_catalog', 11, 'Training', 'Browse program catalog'),
    ('self_enroll', 12, 'Training', 'Self-enroll in training'),
    ('author_training', 13, 'Training', 'Author training'),
    ('ems_qi', 14, 'Training', 'EMS QI'),
    ('document_training', 15, 'Training', 'Document training'),
    ('delete_training_reports', 16, 'Training', 'Delete training reports'),
    ('manage_upcoming_training', 17, 'Training', 'Manage upcoming training'),
    ('approval_tracker', 18, 'Training', 'Policy Tracker'),
    ('view_apparatus', 19, 'Assets & operations', 'View apparatus inventory'),
    ('view_fleet', 20, 'Assets & operations', 'View fleet shop'),
    ('view_all_ppe', 21, 'Assets & operations', 'View all equipment'),
    ('submit_vehicle_checks', 22, 'Assets & operations', 'Submit vehicle checks'),
    ('submit_maintenance', 23, 'Assets & operations', 'Submit maintenance requests'),
    ('manage_incidents', 24, 'Assets & operations', 'Manage incidents'),
    ('view_rope_inventory', 32, 'Assets & operations', 'View tech rescue inventory'),
    ('manage_rope_inventory', 33, 'Assets & operations', 'Manage tech rescue inventory'),
    ('manage_assets', 25, 'Administration', 'Manage assets'),
    ('manage_locations', 26, 'Administration', 'Manage locations'),
    ('manage_vehicle_check_templates', 27, 'Administration', 'Manage check templates'),
    ('manage_quiz_banks', 28, 'Administration', 'Manage quiz banks'),
    ('resolve_maintenance', 29, 'Administration', 'Resolve maintenance'),
    ('manage_users', 30, 'Administration', 'Manage users'),
    ('edit_ems_clearance_log', 31, 'Administration', 'Edit EMS clearance log'),
    ('verify_personnel_languages', 34, 'Administration', 'Verify personnel languages'),
    ('edit_own_personnel', 35, 'Administration', 'Edit own personnel file')
  ) as item(capability, sort_order, group_name, label)
  on conflict (client_id, capability) do nothing;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Client modules + platform catalog (default OFF)
-- ---------------------------------------------------------------------------

alter table public.client_modules
  drop constraint if exists client_modules_module_key_check;

alter table public.client_modules
  add constraint client_modules_module_key_check check (
    module_key in (
      'access_shift_exchange',
      'access_shift_plan',
      'access_professional_services',
      'access_programs',
      'access_assets',
      'view_fleet',
      'manage_incidents',
      'access_personnel',
      'document_training',
      'approval_tracker',
      'author_training',
      'access_reports',
      'access_pdip',
      'access_signage',
      'access_station_supplies'
    )
  );

alter table public.platform_module_catalog
  drop constraint if exists platform_module_catalog_module_key_check;

alter table public.platform_module_catalog
  add constraint platform_module_catalog_module_key_check check (
    module_key in (
      'access_shift_exchange',
      'access_shift_plan',
      'access_professional_services',
      'access_programs',
      'access_assets',
      'view_fleet',
      'manage_incidents',
      'access_personnel',
      'document_training',
      'approval_tracker',
      'author_training',
      'access_reports',
      'access_pdip',
      'access_signage',
      'access_station_supplies'
    )
  );

insert into public.platform_module_catalog (module_key, sort_order)
values ('access_station_supplies', 15)
on conflict (module_key) do nothing;

insert into public.client_modules (client_id, module_key, enabled, sort_order)
select c.id, 'access_station_supplies', false, 15
from public.clients c
on conflict (client_id, module_key) do nothing;

create or replace function public.seed_client_modules(p_client_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() is distinct from 'service_role' and not public.is_platform_admin() then
    raise exception 'Only platform admins can seed client modules';
  end if;

  insert into public.client_modules (client_id, module_key, enabled, sort_order)
  select
    p_client_id,
    c.module_key,
    case
      when c.module_key in ('access_pdip', 'access_signage', 'access_station_supplies') then false
      else true
    end,
    c.sort_order
  from public.platform_module_catalog c
  order by c.sort_order, c.module_key
  on conflict (client_id, module_key) do nothing;

  insert into public.client_modules (client_id, module_key, enabled, sort_order)
  values
    (p_client_id, 'access_shift_exchange', true, 1),
    (p_client_id, 'access_shift_plan', true, 2),
    (p_client_id, 'access_professional_services', true, 3),
    (p_client_id, 'access_programs', true, 4),
    (p_client_id, 'access_assets', true, 5),
    (p_client_id, 'view_fleet', true, 6),
    (p_client_id, 'manage_incidents', true, 7),
    (p_client_id, 'access_personnel', true, 8),
    (p_client_id, 'document_training', true, 9),
    (p_client_id, 'approval_tracker', true, 10),
    (p_client_id, 'author_training', true, 11),
    (p_client_id, 'access_reports', true, 12),
    (p_client_id, 'access_pdip', false, 13),
    (p_client_id, 'access_signage', false, 14),
    (p_client_id, 'access_station_supplies', false, 15)
  on conflict (client_id, module_key) do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- Station supplies tables
-- ---------------------------------------------------------------------------

create or replace function public.station_supplies_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.station_supply_items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null,
  barcode text not null,
  unit text not null default '',
  notes text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint station_supply_items_name_nonempty check (length(trim(name)) > 0),
  constraint station_supply_items_barcode_nonempty check (length(trim(barcode)) > 0)
);

create unique index if not exists station_supply_items_client_barcode_uidx
  on public.station_supply_items (client_id, lower(trim(barcode)));

create index if not exists station_supply_items_client_name_idx
  on public.station_supply_items (client_id, name);

create trigger set_client_id_default
  before insert on public.station_supply_items
  for each row execute function public.set_row_client_id();

create trigger station_supply_items_updated_at
  before update on public.station_supply_items
  for each row execute function public.station_supplies_set_updated_at();

create table if not exists public.station_supply_devices (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete restrict,
  name text not null,
  token_hash text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint station_supply_devices_name_nonempty check (length(trim(name)) > 0)
);

create unique index if not exists station_supply_devices_token_hash_uidx
  on public.station_supply_devices (token_hash);

create index if not exists station_supply_devices_client_location_idx
  on public.station_supply_devices (client_id, location_id);

create trigger set_client_id_default
  before insert on public.station_supply_devices
  for each row execute function public.set_row_client_id();

create trigger station_supply_devices_updated_at
  before update on public.station_supply_devices
  for each row execute function public.station_supplies_set_updated_at();

create table if not exists public.station_supply_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete restrict,
  device_id uuid references public.station_supply_devices (id) on delete set null,
  status text not null default 'open',
  notes text not null default '',
  submitted_at timestamptz not null default now(),
  fulfilled_at timestamptz,
  fulfilled_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint station_supply_requests_status_check check (status in ('open', 'fulfilled'))
);

create index if not exists station_supply_requests_client_status_idx
  on public.station_supply_requests (client_id, status, submitted_at desc);

create index if not exists station_supply_requests_location_status_idx
  on public.station_supply_requests (location_id, status);

create trigger set_client_id_default
  before insert on public.station_supply_requests
  for each row execute function public.set_row_client_id();

create trigger station_supply_requests_updated_at
  before update on public.station_supply_requests
  for each row execute function public.station_supplies_set_updated_at();

create table if not exists public.station_supply_request_lines (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  request_id uuid not null references public.station_supply_requests (id) on delete cascade,
  item_id uuid references public.station_supply_items (id) on delete set null,
  barcode_scanned text not null,
  item_name text not null,
  quantity integer not null default 1,
  created_at timestamptz not null default now(),
  constraint station_supply_request_lines_qty_positive check (quantity > 0),
  constraint station_supply_request_lines_barcode_nonempty check (length(trim(barcode_scanned)) > 0),
  constraint station_supply_request_lines_name_nonempty check (length(trim(item_name)) > 0)
);

create index if not exists station_supply_request_lines_request_idx
  on public.station_supply_request_lines (request_id);

create index if not exists station_supply_request_lines_client_item_idx
  on public.station_supply_request_lines (client_id, item_id);

create trigger set_client_id_default
  before insert on public.station_supply_request_lines
  for each row execute function public.set_row_client_id();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.station_supply_items enable row level security;
alter table public.station_supply_devices enable row level security;
alter table public.station_supply_requests enable row level security;
alter table public.station_supply_request_lines enable row level security;

drop policy if exists tenant_isolation on public.station_supply_items;
create policy tenant_isolation on public.station_supply_items
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists station_supply_items_select on public.station_supply_items;
create policy station_supply_items_select on public.station_supply_items
  for select to authenticated
  using (public.has_capability('access_station_supplies'));

drop policy if exists station_supply_items_mutate on public.station_supply_items;
create policy station_supply_items_mutate on public.station_supply_items
  for all to authenticated
  using (public.has_capability('access_station_supplies'))
  with check (public.has_capability('access_station_supplies'));

drop policy if exists tenant_isolation on public.station_supply_devices;
create policy tenant_isolation on public.station_supply_devices
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists station_supply_devices_select on public.station_supply_devices;
create policy station_supply_devices_select on public.station_supply_devices
  for select to authenticated
  using (public.has_capability('access_station_supplies'));

drop policy if exists station_supply_devices_mutate on public.station_supply_devices;
create policy station_supply_devices_mutate on public.station_supply_devices
  for all to authenticated
  using (public.has_capability('access_station_supplies'))
  with check (public.has_capability('access_station_supplies'));

drop policy if exists tenant_isolation on public.station_supply_requests;
create policy tenant_isolation on public.station_supply_requests
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists station_supply_requests_select on public.station_supply_requests;
create policy station_supply_requests_select on public.station_supply_requests
  for select to authenticated
  using (public.has_capability('access_station_supplies'));

drop policy if exists station_supply_requests_mutate on public.station_supply_requests;
create policy station_supply_requests_mutate on public.station_supply_requests
  for all to authenticated
  using (public.has_capability('access_station_supplies'))
  with check (public.has_capability('access_station_supplies'));

drop policy if exists tenant_isolation on public.station_supply_request_lines;
create policy tenant_isolation on public.station_supply_request_lines
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists station_supply_request_lines_select on public.station_supply_request_lines;
create policy station_supply_request_lines_select on public.station_supply_request_lines
  for select to authenticated
  using (public.has_capability('access_station_supplies'));

drop policy if exists station_supply_request_lines_mutate on public.station_supply_request_lines;
create policy station_supply_request_lines_mutate on public.station_supply_request_lines
  for all to authenticated
  using (public.has_capability('access_station_supplies'))
  with check (public.has_capability('access_station_supplies'));

grant select, insert, update, delete on public.station_supply_items to authenticated;
grant select, insert, update, delete on public.station_supply_devices to authenticated;
grant select, insert, update, delete on public.station_supply_requests to authenticated;
grant select, insert, update, delete on public.station_supply_request_lines to authenticated;

grant all on public.station_supply_items to service_role;
grant all on public.station_supply_devices to service_role;
grant all on public.station_supply_requests to service_role;
grant all on public.station_supply_request_lines to service_role;
