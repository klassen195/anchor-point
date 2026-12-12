-- SAR Phase 3: Callouts module, messaging delivery log, respond tokens.

-- ---------------------------------------------------------------------------
-- Capabilities + module keys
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
      'manage_rope_inventory',
      'view_org_chart',
      'access_callouts',
      'manage_callouts'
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
      'manage_rope_inventory',
      'view_org_chart',
      'access_callouts',
      'manage_callouts'
    )
  );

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
      'access_station_supplies',
      'access_callouts'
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
      'access_station_supplies',
      'access_callouts'
    )
  );

insert into public.platform_module_catalog (module_key, sort_order)
values ('access_callouts', 16)
on conflict (module_key) do nothing;

insert into public.client_modules (client_id, module_key, enabled, sort_order)
select
  c.id,
  'access_callouts',
  case when c.org_profile = 'sar_volunteer' then true else false end,
  16
from public.clients c
on conflict (client_id, module_key) do nothing;

insert into public.capability_display_order (client_id, capability, sort_order, group_name, label)
select c.id, 'access_callouts', 37, 'Modules', 'Callouts'
from public.clients c
on conflict do nothing;

insert into public.capability_display_order (client_id, capability, sort_order, group_name, label)
select c.id, 'manage_callouts', 38, 'Assets & operations', 'Manage callouts'
from public.clients c
on conflict do nothing;

-- Enable callout capabilities on SAR Team Lead / Member levels when present.
insert into public.permission_level_capabilities (client_id, permission_level_id, capability, enabled)
select pl.client_id, pl.id, 'access_callouts', true
from public.permission_levels pl
join public.clients c on c.id = pl.client_id
where c.org_profile = 'sar_volunteer'
  and pl.name in ('Member', 'Team Lead')
on conflict (permission_level_id, capability) do nothing;

insert into public.permission_level_capabilities (client_id, permission_level_id, capability, enabled)
select pl.client_id, pl.id, 'manage_callouts', true
from public.permission_levels pl
join public.clients c on c.id = pl.client_id
where c.org_profile = 'sar_volunteer'
  and pl.name = 'Team Lead'
on conflict (permission_level_id, capability) do nothing;

create or replace function public.seed_client_modules(p_client_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile text;
begin
  if auth.role() is distinct from 'service_role' and not public.is_platform_admin() then
    raise exception 'Only platform admins can seed client modules';
  end if;

  select org_profile into v_profile from public.clients where id = p_client_id;
  v_profile := coalesce(v_profile, 'fire_career');

  insert into public.client_modules (client_id, module_key, enabled, sort_order)
  select
    p_client_id,
    c.module_key,
    case
      when c.module_key in ('access_pdip', 'access_signage', 'access_station_supplies') then false
      when c.module_key = 'access_callouts' then (v_profile = 'sar_volunteer')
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
    (p_client_id, 'access_station_supplies', false, 15),
    (p_client_id, 'access_callouts', false, 16)
  on conflict (client_id, module_key) do nothing;

  if v_profile = 'sar_volunteer' then
    update public.client_modules
    set enabled = false
    where client_id = p_client_id
      and module_key in (
        'access_shift_exchange',
        'access_shift_plan',
        'view_fleet',
        'access_pdip',
        'access_signage',
        'access_station_supplies'
      );

    update public.client_modules
    set enabled = true
    where client_id = p_client_id
      and module_key = 'access_callouts';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Callouts schema
-- ---------------------------------------------------------------------------

create table if not exists public.callouts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  title text not null,
  message text not null default '',
  urgency text not null default 'routine',
  status text not null default 'draft',
  filter_team_ids uuid[] not null default '{}',
  filter_qualification_ids uuid[] not null default '{}',
  filter_deployable_only boolean not null default true,
  exclude_away boolean not null default true,
  incident_id uuid references public.incidents (id) on delete set null,
  closed_at timestamptz,
  closed_by uuid references public.profiles (id) on delete set null,
  constraint callouts_title_not_blank check (length(trim(title)) > 0),
  constraint callouts_urgency_check check (urgency in ('routine', 'priority', 'emergency')),
  constraint callouts_status_check check (status in ('draft', 'open', 'closed', 'cancelled'))
);

create index if not exists callouts_client_status_idx
  on public.callouts (client_id, status, created_at desc);

