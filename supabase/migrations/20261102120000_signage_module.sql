-- Campus signage: Outlook room calendars → BrightSign kiosk URLs

-- ---------------------------------------------------------------------------
-- access_signage capability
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
      'verify_personnel_languages',
      'edit_own_personnel',
      'view_rope_inventory',
      'manage_rope_inventory'
    )
  );

-- Capability on for all levels; client module stays off until platform enables it.
insert into public.permission_level_capabilities (client_id, permission_level_id, capability, enabled)
select pl.client_id, pl.id, 'access_signage', true
from public.permission_levels pl
on conflict (permission_level_id, capability) do nothing;

insert into public.capability_display_order (client_id, capability, sort_order, group_name, label)
select c.id, 'access_signage', 9, 'Modules', 'Signage'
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
    'access_pdip', 'access_signage'
  )
  from unnest(array[
    'access_shift_exchange', 'access_shift_plan', 'access_programs', 'access_assets',
    'access_personnel', 'browse_program_catalog', 'self_enroll', 'author_training',
    'ems_qi', 'document_training', 'delete_training_reports', 'manage_upcoming_training',
    'view_apparatus', 'view_all_ppe', 'submit_vehicle_checks', 'submit_maintenance',
    'manage_assets', 'manage_locations', 'manage_vehicle_check_templates', 'manage_quiz_banks',
    'resolve_maintenance', 'manage_users', 'manage_incidents', 'view_fleet',
    'approval_tracker', 'access_professional_services', 'access_reports',
    'edit_ems_clearance_log', 'access_pdip', 'access_signage', 'verify_personnel_languages',
    'edit_own_personnel', 'view_rope_inventory', 'manage_rope_inventory'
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
    ('browse_program_catalog', 10, 'Training', 'Browse program catalog'),
    ('self_enroll', 11, 'Training', 'Self-enroll in training'),
    ('author_training', 12, 'Training', 'Author training'),
    ('ems_qi', 13, 'Training', 'EMS QI'),
    ('document_training', 14, 'Training', 'Document training'),
    ('delete_training_reports', 15, 'Training', 'Delete training reports'),
    ('manage_upcoming_training', 16, 'Training', 'Manage upcoming training'),
    ('approval_tracker', 17, 'Training', 'Policy Tracker'),
    ('view_apparatus', 18, 'Assets & operations', 'View apparatus inventory'),
    ('view_fleet', 19, 'Assets & operations', 'View fleet shop'),
    ('view_all_ppe', 20, 'Assets & operations', 'View all equipment'),
    ('submit_vehicle_checks', 21, 'Assets & operations', 'Submit vehicle checks'),
    ('submit_maintenance', 22, 'Assets & operations', 'Submit maintenance requests'),
    ('manage_incidents', 23, 'Assets & operations', 'Manage incidents'),
    ('view_rope_inventory', 32, 'Assets & operations', 'View tech rescue inventory'),
    ('manage_rope_inventory', 33, 'Assets & operations', 'Manage tech rescue inventory'),
    ('manage_assets', 24, 'Administration', 'Manage assets'),
    ('manage_locations', 25, 'Administration', 'Manage locations'),
    ('manage_vehicle_check_templates', 26, 'Administration', 'Manage check templates'),
    ('manage_quiz_banks', 27, 'Administration', 'Manage quiz banks'),
    ('resolve_maintenance', 28, 'Administration', 'Resolve maintenance'),
    ('manage_users', 29, 'Administration', 'Manage users'),
    ('edit_ems_clearance_log', 30, 'Administration', 'Edit EMS clearance log'),
    ('verify_personnel_languages', 31, 'Administration', 'Verify personnel languages'),
    ('edit_own_personnel', 34, 'Administration', 'Edit own personnel file')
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
      'access_signage'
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
      'access_signage'
    )
  );

insert into public.platform_module_catalog (module_key, sort_order)
values ('access_signage', 14)
on conflict (module_key) do nothing;

insert into public.client_modules (client_id, module_key, enabled, sort_order)
select c.id, 'access_signage', false, 14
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
      when c.module_key in ('access_pdip', 'access_signage') then false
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
    (p_client_id, 'access_signage', false, 14)
  on conflict (client_id, module_key) do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- Signage tables
-- ---------------------------------------------------------------------------

create or replace function public.signage_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.signage_integrations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  tenant_id text not null default '',
  app_client_id text not null default '',
  client_secret_encrypted text not null default '',
  last_sync_at timestamptz,
  last_sync_status text not null default 'never',
  last_sync_error text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint signage_integrations_client_unique unique (client_id),
  constraint signage_integrations_status_check check (
    last_sync_status in ('never', 'ok', 'error')
  )
);

create trigger set_client_id_default
  before insert on public.signage_integrations
  for each row execute function public.set_row_client_id();

create trigger signage_integrations_updated_at
  before update on public.signage_integrations
  for each row execute function public.signage_set_updated_at();

create table if not exists public.signage_rooms (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null,
  outlook_upn text not null,
  location_id uuid references public.locations (id) on delete set null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint signage_rooms_name_nonempty check (length(trim(name)) > 0),
  constraint signage_rooms_upn_nonempty check (length(trim(outlook_upn)) > 0)
);

