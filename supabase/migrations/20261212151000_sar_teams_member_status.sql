-- SAR Phase 2: teams, member lifecycle, availability, SMS consent.

-- ---------------------------------------------------------------------------
-- Member status + contact preferences on profiles
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists member_status text not null default 'active';

alter table public.profiles
  drop constraint if exists profiles_member_status_check;

alter table public.profiles
  add constraint profiles_member_status_check check (
    member_status in ('applicant', 'probationary', 'active', 'inactive', 'support')
  );

alter table public.profiles
  add column if not exists do_not_page boolean not null default false;

alter table public.profiles
  add column if not exists sms_consent boolean not null default false;

alter table public.profiles
  add column if not exists sms_consent_at timestamptz;

alter table public.profiles
  add column if not exists preferred_contact_channel text not null default 'sms';

alter table public.profiles
  drop constraint if exists profiles_preferred_contact_channel_check;

alter table public.profiles
  add constraint profiles_preferred_contact_channel_check check (
    preferred_contact_channel in ('sms', 'email', 'both', 'none')
  );

alter table public.profiles
  add column if not exists away_until timestamptz;

alter table public.profiles
  add column if not exists away_note text not null default '';

-- ---------------------------------------------------------------------------
-- Teams
-- ---------------------------------------------------------------------------

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null,
  code text,
  description text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  constraint teams_client_name_unique unique (client_id, name),
  constraint teams_name_not_blank check (length(trim(name)) > 0)
);

create index if not exists teams_client_sort_idx on public.teams (client_id, sort_order, name);

