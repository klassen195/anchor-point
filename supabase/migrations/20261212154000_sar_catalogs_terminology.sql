-- SAR Phase 5: per-client incident type / unit kind catalogs; mutual-aid prep column.

create table if not exists public.incident_type_catalog (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  key text not null,
  label text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  constraint incident_type_catalog_client_key_unique unique (client_id, key),
  constraint incident_type_catalog_key_not_blank check (length(trim(key)) > 0),
  constraint incident_type_catalog_label_not_blank check (length(trim(label)) > 0)
);

create table if not exists public.incident_unit_kind_catalog (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  key text not null,
  label text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  marker_bg text not null default 'bg-zinc-600',
  marker_border text not null default 'border-zinc-800',
  constraint incident_unit_kind_catalog_client_key_unique unique (client_id, key),
  constraint incident_unit_kind_catalog_key_not_blank check (length(trim(key)) > 0),
  constraint incident_unit_kind_catalog_label_not_blank check (length(trim(label)) > 0)
);

create index if not exists incident_type_catalog_client_sort_idx
  on public.incident_type_catalog (client_id, sort_order, label);
create index if not exists incident_unit_kind_catalog_client_sort_idx
  on public.incident_unit_kind_catalog (client_id, sort_order, label);

create or replace function public.set_catalog_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists incident_type_catalog_updated_at on public.incident_type_catalog;
create trigger incident_type_catalog_updated_at
  before update on public.incident_type_catalog
  for each row execute function public.set_catalog_updated_at();

drop trigger if exists incident_unit_kind_catalog_updated_at on public.incident_unit_kind_catalog;
create trigger incident_unit_kind_catalog_updated_at
  before update on public.incident_unit_kind_catalog
  for each row execute function public.set_catalog_updated_at();

drop trigger if exists set_client_id_default on public.incident_type_catalog;
create trigger set_client_id_default
  before insert on public.incident_type_catalog
  for each row execute function public.set_row_client_id();

drop trigger if exists set_client_id_default on public.incident_unit_kind_catalog;
create trigger set_client_id_default
  before insert on public.incident_unit_kind_catalog
  for each row execute function public.set_row_client_id();

alter table public.incident_type_catalog enable row level security;
alter table public.incident_unit_kind_catalog enable row level security;

drop policy if exists tenant_isolation on public.incident_type_catalog;
create policy tenant_isolation on public.incident_type_catalog
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists tenant_isolation on public.incident_unit_kind_catalog;
create policy tenant_isolation on public.incident_unit_kind_catalog
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

create policy incident_type_catalog_select on public.incident_type_catalog
  for select to authenticated using (true);
create policy incident_type_catalog_write on public.incident_type_catalog
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy incident_unit_kind_catalog_select on public.incident_unit_kind_catalog
  for select to authenticated using (true);
create policy incident_unit_kind_catalog_write on public.incident_unit_kind_catalog
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select, insert, update, delete on public.incident_type_catalog to authenticated;
grant select, insert, update, delete on public.incident_unit_kind_catalog to authenticated;

-- Mutual-aid prep: optional external org label on callouts (same-tenant for now).
alter table public.callouts
  add column if not exists mutual_aid_note text not null default '';

create or replace function public.seed_client_incident_catalogs(
  p_client_id uuid,
  p_org_profile text default 'fire_career'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Allow migration / service_role / platform admin. auth.role() is null in many DDL contexts.
  if auth.role() is not null
     and auth.role() is distinct from 'service_role'
     and not public.is_platform_admin() then
    raise exception 'Only platform admins can seed incident catalogs';
  end if;

  if not exists (select 1 from public.incident_type_catalog where client_id = p_client_id) then
    if p_org_profile = 'sar_volunteer' then
      insert into public.incident_type_catalog (client_id, key, label, sort_order) values
        (p_client_id, 'missing_person', 'Missing person', 1),
        (p_client_id, 'overdue_hiker', 'Overdue hiker', 2),
        (p_client_id, 'evidence_search', 'Evidence search', 3),
        (p_client_id, 'recovery', 'Recovery', 4),
        (p_client_id, 'welfare_check', 'Welfare check', 5),
        (p_client_id, 'training', 'Training', 6),
        (p_client_id, 'other', 'Other', 7);
    else
      insert into public.incident_type_catalog (client_id, key, label, sort_order) values
        (p_client_id, 'structure_fire', 'Structure fire', 1),
        (p_client_id, 'wildland', 'Wildland', 2),
        (p_client_id, 'ems', 'EMS', 3),
        (p_client_id, 'hazmat', 'Hazmat', 4),
        (p_client_id, 'tech_rescue', 'Tech rescue', 5),
        (p_client_id, 'mci', 'MCI', 6),
        (p_client_id, 'other', 'Other', 7);
    end if;
  end if;

  if not exists (select 1 from public.incident_unit_kind_catalog where client_id = p_client_id) then
    if p_org_profile = 'sar_volunteer' then
      insert into public.incident_unit_kind_catalog (
        client_id, key, label, sort_order, marker_bg, marker_border
      ) values
        (p_client_id, 'ground', 'Ground team', 1, 'bg-emerald-600', 'border-emerald-900'),
        (p_client_id, 'k9', 'K9', 2, 'bg-amber-500', 'border-amber-800'),
        (p_client_id, 'utv', 'UTV', 3, 'bg-teal-600', 'border-teal-900'),
        (p_client_id, 'boat', 'Boat', 4, 'bg-sky-600', 'border-sky-900'),
        (p_client_id, 'uas', 'UAS / drone', 5, 'bg-violet-700', 'border-violet-950'),
        (p_client_id, 'command', 'Command', 6, 'bg-zinc-700', 'border-zinc-900'),
        (p_client_id, 'helicopter', 'Helicopter', 7, 'bg-rose-500', 'border-rose-800');
    else
      insert into public.incident_unit_kind_catalog (
        client_id, key, label, sort_order, marker_bg, marker_border
      ) values
        (p_client_id, 'engine', 'Engine', 1, 'bg-red-600', 'border-red-900'),
        (p_client_id, 'ladder', 'Ladder', 2, 'bg-amber-500', 'border-amber-800'),
        (p_client_id, 'brush', 'Brush', 3, 'bg-emerald-600', 'border-emerald-900'),
        (p_client_id, 'tender', 'Tender', 4, 'bg-sky-600', 'border-sky-900'),
        (p_client_id, 'medic', 'Medic', 5, 'bg-rose-500', 'border-rose-800'),
        (p_client_id, 'command', 'Command', 6, 'bg-violet-700', 'border-violet-950'),
        (p_client_id, 'utv', 'UTV', 7, 'bg-teal-600', 'border-teal-900');
    end if;
  end if;
end;
$$;

-- Backfill catalogs for existing clients.
do $$
declare
  r record;
begin
  for r in select id, org_profile from public.clients
  loop
    perform public.seed_client_incident_catalogs(r.id, coalesce(r.org_profile, 'fire_career'));
  end loop;
end;
$$;

-- Hook into permission defaults seed.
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

revoke all on function public.seed_client_incident_catalogs(uuid, text) from public;
grant execute on function public.seed_client_incident_catalogs(uuid, text) to service_role;