create unique index if not exists signage_rooms_client_upn_uidx
  on public.signage_rooms (client_id, lower(trim(outlook_upn)));

create index if not exists signage_rooms_client_sort_idx
  on public.signage_rooms (client_id, sort_order, name);

create trigger set_client_id_default
  before insert on public.signage_rooms
  for each row execute function public.set_row_client_id();

create trigger signage_rooms_updated_at
  before update on public.signage_rooms
  for each row execute function public.signage_set_updated_at();

create table if not exists public.signage_displays (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null,
  kind text not null,
  room_id uuid references public.signage_rooms (id) on delete set null,
  layout_key text not null,
  room_ids uuid[] not null default '{}',
  token_hash text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint signage_displays_name_nonempty check (length(trim(name)) > 0),
  constraint signage_displays_kind_check check (kind in ('room', 'overview')),
  constraint signage_displays_layout_check check (
    layout_key in ('door_status', 'door_agenda', 'campus_grid', 'campus_agenda')
  ),
  constraint signage_displays_room_kind_check check (
    (kind = 'room' and room_id is not null) or
    (kind = 'overview')
  )
);

create unique index if not exists signage_displays_token_hash_uidx
  on public.signage_displays (token_hash);

create index if not exists signage_displays_client_idx
  on public.signage_displays (client_id, kind, name);

create trigger set_client_id_default
  before insert on public.signage_displays
  for each row execute function public.set_row_client_id();

create trigger signage_displays_updated_at
  before update on public.signage_displays
  for each row execute function public.signage_set_updated_at();

create table if not exists public.signage_events (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  room_id uuid not null references public.signage_rooms (id) on delete cascade,
  graph_event_id text not null,
  subject text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  organizer_name text not null default '',
  is_all_day boolean not null default false,
  is_cancelled boolean not null default false,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint signage_events_graph_unique unique (room_id, graph_event_id)
);

create index if not exists signage_events_room_time_idx
  on public.signage_events (room_id, starts_at, ends_at)
  where is_cancelled = false;

create index if not exists signage_events_client_time_idx
  on public.signage_events (client_id, starts_at, ends_at)
  where is_cancelled = false;

create trigger set_client_id_default
  before insert on public.signage_events
  for each row execute function public.set_row_client_id();

create trigger signage_events_updated_at
  before update on public.signage_events
  for each row execute function public.signage_set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.signage_integrations enable row level security;
alter table public.signage_rooms enable row level security;
alter table public.signage_displays enable row level security;
alter table public.signage_events enable row level security;

drop policy if exists tenant_isolation on public.signage_integrations;
create policy tenant_isolation on public.signage_integrations
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists signage_integrations_select on public.signage_integrations;
create policy signage_integrations_select on public.signage_integrations
  for select to authenticated
  using (public.has_capability('access_signage'));

drop policy if exists signage_integrations_mutate on public.signage_integrations;
create policy signage_integrations_mutate on public.signage_integrations
  for all to authenticated
  using (public.has_capability('access_signage'))
  with check (public.has_capability('access_signage'));

drop policy if exists tenant_isolation on public.signage_rooms;
create policy tenant_isolation on public.signage_rooms
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists signage_rooms_select on public.signage_rooms;
create policy signage_rooms_select on public.signage_rooms
  for select to authenticated
  using (public.has_capability('access_signage'));

drop policy if exists signage_rooms_mutate on public.signage_rooms;
create policy signage_rooms_mutate on public.signage_rooms
  for all to authenticated
  using (public.has_capability('access_signage'))
  with check (public.has_capability('access_signage'));

drop policy if exists tenant_isolation on public.signage_displays;
create policy tenant_isolation on public.signage_displays
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists signage_displays_select on public.signage_displays;
create policy signage_displays_select on public.signage_displays
  for select to authenticated
  using (public.has_capability('access_signage'));

drop policy if exists signage_displays_mutate on public.signage_displays;
create policy signage_displays_mutate on public.signage_displays
  for all to authenticated
  using (public.has_capability('access_signage'))
  with check (public.has_capability('access_signage'));

drop policy if exists tenant_isolation on public.signage_events;
create policy tenant_isolation on public.signage_events
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists signage_events_select on public.signage_events;
create policy signage_events_select on public.signage_events
  for select to authenticated
  using (public.has_capability('access_signage'));

drop policy if exists signage_events_mutate on public.signage_events;
create policy signage_events_mutate on public.signage_events
  for all to authenticated
  using (public.has_capability('access_signage'))
  with check (public.has_capability('access_signage'));

grant select, insert, update, delete on public.signage_integrations to authenticated;
grant select, insert, update, delete on public.signage_rooms to authenticated;
grant select, insert, update, delete on public.signage_displays to authenticated;
grant select, insert, update, delete on public.signage_events to authenticated;

grant all on public.signage_integrations to service_role;
grant all on public.signage_rooms to service_role;
grant all on public.signage_events to service_role;
grant all on public.signage_displays to service_role;