create table if not exists public.callout_recipients (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  callout_id uuid not null references public.callouts (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  response_status text not null default 'pending',
  eta_minutes integer,
  response_note text not null default '',
  responded_at timestamptz,
  respond_token text not null default encode(gen_random_bytes(24), 'hex'),
  respond_token_expires_at timestamptz not null default (now() + interval '48 hours'),
  constraint callout_recipients_unique unique (callout_id, profile_id),
  constraint callout_recipients_status_check check (
    response_status in ('pending', 'acknowledged', 'responding', 'unavailable', 'no_response')
  ),
  constraint callout_recipients_token_unique unique (respond_token)
);

create index if not exists callout_recipients_callout_idx
  on public.callout_recipients (callout_id, response_status);
create index if not exists callout_recipients_profile_idx
  on public.callout_recipients (profile_id);

create table if not exists public.message_deliveries (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  channel text not null,
  purpose text not null default 'callout',
  callout_id uuid references public.callouts (id) on delete set null,
  recipient_id uuid references public.callout_recipients (id) on delete set null,
  profile_id uuid references public.profiles (id) on delete set null,
  to_address text not null default '',
  status text not null default 'queued',
  provider text not null default 'none',
  provider_message_id text,
  error_message text not null default '',
  body_preview text not null default '',
  constraint message_deliveries_channel_check check (channel in ('sms', 'email', 'push')),
  constraint message_deliveries_status_check check (
    status in ('queued', 'sent', 'delivered', 'failed', 'skipped')
  )
);

create index if not exists message_deliveries_callout_idx
  on public.message_deliveries (callout_id, created_at desc);

create or replace function public.set_callouts_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists callouts_updated_at on public.callouts;
create trigger callouts_updated_at
  before update on public.callouts
  for each row execute function public.set_callouts_updated_at();

drop trigger if exists callout_recipients_updated_at on public.callout_recipients;
create trigger callout_recipients_updated_at
  before update on public.callout_recipients
  for each row execute function public.set_callouts_updated_at();

drop trigger if exists set_client_id_default on public.callouts;
create trigger set_client_id_default
  before insert on public.callouts
  for each row execute function public.set_row_client_id();

drop trigger if exists set_client_id_default on public.callout_recipients;
create trigger set_client_id_default
  before insert on public.callout_recipients
  for each row execute function public.set_row_client_id();

drop trigger if exists set_client_id_default on public.message_deliveries;
create trigger set_client_id_default
  before insert on public.message_deliveries
  for each row execute function public.set_row_client_id();

alter table public.callouts enable row level security;
alter table public.callout_recipients enable row level security;
alter table public.message_deliveries enable row level security;

drop policy if exists tenant_isolation on public.callouts;
create policy tenant_isolation on public.callouts
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists tenant_isolation on public.callout_recipients;
create policy tenant_isolation on public.callout_recipients
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists tenant_isolation on public.message_deliveries;
create policy tenant_isolation on public.message_deliveries
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

create policy callouts_select on public.callouts for select to authenticated
  using (
    public.is_admin()
    or public.has_capability('access_callouts')
    or public.has_capability('manage_callouts')
  );

create policy callouts_insert on public.callouts for insert to authenticated
  with check (public.is_admin() or public.has_capability('manage_callouts'));

create policy callouts_update on public.callouts for update to authenticated
  using (public.is_admin() or public.has_capability('manage_callouts'))
  with check (public.is_admin() or public.has_capability('manage_callouts'));

create policy callouts_delete on public.callouts for delete to authenticated
  using (public.is_admin() or public.has_capability('manage_callouts'));

create policy callout_recipients_select on public.callout_recipients for select to authenticated
  using (
    public.is_admin()
    or public.has_capability('access_callouts')
    or public.has_capability('manage_callouts')
    or profile_id = auth.uid()
  );

create policy callout_recipients_insert on public.callout_recipients for insert to authenticated
  with check (public.is_admin() or public.has_capability('manage_callouts'));

create policy callout_recipients_update on public.callout_recipients for update to authenticated
  using (
    public.is_admin()
    or public.has_capability('manage_callouts')
    or profile_id = auth.uid()
  )
  with check (
    public.is_admin()
    or public.has_capability('manage_callouts')
    or profile_id = auth.uid()
  );

create policy message_deliveries_select on public.message_deliveries for select to authenticated
  using (public.is_admin() or public.has_capability('manage_callouts'));

create policy message_deliveries_insert on public.message_deliveries for insert to authenticated
  with check (public.is_admin() or public.has_capability('manage_callouts'));

grant select, insert, update, delete on public.callouts to authenticated;
grant select, insert, update, delete on public.callout_recipients to authenticated;
grant select, insert, update on public.message_deliveries to authenticated;
