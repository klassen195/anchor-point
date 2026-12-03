-- view_org_chart: department org chart under Personnel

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
      'view_org_chart'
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
      'view_org_chart'
    )
  );

insert into public.permission_level_capabilities (client_id, permission_level_id, capability, enabled)
select pl.client_id, pl.id, 'view_org_chart', true
from public.permission_levels pl
on conflict (permission_level_id, capability) do nothing;

insert into public.capability_display_order (client_id, capability, sort_order, group_name, label)
select c.id, 'view_org_chart', 36, 'Administration', 'View org chart'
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
    'access_pdip', 'access_signage', 'access_station_supplies', 'view_org_chart'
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
    'verify_personnel_languages', 'edit_own_personnel', 'view_rope_inventory', 'manage_rope_inventory',
    'view_org_chart'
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
    ('edit_own_personnel', 35, 'Administration', 'Edit own personnel file'),
    ('view_org_chart', 36, 'Administration', 'View org chart')
  ) as item(capability, sort_order, group_name, label)
  on conflict (client_id, capability) do nothing;

  return new;
end;
$$;
