-- Allow seed helpers when auth.role() is null (SQL editor / migration contexts).
-- service_role and platform admins remain allowed; authenticated non-admins stay blocked.

create or replace function public.seed_client_modules(p_client_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile text;
begin
  if auth.role() is not null
     and auth.role() is distinct from 'service_role'
     and not public.is_platform_admin() then
    raise exception 'Only platform admins can seed client modules';
  end if;

  select org_profile into v_profile from public.clients where id = p_client_id;
  v_profile := coalesce(v_profile, 'fire_career');

  insert into public.client_modules (client_id, module_key, enabled, sort_order)
  select
    p_client_id,
    c.module_key,
    case
      when v_profile = 'sar_volunteer'
        and c.module_key in (
          'access_shift_exchange',
          'access_shift_plan',
          'view_fleet',
          'access_pdip',
          'access_signage',
          'access_station_supplies'
        ) then false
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
    (
      p_client_id, 'access_shift_exchange',
      case when v_profile = 'sar_volunteer' then false else true end, 1
    ),
    (
      p_client_id, 'access_shift_plan',
      case when v_profile = 'sar_volunteer' then false else true end, 2
    ),
    (p_client_id, 'access_professional_services', true, 3),
    (p_client_id, 'access_programs', true, 4),
    (p_client_id, 'access_assets', true, 5),
    (
      p_client_id, 'view_fleet',
      case when v_profile = 'sar_volunteer' then false else true end, 6
    ),
    (p_client_id, 'manage_incidents', true, 7),
    (p_client_id, 'access_personnel', true, 8),
    (p_client_id, 'document_training', true, 9),
    (p_client_id, 'approval_tracker', true, 10),
    (p_client_id, 'author_training', true, 11),
    (p_client_id, 'access_reports', true, 12),
    (p_client_id, 'access_pdip', false, 13),
    (p_client_id, 'access_signage', false, 14),
    (p_client_id, 'access_station_supplies', false, 15),
    (
      p_client_id, 'access_callouts',
      case when v_profile = 'sar_volunteer' then true else false end, 16
    )
  on conflict (client_id, module_key) do nothing;
end;
$$;

create or replace function public.seed_client_ranks(p_client_id uuid, p_org_profile text default 'fire_career')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() is not null
     and auth.role() is distinct from 'service_role'
     and not public.is_platform_admin() then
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
  if auth.role() is not null
     and auth.role() is distinct from 'service_role'
     and not public.is_platform_admin() then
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

create or replace function public.seed_client_teams(p_client_id uuid, p_org_profile text default 'fire_career')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() is not null
     and auth.role() is distinct from 'service_role'
     and not public.is_platform_admin() then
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

create or replace function public.seed_client_permission_defaults(p_client_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile text;
  firefighter_id uuid;
  captain_id uuid;
  member_id uuid;
  ftl_id uuid;
begin
  if auth.role() is not null
     and auth.role() is distinct from 'service_role'
     and not public.is_platform_admin() then
    raise exception 'Only platform admins can seed client permissions';
  end if;

  select org_profile into v_profile from public.clients where id = p_client_id;
  v_profile := coalesce(v_profile, 'fire_career');

  perform public.seed_client_modules(p_client_id);
  perform public.seed_client_ranks(p_client_id, v_profile);
  perform public.seed_client_taskbook_pack(p_client_id, v_profile);
  perform public.seed_client_teams(p_client_id, v_profile);
  perform public.seed_client_incident_catalogs(p_client_id, v_profile);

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
      ('edit_own_personnel'),
      ('access_callouts')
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
      ('author_training'),
      ('access_callouts'),
      ('manage_callouts')
    ) as c(capability)
    on conflict do nothing;
  else
    insert into public.permission_levels (client_id, name, sort_order, is_default)
    values
      (p_client_id, 'Recruit', 1, false),
      (p_client_id, 'Firefighter', 2, true),
      (p_client_id, 'Captain', 3, false);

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
