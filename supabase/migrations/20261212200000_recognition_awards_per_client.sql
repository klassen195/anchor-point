-- Per-client recognition awards catalog (replaces hardcoded Ribbon Program list).
-- New clients start with an empty catalog; existing grants are remapped for clients that have them.

create table if not exists public.recognition_awards (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null,
  section text not null default 'service',
  sort_order integer not null default 0,
  ribbon_src text,
  is_active boolean not null default true,
  notes text not null default '',
  constraint recognition_awards_client_name_unique unique (client_id, name),
  constraint recognition_awards_name_not_blank check (length(trim(name)) > 0),
  constraint recognition_awards_section_valid check (
    section in ('service', 'administrative', 'education', 'special_groups')
  )
);

create index if not exists recognition_awards_client_sort_idx
  on public.recognition_awards (client_id, sort_order, name);
create index if not exists recognition_awards_client_active_idx
  on public.recognition_awards (client_id, is_active);

create or replace function public.set_recognition_awards_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists recognition_awards_updated_at on public.recognition_awards;
create trigger recognition_awards_updated_at
  before update on public.recognition_awards
  for each row
  execute function public.set_recognition_awards_updated_at();

drop trigger if exists set_client_id_default on public.recognition_awards;
create trigger set_client_id_default
  before insert on public.recognition_awards
  for each row
  execute function public.set_row_client_id();

alter table public.recognition_awards enable row level security;

drop policy if exists tenant_isolation on public.recognition_awards;
create policy tenant_isolation
  on public.recognition_awards
  as restrictive
  for all
  to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists "recognition_awards_select_authenticated" on public.recognition_awards;
create policy "recognition_awards_select_authenticated"
  on public.recognition_awards for select
  to authenticated
  using (true);

drop policy if exists "recognition_awards_insert_admin" on public.recognition_awards;
create policy "recognition_awards_insert_admin"
  on public.recognition_awards for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "recognition_awards_update_admin" on public.recognition_awards;
create policy "recognition_awards_update_admin"
  on public.recognition_awards for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "recognition_awards_delete_admin" on public.recognition_awards;
create policy "recognition_awards_delete_admin"
  on public.recognition_awards for delete
  to authenticated
  using (public.is_admin());

comment on table public.recognition_awards is
  'Per-client recognition/ribbon awards catalog. New clients start empty; admins define awards.';

-- Seed the prior hardcoded Ribbon Program catalog only for clients that already
-- have recognition grants (preserves existing personnel files). New orgs stay empty.
insert into public.recognition_awards (
  client_id,
  name,
  section,
  sort_order,
  ribbon_src
)
select
  c.client_id,
  seed.name,
  seed.section,
  seed.sort_order,
  seed.ribbon_src
from (
  select distinct client_id
  from public.personnel_recognitions
) c
cross join (
  values
    ('distinguished_service', 'service', 'Distinguished Service Ribbon', 4, '/ribbons/distinguished_service.png'),
    ('meritorious_service', 'service', 'Meritorious Service Ribbon', 5, '/ribbons/meritorious_service.png'),
    ('meritorious_unit_citation', 'service', 'Meritorious Unit Citation Ribbon', 6, '/ribbons/meritorious_unit_citation.png'),
    ('ems_life_saving', 'service', 'EMS Life Saving Intervention Ribbon', 7, '/ribbons/ems_life_saving.png'),
    ('dedication_and_devotion', 'administrative', 'Dedication and Devotion Ribbon', 8, '/ribbons/dedication_and_devotion.png'),
    ('commissioners_award', 'administrative', 'Commissioners'' Award Ribbon', 9, '/ribbons/commissioners_award.png'),
    ('executive_fire_officer', 'education', 'Executive Fire Officer Ribbon', 10, '/ribbons/executive_fire_officer.png'),
    ('cpse_designation', 'education', 'Center for Public Safety Excellence (CPSE) Designation Ribbon', 11, '/ribbons/cpse_designation.svg'),
    ('higher_education_degree', 'education', 'Higher Education Degree Ribbon', 12, '/ribbons/higher_education_degree.png'),
    ('paramedic_service', 'education', 'Paramedic Service Ribbon', 13, '/ribbons/paramedic_service.png'),
    ('certified_fire_marshal', 'education', 'Certified Fire Marshal Ribbon', 14, '/ribbons/certified_fire_marshal.png'),
    ('honor_guard', 'special_groups', 'Honor Guard Ribbon', 15, '/ribbons/honor_guard.png'),
    ('hazmat_team', 'special_groups', 'Hazardous Materials Team Member Ribbon', 16, '/ribbons/hazmat_team.png'),
    ('rescue_technician', 'special_groups', 'Rescue Technician Ribbon', 17, '/ribbons/rescue_technician.png')
) as seed(legacy_key, section, name, sort_order, ribbon_src)
on conflict (client_id, name) do nothing;

-- Remap personnel_recognitions.award_id from legacy text keys to catalog UUIDs.
alter table public.personnel_recognitions
  add column if not exists award_catalog_id uuid;

update public.personnel_recognitions pr
set award_catalog_id = ra.id
from public.recognition_awards ra
join (
  values
    ('distinguished_service', 'Distinguished Service Ribbon'),
    ('meritorious_service', 'Meritorious Service Ribbon'),
    ('meritorious_unit_citation', 'Meritorious Unit Citation Ribbon'),
    ('ems_life_saving', 'EMS Life Saving Intervention Ribbon'),
    ('dedication_and_devotion', 'Dedication and Devotion Ribbon'),
    ('commissioners_award', 'Commissioners'' Award Ribbon'),
    ('executive_fire_officer', 'Executive Fire Officer Ribbon'),
    ('cpse_designation', 'Center for Public Safety Excellence (CPSE) Designation Ribbon'),
    ('higher_education_degree', 'Higher Education Degree Ribbon'),
    ('paramedic_service', 'Paramedic Service Ribbon'),
    ('certified_fire_marshal', 'Certified Fire Marshal Ribbon'),
    ('honor_guard', 'Honor Guard Ribbon'),
    ('hazmat_team', 'Hazardous Materials Team Member Ribbon'),
    ('rescue_technician', 'Rescue Technician Ribbon')
) as map(legacy_key, name) on map.name = ra.name
where pr.client_id = ra.client_id
  and pr.award_id = map.legacy_key
  and pr.award_catalog_id is null;

alter table public.personnel_recognitions
  drop constraint if exists personnel_recognitions_award_valid;

alter table public.personnel_recognitions
  drop column if exists award_id;

alter table public.personnel_recognitions
  rename column award_catalog_id to award_id;

alter table public.personnel_recognitions
  alter column award_id set not null;

alter table public.personnel_recognitions
  drop constraint if exists personnel_recognitions_award_id_fkey;
alter table public.personnel_recognitions
  add constraint personnel_recognitions_award_id_fkey
  foreign key (award_id) references public.recognition_awards (id)
  on delete restrict;

create index if not exists personnel_recognitions_award_id_idx
  on public.personnel_recognitions (award_id);
