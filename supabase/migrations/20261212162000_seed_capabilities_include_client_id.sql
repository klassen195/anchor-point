-- permission_level_capabilities requires client_id when current_client_id() is null
-- (service_role / SQL editor). Include it explicitly in seed inserts.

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

    insert into public.permission_level_capabilities (client_id, permission_level_id, capability, enabled)
    select p_client_id, member_id, c.capability, true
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

    insert into public.permission_level_capabilities (client_id, permission_level_id, capability, enabled)
    select p_client_id, ftl_id, c.capability, true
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

    insert into public.permission_level_capabilities (client_id, permission_level_id, capability, enabled)
    select p_client_id, firefighter_id, c.capability, true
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

    insert into public.permission_level_capabilities (client_id, permission_level_id, capability, enabled)
    select p_client_id, captain_id, c.capability, true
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