create table if not exists public.team_memberships (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  team_id uuid not null references public.teams (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member',
  is_primary boolean not null default false,
  constraint team_memberships_unique unique (team_id, profile_id),
  constraint team_memberships_role_check check (
    role in ('member', 'ftl', 'team_lead', 'support')
  )
);

create index if not exists team_memberships_profile_idx
  on public.team_memberships (profile_id);
create index if not exists team_memberships_team_idx
  on public.team_memberships (team_id);

create or replace function public.set_teams_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists teams_updated_at on public.teams;
create trigger teams_updated_at
  before update on public.teams
  for each row execute function public.set_teams_updated_at();

drop trigger if exists team_memberships_updated_at on public.team_memberships;
create trigger team_memberships_updated_at
  before update on public.team_memberships
  for each row execute function public.set_teams_updated_at();

drop trigger if exists set_client_id_default on public.teams;
create trigger set_client_id_default
  before insert on public.teams
  for each row execute function public.set_row_client_id();

drop trigger if exists set_client_id_default on public.team_memberships;
create trigger set_client_id_default
  before insert on public.team_memberships
  for each row execute function public.set_row_client_id();

alter table public.teams enable row level security;
alter table public.team_memberships enable row level security;

drop policy if exists tenant_isolation on public.teams;
create policy tenant_isolation on public.teams
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists tenant_isolation on public.team_memberships;
create policy tenant_isolation on public.team_memberships
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists teams_select_authenticated on public.teams;
create policy teams_select_authenticated on public.teams
  for select to authenticated using (true);

drop policy if exists teams_write_admin on public.teams;
create policy teams_insert_admin on public.teams
  for insert to authenticated with check (public.is_admin() or public.has_capability('manage_users'));
create policy teams_update_admin on public.teams
  for update to authenticated
  using (public.is_admin() or public.has_capability('manage_users'))
  with check (public.is_admin() or public.has_capability('manage_users'));
create policy teams_delete_admin on public.teams
  for delete to authenticated
  using (public.is_admin() or public.has_capability('manage_users'));

drop policy if exists team_memberships_select_authenticated on public.team_memberships;
create policy team_memberships_select_authenticated on public.team_memberships
  for select to authenticated using (true);

create policy team_memberships_insert_admin on public.team_memberships
  for insert to authenticated with check (public.is_admin() or public.has_capability('manage_users'));
create policy team_memberships_update_admin on public.team_memberships
  for update to authenticated
  using (public.is_admin() or public.has_capability('manage_users'))
  with check (public.is_admin() or public.has_capability('manage_users'));
create policy team_memberships_delete_admin on public.team_memberships
  for delete to authenticated
  using (public.is_admin() or public.has_capability('manage_users'));

grant select, insert, update, delete on public.teams to authenticated;
grant select, insert, update, delete on public.team_memberships to authenticated;

-- Seed default SAR teams when seeding a SAR client.
create or replace function public.seed_client_teams(p_client_id uuid, p_org_profile text default 'fire_career')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() is distinct from 'service_role' and not public.is_platform_admin() then
    raise exception 'Only platform admins can seed teams';
  end if;

  if p_org_profile is distinct from 'sar_volunteer' then
    return;
  end if;

  if exists (select 1 from public.teams where client_id = p_client_id) then
    return;
  end if;

  insert into public.teams (client_id, name, code, sort_order) values
    (p_client_id, 'Ground', 'GROUND', 1),
    (p_client_id, 'K9', 'K9', 2),
    (p_client_id, 'Rope', 'ROPE', 3),
    (p_client_id, 'Swiftwater', 'WATER', 4),
    (p_client_id, 'UAS', 'UAS', 5),
    (p_client_id, 'Mounted', 'MOUNT', 6),
    (p_client_id, 'Support', 'SUPPORT', 7);
end;
$$;

-- Hook teams into permission defaults seed.
create or replace function public.seed_client_permission_defaults(p_client_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile text;
  recruit_id uuid;
  firefighter_id uuid;
  captain_id uuid;
  member_id uuid;
  ftl_id uuid;
begin
  if auth.role() is distinct from 'service_role' and not public.is_platform_admin() then
    raise exception 'Only platform admins can seed client permissions';
  end if;

  select org_profile into v_profile from public.clients where id = p_client_id;
  v_profile := coalesce(v_profile, 'fire_career');

  perform public.seed_client_modules(p_client_id);
  perform public.seed_client_ranks(p_client_id, v_profile);
  perform public.seed_client_taskbook_pack(p_client_id, v_profile);
  perform public.seed_client_teams(p_client_id, v_profile);

  if exists (select 1 from public.permission_levels where client_id = p_client_id) then
    return;
  end if;

  if v_profile = 'sar_volunteer' then
    insert into public.permission_levels (client_id, name, sort_order, is_default)
    values
      (p_client_id, 'Applicant', 1, false),
      (p_client_id, 'Member', 2, true),
      (p_client_id, 'Team Lead', 3, false);

    select id into member_id from public.permission_levels
    where client_id = p_client_id and name = 'Member';
    select id into ftl_id from public.permission_levels
    where client_id = p_client_id and name = 'Team Lead';

    insert into public.permission_level_capabilities (permission_level_id, capability, enabled)
    select member_id, c.capability, true
    from (values
      ('access_personnel'),
      ('access_programs'),
      ('browse_program_catalog'),
      ('document_training'),
      ('manage_incidents'),
      ('access_reports'),
      ('edit_own_personnel')
    ) as c(capability)
    on conflict do nothing;

    insert into public.permission_level_capabilities (permission_level_id, capability, enabled)
    select ftl_id, c.capability, true
    from (values
      ('access_personnel'),
      ('access_programs'),
      ('browse_program_catalog'),
      ('document_training'),
      ('manage_incidents'),
      ('access_reports'),
      ('edit_own_personnel'),
      ('manage_users'),
      ('author_training')
    ) as c(capability)
    on conflict do nothing;
  else
    insert into public.permission_levels (client_id, name, sort_order, is_default)
    values
      (p_client_id, 'Recruit', 1, false),
      (p_client_id, 'Firefighter', 2, true),
      (p_client_id, 'Captain', 3, false);

    select id into recruit_id from public.permission_levels
    where client_id = p_client_id and name = 'Recruit';
    select id into firefighter_id from public.permission_levels
    where client_id = p_client_id and name = 'Firefighter';
    select id into captain_id from public.permission_levels
    where client_id = p_client_id and name = 'Captain';

    insert into public.permission_level_capabilities (permission_level_id, capability, enabled)
    select firefighter_id, c.capability, true
    from (values
      ('access_shift_exchange'),
      ('access_shift_plan'),
      ('access_professional_services'),
      ('access_programs'),
      ('browse_program_catalog'),
      ('self_enroll'),
      ('access_assets'),
      ('view_apparatus'),
      ('submit_vehicle_checks'),
      ('access_personnel'),
      ('edit_own_personnel'),
      ('document_training'),
      ('access_reports')
    ) as c(capability)
    on conflict do nothing;

    insert into public.permission_level_capabilities (permission_level_id, capability, enabled)
    select captain_id, c.capability, true
    from (values
      ('access_shift_exchange'),
      ('access_shift_plan'),
      ('access_professional_services'),
      ('access_programs'),
      ('browse_program_catalog'),
      ('self_enroll'),
      ('author_training'),
      ('access_assets'),
      ('view_apparatus'),
      ('view_fleet'),
      ('submit_vehicle_checks'),
      ('submit_maintenance'),
      ('manage_incidents'),
      ('access_personnel'),
      ('edit_own_personnel'),
      ('document_training'),
      ('manage_upcoming_training'),
      ('access_reports'),
      ('manage_users')
    ) as c(capability)
    on conflict do nothing;
  end if;
end;
$$;

revoke all on function public.seed_client_teams(uuid, text) from public;
grant execute on function public.seed_client_teams(uuid, text) to service_role;
