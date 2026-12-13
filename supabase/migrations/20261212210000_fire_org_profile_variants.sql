-- Add Fire (combination) and Fire (volunteer) org profiles.
-- Volunteer fire disables platoon shift modules by default (like SAR).

alter table public.clients
  drop constraint if exists clients_org_profile_check;

alter table public.clients
  add constraint clients_org_profile_check check (
    org_profile in (
      'fire_career',
      'fire_combination',
      'fire_volunteer',
      'sar_volunteer'
    )
  );

create or replace function public.seed_client_modules(p_client_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile text;
  v_no_shifts boolean;
begin
  if auth.role() is not null
     and auth.role() is distinct from 'service_role'
     and not public.is_platform_admin() then
    raise exception 'Only platform admins can seed client modules';
  end if;

  select org_profile into v_profile from public.clients where id = p_client_id;
  v_profile := coalesce(v_profile, 'fire_career');
  v_no_shifts := v_profile in ('sar_volunteer', 'fire_volunteer');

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
          'access_station_supplies',
          'approval_tracker'
        ) then false
      when v_profile = 'fire_volunteer'
        and c.module_key in (
          'access_shift_exchange',
          'access_shift_plan',
          'access_pdip',
          'access_signage',
          'access_station_supplies',
          'approval_tracker'
        ) then false
      when c.module_key in (
        'access_pdip',
        'access_signage',
        'access_station_supplies',
        'approval_tracker'
      ) then false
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
      case when v_no_shifts then false else true end, 1
    ),
    (
      p_client_id, 'access_shift_plan',
      case when v_no_shifts then false else true end, 2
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
    (p_client_id, 'approval_tracker', false, 10),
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
      (p_client_id, 'Operations Lead', 3, false, false, true, false, false, false),
      (p_client_id, 'Incident Commander', 4, false, false, true, false, false, false),
      (p_client_id, 'Support', 5, true, true, true, false, false, false);
  elsif p_org_profile = 'fire_volunteer' then
    -- Volunteer fire: fire ranks without platoon shift / swing-up flags.
    insert into public.personnel_ranks (
      client_id, name, sort_order, has_title, title_only, no_probation,
      swing_up_eligible, is_shift_supervisor, is_entry_rank
    ) values
      (p_client_id, 'Firefighter', 1, false, false, false, false, false, true),
      (p_client_id, 'Engineer', 2, false, false, false, false, false, false),
      (p_client_id, 'Captain', 3, false, false, false, false, false, false),
      (p_client_id, 'Assistant Chief', 4, true, false, true, false, false, false),
      (p_client_id, 'Fire Chief', 5, false, false, true, false, false, false),
      (p_client_id, 'Administration', 6, true, true, true, false, false, false);
  else
    -- fire_career and fire_combination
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
