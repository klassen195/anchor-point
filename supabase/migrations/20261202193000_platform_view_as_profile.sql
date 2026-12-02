-- Platform operators can preview another person's app access (nav + capability gates).

alter table public.platform_operator_context
  add column if not exists view_as_profile_id uuid references public.profiles (id) on delete set null;

create or replace function public.switch_platform_acting_client(p_client_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only platform operators can switch departments.';
  end if;

  if not exists (
    select 1 from public.clients c where c.id = p_client_id and c.is_active
  ) then
    raise exception 'Department not found.';
  end if;

  insert into public.platform_operator_context (profile_id, acting_client_id, view_as_profile_id)
  values (auth.uid(), p_client_id, null)
  on conflict (profile_id) do update
    set acting_client_id = excluded.acting_client_id,
        view_as_profile_id = null,
        updated_at = now();
end;
$$;

create or replace function public.set_platform_view_as_profile(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  acting_client uuid;
  target_client uuid;
  target_is_operator boolean;
  target_is_active boolean;
begin
  if not public.is_platform_admin() then
    raise exception 'Only platform operators can view as a person.';
  end if;

  select poc.acting_client_id
    into acting_client
  from public.platform_operator_context poc
  where poc.profile_id = auth.uid();

  if acting_client is null then
    raise exception 'Choose a department before viewing as a person.';
  end if;

  if p_profile_id is null then
    update public.platform_operator_context
    set view_as_profile_id = null,
        updated_at = now()
    where profile_id = auth.uid();
    return;
  end if;

  select p.client_id, p.is_platform_operator, coalesce(p.is_active, true)
    into target_client, target_is_operator, target_is_active
  from public.profiles p
  where p.id = p_profile_id;

  if not found then
    raise exception 'Person not found.';
  end if;

  if target_client is distinct from acting_client then
    raise exception 'Person is not in the selected department.';
  end if;

  if target_is_operator then
    raise exception 'Cannot view as a platform operator.';
  end if;

  if not target_is_active then
    raise exception 'Person is inactive.';
  end if;

  update public.platform_operator_context
  set view_as_profile_id = p_profile_id,
      updated_at = now()
  where profile_id = auth.uid();
end;
$$;

revoke all on function public.set_platform_view_as_profile(uuid) from public;
grant execute on function public.set_platform_view_as_profile(uuid) to authenticated;
