-- Gate programs behind an issued (active) taskbook of a linked type.
-- On issue/approve/auto-issue, app enrolls the member into linked published programs.

alter table public.programs
  add column if not exists taskbook_type_id uuid references public.taskbook_types (id) on delete set null;

create index if not exists programs_taskbook_type_id_idx
  on public.programs (taskbook_type_id)
  where taskbook_type_id is not null;

comment on column public.programs.taskbook_type_id is
  'When set, this program is locked until the viewer has an active personnel_taskbooks row for that type; issue/approve auto-enrolls.';

-- True when the current user has an active taskbook matching the catalog type (by name + client).
create or replace function public.has_active_taskbook_for_type(p_taskbook_type_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.taskbook_types tt
    join public.personnel_taskbooks pt
      on pt.rank = tt.name
     and pt.client_id = tt.client_id
    where tt.id = p_taskbook_type_id
      and pt.profile_id = (select auth.uid())
      and pt.status = 'active'
  );
$$;

revoke all on function public.has_active_taskbook_for_type(uuid) from public;
grant execute on function public.has_active_taskbook_for_type(uuid) to authenticated, service_role;

-- Programs without a taskbook link are always "unlocked" for access checks.
create or replace function public.program_taskbook_unlocked(p_taskbook_type_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_taskbook_type_id is null
    or public.has_active_taskbook_for_type(p_taskbook_type_id);
$$;

revoke all on function public.program_taskbook_unlocked(uuid) from public;
grant execute on function public.program_taskbook_unlocked(uuid) to authenticated, service_role;

-- Require an active taskbook when the program is linked to a type.
-- Creator/admin still bypass for authoring.
create or replace function public.can_access_module(p_module_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.program_modules pm
    join public.programs p on p.id = pm.program_id
    where pm.module_id = p_module_id
      and (
        p.created_by = (select auth.uid())
        or public.is_admin()
        or (
          p.status = 'published'
          and public.program_taskbook_unlocked(p.taskbook_type_id)
          and (
            public.has_capability('browse_program_catalog')
            or public.is_enrolled_in_module(p_module_id)
          )
        )
      )
  );
$$;

-- KCFR reference: Firefighter Taskbook program requires Firefighter taskbook.
update public.programs p
set taskbook_type_id = tt.id
from public.taskbook_types tt
where p.title = 'Firefighter Taskbook'
  and tt.name = 'Firefighter'
  and p.client_id = tt.client_id
  and p.taskbook_type_id is null;
