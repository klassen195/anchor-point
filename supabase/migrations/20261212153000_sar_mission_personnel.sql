-- SAR Phase 4: mission personnel check-in, hours, mileage; link callouts to incidents.

alter table public.incidents
  add column if not exists mission_kind text;

alter table public.incidents
  drop constraint if exists incidents_mission_kind_check;

alter table public.incidents
  add constraint incidents_mission_kind_check check (
    mission_kind is null
    or mission_kind in (
      'missing_person',
      'overdue_hiker',
      'evidence_search',
      'recovery',
      'welfare_check',
      'training',
      'other'
    )
  );

alter table public.incidents
  add column if not exists subject_summary text not null default '';

create table if not exists public.incident_personnel (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  incident_id uuid not null references public.incidents (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  callout_recipient_id uuid references public.callout_recipients (id) on delete set null,
  team_id uuid references public.teams (id) on delete set null,
  role text not null default 'field',
  status text not null default 'assigned',
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  eta_minutes integer,
  hours numeric(6,2),
  mileage numeric(8,1),
  notes text not null default '',
  constraint incident_personnel_unique unique (incident_id, profile_id),
  constraint incident_personnel_role_check check (
    role in ('field', 'ftl', 'ops', 'ic', 'support', 'other')
  ),
  constraint incident_personnel_status_check check (
    status in ('assigned', 'en_route', 'on_scene', 'released', 'cancelled')
  )
);

create index if not exists incident_personnel_incident_idx
  on public.incident_personnel (incident_id, status);
create index if not exists incident_personnel_profile_idx
  on public.incident_personnel (profile_id);

create or replace function public.set_incident_personnel_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists incident_personnel_updated_at on public.incident_personnel;
create trigger incident_personnel_updated_at
  before update on public.incident_personnel
  for each row execute function public.set_incident_personnel_updated_at();

drop trigger if exists set_client_id_default on public.incident_personnel;
create trigger set_client_id_default
  before insert on public.incident_personnel
  for each row execute function public.set_row_client_id();

alter table public.incident_personnel enable row level security;

drop policy if exists tenant_isolation on public.incident_personnel;
create policy tenant_isolation on public.incident_personnel
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

create policy incident_personnel_select on public.incident_personnel
  for select to authenticated
  using (
    public.is_admin()
    or public.has_capability('manage_incidents')
    or profile_id = auth.uid()
  );

create policy incident_personnel_insert on public.incident_personnel
  for insert to authenticated
  with check (public.is_admin() or public.has_capability('manage_incidents'));

create policy incident_personnel_update on public.incident_personnel
  for update to authenticated
  using (public.is_admin() or public.has_capability('manage_incidents'))
  with check (public.is_admin() or public.has_capability('manage_incidents'));

create policy incident_personnel_delete on public.incident_personnel
  for delete to authenticated
  using (public.is_admin() or public.has_capability('manage_incidents'));

grant select, insert, update, delete on public.incident_personnel to authenticated;

-- Helper: promote responding callout recipients onto an incident roster.
create or replace function public.promote_callout_to_incident(
  p_callout_id uuid,
  p_incident_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_count integer := 0;
begin
  if auth.role() is distinct from 'service_role'
     and not public.is_admin()
     and not public.has_capability('manage_callouts')
     and not public.has_capability('manage_incidents') then
    raise exception 'Not allowed to promote callout to incident';
  end if;

  update public.callouts
  set incident_id = p_incident_id
  where id = p_callout_id
    and client_id = public.current_client_id();

  insert into public.incident_personnel (
    client_id, incident_id, profile_id, callout_recipient_id, status, eta_minutes, role
  )
  select
    r.client_id,
    p_incident_id,
    r.profile_id,
    r.id,
    case when r.response_status = 'responding' then 'en_route' else 'assigned' end,
    r.eta_minutes,
    'field'
  from public.callout_recipients r
  where r.callout_id = p_callout_id
    and r.response_status in ('responding', 'acknowledged')
    and r.client_id = public.current_client_id()
  on conflict (incident_id, profile_id) do update
    set callout_recipient_id = excluded.callout_recipient_id,
        eta_minutes = coalesce(excluded.eta_minutes, public.incident_personnel.eta_minutes),
        status = excluded.status,
        updated_at = now();

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

revoke all on function public.promote_callout_to_incident(uuid, uuid) from public;
grant execute on function public.promote_callout_to_incident(uuid, uuid) to authenticated;
grant execute on function public.promote_callout_to_incident(uuid, uuid) to service_role;
