-- SAR expansion Phase 0–1: org profiles, tenant-scoped taskbooks, rank supervision flags,
-- profile-aware client seeding, and ops defaults on clients.

-- ---------------------------------------------------------------------------
-- Org profile on clients
-- ---------------------------------------------------------------------------

alter table public.clients
  add column if not exists org_profile text not null default 'fire_career';

alter table public.clients
  drop constraint if exists clients_org_profile_check;

alter table public.clients
  add constraint clients_org_profile_check check (
    org_profile in ('fire_career', 'sar_volunteer')
  );

alter table public.clients
  add column if not exists terminology jsonb not null default '{}'::jsonb;

alter table public.clients
  add column if not exists default_map_lng double precision;

alter table public.clients
  add column if not exists default_map_lat double precision;

alter table public.clients
  add column if not exists default_map_zoom double precision;

alter table public.clients
  add column if not exists timezone text not null default 'America/Los_Angeles';

alter table public.clients
  add column if not exists agency_display_name text;

alter table public.clients
  add column if not exists onboarding_completed_at timestamptz;

alter table public.clients
  add column if not exists onboarding_step text not null default 'profile';

-- Existing tenants are career fire departments.
update public.clients
set org_profile = 'fire_career'
where org_profile is distinct from 'fire_career'
  and org_profile is distinct from 'sar_volunteer';

update public.clients
set agency_display_name = coalesce(nullif(trim(agency_display_name), ''), name)
where agency_display_name is null or trim(agency_display_name) = '';

-- KCFR-specific map / weather defaults stay on the known seed client when present.
update public.clients
set
  default_map_lng = coalesce(default_map_lng, -116.7805),
  default_map_lat = coalesce(default_map_lat, 47.6777),
  default_map_zoom = coalesce(default_map_zoom, 14)
where id = 'a0000000-0000-4000-8000-000000000001'
   or code = 'KCFR';

-- ---------------------------------------------------------------------------
-- Rank supervision / entry flags
-- ---------------------------------------------------------------------------

alter table public.personnel_ranks
  add column if not exists is_shift_supervisor boolean not null default false;

alter table public.personnel_ranks
  add column if not exists is_entry_rank boolean not null default false;

update public.personnel_ranks
set is_shift_supervisor = true
where name = 'Battalion Chief';

update public.personnel_ranks
set is_entry_rank = true
where name = 'Firefighter';

-- Replace literal Battalion Chief checks with catalog flags.
create or replace function public.is_battalion_chief_of(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles me
    join public.profiles target on target.id = target_profile_id
    join public.personnel_ranks r
      on r.client_id = me.client_id
     and r.name = me.rank
     and r.is_active
     and r.is_shift_supervisor
    where me.id = auth.uid()
      and me.shift is not null
      and target.shift is not null
      and me.shift = target.shift
      and me.id is distinct from target.id
      and me.client_id = target.client_id
  );
$$;

create or replace function public.has_shift_battalion_chief(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles target
    join public.profiles bc
      on bc.client_id = target.client_id
     and bc.shift is not null
     and target.shift is not null
     and bc.shift = target.shift
     and bc.id is distinct from target.id
    join public.personnel_ranks r
      on r.client_id = bc.client_id
     and r.name = bc.rank
     and r.is_active
     and r.is_shift_supervisor
    where target.id = target_profile_id
  );
$$;

-- Keep legacy function names for RLS policies; behavior is now flag-driven.
comment on function public.is_battalion_chief_of(uuid) is
  'True when the caller holds a shift-supervisor rank (legacy name) on the same shift as the target.';
comment on function public.has_shift_battalion_chief(uuid) is
  'True when the target has any active shift-supervisor on their shift.';

-- ---------------------------------------------------------------------------
-- Tenant-scope taskbook_types
-- ---------------------------------------------------------------------------

alter table public.taskbook_types
  add column if not exists client_id uuid references public.clients (id) on delete cascade;

-- Drop global name uniqueness before duplicating per client.
alter table public.taskbook_types
  drop constraint if exists taskbook_types_name_unique;

-- Assign the shared catalog to the primary fire client (KCFR / DEFAULT), else the earliest client.
do $$
declare
  primary_client uuid;
begin
  select id into primary_client
  from public.clients
  where id = 'a0000000-0000-4000-8000-000000000001'
     or code = 'KCFR'
  order by case when id = 'a0000000-0000-4000-8000-000000000001' then 0 else 1 end
  limit 1;

  if primary_client is null then
    select id into primary_client from public.clients order by created_at asc limit 1;
  end if;

  if primary_client is not null then
    update public.taskbook_types
    set client_id = primary_client
    where client_id is null;
  end if;
end;
$$;

-- Duplicate catalog + prerequisites for every other client.
do $$
declare
  primary_client uuid;
  other_client uuid;
  src record;
  new_type_id uuid;
