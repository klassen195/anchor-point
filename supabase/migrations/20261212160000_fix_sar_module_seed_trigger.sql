-- Fix SAR client onboarding: seed_client_modules was UPDATEing enabled under
-- service_role, which tripped client_modules_prevent_enabled_change.

create or replace function public.client_modules_prevent_enabled_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
    and new.enabled is distinct from old.enabled
    and auth.role() is distinct from 'service_role'
    and not public.is_platform_admin()
  then
    raise exception 'Only platform admins can enable or disable client modules';
  end if;
  return new;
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

  -- Insert with the correct enabled flags for the org profile (no follow-up UPDATEs).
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
