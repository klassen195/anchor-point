-- Mentors: assigned like supervisors; can view mentee Programs progress and
-- use the supervisor dashboard for assigned mentees.

alter table public.profiles
  add column if not exists mentor_id uuid references public.profiles (id) on delete set null;

create index if not exists profiles_mentor_id_idx
  on public.profiles (mentor_id);

create or replace function public.is_mentor_of(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = target_profile_id
      and p.mentor_id = auth.uid()
  );
$$;

-- Also used so supervisors/BCs can read Programs progress on person files.
create or replace function public.is_supervisor_of(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = target_profile_id
      and p.supervisor_id = auth.uid()
  )
  or public.is_battalion_chief_of(target_profile_id);
$$;

-- Keep mentor_id admin-only like supervisor_id.
create or replace function public.profiles_guard_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if new.is_platform_operator is distinct from old.is_platform_operator
     or new.platform_operator_eligible is distinct from old.platform_operator_eligible then
    if not public.is_platform_admin() then
      raise exception 'Only a platform operator can change platform operator access.';
    end if;
  end if;

  if new.is_admin is distinct from old.is_admin
     or new.is_active is distinct from old.is_active then
    if not public.is_admin() then
      raise exception 'Only an administrator can change admin or active status.';
    end if;
  end if;

  if not public.is_admin() then
    if new.rank is distinct from old.rank
       or new.job_title is distinct from old.job_title
       or new.swing_up is distinct from old.swing_up
       or new.rank_promoted_on is distinct from old.rank_promoted_on
       or new.employee_number is distinct from old.employee_number
       or new.department is distinct from old.department
       or new.hire_date is distinct from old.hire_date
       or new.shift is distinct from old.shift
       or new.primary_location_id is distinct from old.primary_location_id
       or new.supervisor_id is distinct from old.supervisor_id
       or new.mentor_id is distinct from old.mentor_id
       or new.ems_cleared_level_id is distinct from old.ems_cleared_level_id
       or new.email is distinct from old.email
       or new.client_id is distinct from old.client_id then
      raise exception 'Only an administrator can change organization profile fields.';
    end if;
  end if;

  return new;
end;
$$;

-- Dashboard data for mentees
drop policy if exists "personnel_private_select" on public.personnel_private;
create policy "personnel_private_select"
  on public.personnel_private for select
  to authenticated
  using (
    profile_id = auth.uid()
    or public.is_admin()
    or public.is_supervisor_of(personnel_private.profile_id)
    or public.is_mentor_of(personnel_private.profile_id)
  );

drop policy if exists "personnel_qualifications_select" on public.personnel_qualifications;
create policy "personnel_qualifications_select"
  on public.personnel_qualifications for select
  to authenticated
  using (
    profile_id = auth.uid()
    or public.is_admin()
    or public.has_capability('document_training')
    or public.is_supervisor_of(personnel_qualifications.profile_id)
    or public.is_mentor_of(personnel_qualifications.profile_id)
  );

drop policy if exists "personnel_taskbooks_select" on public.personnel_taskbooks;
create policy "personnel_taskbooks_select"
  on public.personnel_taskbooks for select
  to authenticated
  using (
    profile_id = auth.uid()
    or public.is_admin()
    or public.is_supervisor_of(personnel_taskbooks.profile_id)
    or public.is_mentor_of(personnel_taskbooks.profile_id)
  );

-- Programs progress (mentors + supervisors/BCs)
drop policy if exists "module_enrollments_select_own_or_staff" on public.module_enrollments;
create policy "module_enrollments_select_own_or_staff"
  on public.module_enrollments for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
    or public.is_instructor()
    or public.is_supervisor_of(module_enrollments.user_id)
    or public.is_mentor_of(module_enrollments.user_id)
  );

drop policy if exists "module_progress_select_own" on public.module_progress;
create policy "module_progress_select_own"
  on public.module_progress for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
    or public.is_instructor()
    or public.is_supervisor_of(module_progress.user_id)
    or public.is_mentor_of(module_progress.user_id)
  );