begin
  select id into primary_client
  from public.clients
  where id = 'a0000000-0000-4000-8000-000000000001'
     or code = 'KCFR'
  order by case when id = 'a0000000-0000-4000-8000-000000000001' then 0 else 1 end
  limit 1;

  if primary_client is null then
    select id into primary_client from public.clients order by created_at asc limit 1;
  end if;

  if primary_client is null then
    return;
  end if;

  for other_client in
    select c.id from public.clients c where c.id is distinct from primary_client
  loop
    for src in
      select * from public.taskbook_types where client_id = primary_client
    loop
      if exists (
        select 1 from public.taskbook_types t
        where t.client_id = other_client and t.name = src.name
      ) then
        continue;
      end if;

      new_type_id := gen_random_uuid();
      insert into public.taskbook_types (
        id, client_id, created_at, updated_at, name, group_key, group_label,
        sort_order, is_active, auto_issued, requestable, notes, pdip_eligible, qualification_id
      ) values (
        new_type_id, other_client, src.created_at, now(), src.name, src.group_key, src.group_label,
        src.sort_order, src.is_active, src.auto_issued, src.requestable, src.notes,
        src.pdip_eligible, null
      );

      insert into public.taskbook_prerequisites (
        id, taskbook_type_id, code, label, sort_order, created_at
      )
      select
        gen_random_uuid(), new_type_id, p.code, p.label, p.sort_order, p.created_at
      from public.taskbook_prerequisites p
      where p.taskbook_type_id = src.id;
    end loop;
  end loop;
end;
$$;

-- Fail closed if somehow still null (no clients).
delete from public.taskbook_types where client_id is null;

alter table public.taskbook_types
  alter column client_id set not null;

alter table public.taskbook_types
  drop constraint if exists taskbook_types_client_name_unique;

alter table public.taskbook_types
  add constraint taskbook_types_client_name_unique unique (client_id, name);

create index if not exists taskbook_types_client_sort_idx
  on public.taskbook_types (client_id, sort_order, name);

drop trigger if exists set_client_id_default on public.taskbook_types;
create trigger set_client_id_default
  before insert on public.taskbook_types
  for each row
  execute function public.set_row_client_id();

drop policy if exists tenant_isolation on public.taskbook_types;
create policy tenant_isolation
  on public.taskbook_types
  as restrictive
  for all
  to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

-- Prerequisites inherit tenancy via parent type; tighten select to tenant types.
drop policy if exists "taskbook_prerequisites_select_authenticated" on public.taskbook_prerequisites;
drop policy if exists taskbook_prerequisites_select_authenticated on public.taskbook_prerequisites;
create policy taskbook_prerequisites_select_authenticated
  on public.taskbook_prerequisites for select
  to authenticated
  using (
    exists (
      select 1 from public.taskbook_types t
      where t.id = taskbook_type_id
        and t.client_id = public.current_client_id()
    )
  );

drop policy if exists "taskbook_prerequisites_insert_admin" on public.taskbook_prerequisites;
drop policy if exists taskbook_prerequisites_insert_admin on public.taskbook_prerequisites;
create policy taskbook_prerequisites_insert_admin
  on public.taskbook_prerequisites for insert
  to authenticated
  with check (
    public.is_admin()
    and exists (
      select 1 from public.taskbook_types t
      where t.id = taskbook_type_id
        and t.client_id = public.current_client_id()
    )
  );

drop policy if exists "taskbook_prerequisites_update_admin" on public.taskbook_prerequisites;
drop policy if exists taskbook_prerequisites_update_admin on public.taskbook_prerequisites;
create policy taskbook_prerequisites_update_admin
  on public.taskbook_prerequisites for update
  to authenticated
  using (
    public.is_admin()
    and exists (
      select 1 from public.taskbook_types t
      where t.id = taskbook_type_id
        and t.client_id = public.current_client_id()
    )
  )
  with check (
    public.is_admin()
    and exists (
      select 1 from public.taskbook_types t
      where t.id = taskbook_type_id
        and t.client_id = public.current_client_id()
    )
  );

drop policy if exists "taskbook_prerequisites_delete_admin" on public.taskbook_prerequisites;
drop policy if exists taskbook_prerequisites_delete_admin on public.taskbook_prerequisites;
create policy taskbook_prerequisites_delete_admin
  on public.taskbook_prerequisites for delete
  to authenticated
  using (
    public.is_admin()
    and exists (
      select 1 from public.taskbook_types t
      where t.id = taskbook_type_id
        and t.client_id = public.current_client_id()
    )
  );

-- ---------------------------------------------------------------------------
-- Seed helpers by org profile
-- ---------------------------------------------------------------------------

create or replace function public.seed_client_ranks(p_client_id uuid, p_org_profile text default 'fire_career')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() is distinct from 'service_role' and not public.is_platform_admin() then
    raise exception 'Only platform admins can seed client ranks';
  end if;

  if exists (select 1 from public.personnel_ranks where client_id = p_client_id) then
    return;
  end if;

  if p_org_profile = 'sar_volunteer' then
    insert into public.personnel_ranks (
      client_id, name, sort_order, has_title, title_only, no_probation,
      swing_up_eligible, is_shift_supervisor, is_entry_rank
    ) values
      (p_client_id, 'Member', 1, false, false, false, false, false, true),
      (p_client_id, 'Field Team Leader', 2, false, false, true, false, false, false),
      (p_client_id, 'Operations Lead', 3, false, false, true, false, true, false),
      (p_client_id, 'Incident Commander', 4, false, false, true, false, true, false),
      (p_client_id, 'Support', 5, true, true, true, false, false, false);
  else
    insert into public.personnel_ranks (
      client_id, name, sort_order, has_title, title_only, no_probation,
      swing_up_eligible, is_shift_supervisor, is_entry_rank
    ) values
      (p_client_id, 'Firefighter', 1, false, false, false, false, false, true),
      (p_client_id, 'Engineer', 2, false, false, false, true, false, false),
      (p_client_id, 'Captain', 3, false, false, false, true, false, false),
      (p_client_id, 'Battalion Chief', 4, false, false, false, true, true, false),
      (p_client_id, 'Assistant Chief', 5, true, false, true, false, false, false),
      (p_client_id, 'Division Chief', 6, true, false, true, false, false, false),
      (p_client_id, 'Fire Chief', 7, false, false, true, false, false, false),
      (p_client_id, 'Administration', 8, true, true, true, false, false, false);
  end if;
end;
$$;

create or replace function public.seed_client_taskbook_pack(p_client_id uuid, p_org_profile text default 'fire_career')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() is distinct from 'service_role' and not public.is_platform_admin() then
    raise exception 'Only platform admins can seed taskbook packs';
  end if;

  if exists (select 1 from public.taskbook_types where client_id = p_client_id) then
    return;
  end if;

  if p_org_profile = 'sar_volunteer' then
    insert into public.taskbook_types (
      client_id, name, group_key, group_label, sort_order, is_active, auto_issued, requestable, notes
    ) values
      (p_client_id, 'SAR Member', 'rank', 'Role', 1, true, true, false, 'Core volunteer onboarding taskbook'),
      (p_client_id, 'Field Team Leader', 'rank', 'Role', 2, true, false, true, ''),
      (p_client_id, 'SARTECH II', 'specialty', 'Specialty', 3, true, false, true, ''),
      (p_client_id, 'SARTECH I', 'specialty', 'Specialty', 4, true, false, true, ''),
      (p_client_id, 'Rope Rescue', 'specialty', 'Specialty', 5, true, false, true, ''),
      (p_client_id, 'Swiftwater', 'specialty', 'Specialty', 6, true, false, true, ''),
      (p_client_id, 'K9 Handler', 'specialty', 'Specialty', 7, true, false, true, ''),
      (p_client_id, 'UAS Operator', 'specialty', 'Specialty', 8, true, false, true, '');
  else
    insert into public.taskbook_types (
      client_id, name, group_key, group_label, sort_order, is_active, auto_issued, requestable, notes
    ) values
      (p_client_id, 'Firefighter', 'rank', 'Rank', 1, true, true, false, ''),
      (p_client_id, 'Engineer', 'rank', 'Rank', 2, true, false, true, ''),
      (p_client_id, 'Captain', 'rank', 'Rank', 3, true, false, true, ''),
      (p_client_id, 'Battalion Chief', 'rank', 'Rank', 4, true, false, true, '');
  end if;
end;
$$;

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
      when c.module_key in ('access_pdip', 'access_signage', 'access_station_supplies', 'access_callouts') then false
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

  -- SAR profile: turn off career-fire modules; enable callouts when present.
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
  ic_id uuid;
begin
  if auth.role() is distinct from 'service_role' and not public.is_platform_admin() then
    raise exception 'Only platform admins can seed client permissions';
  end if;

  select org_profile into v_profile from public.clients where id = p_client_id;
  v_profile := coalesce(v_profile, 'fire_career');

  perform public.seed_client_modules(p_client_id);
  perform public.seed_client_ranks(p_client_id, v_profile);
  perform public.seed_client_taskbook_pack(p_client_id, v_profile);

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

revoke all on function public.seed_client_ranks(uuid, text) from public;
revoke all on function public.seed_client_taskbook_pack(uuid, text) from public;
grant execute on function public.seed_client_ranks(uuid, text) to service_role;
grant execute on function public.seed_client_taskbook_pack(uuid, text) to service_role;
