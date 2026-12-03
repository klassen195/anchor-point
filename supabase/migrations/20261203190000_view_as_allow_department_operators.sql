-- Allow view-as for department members who are also elevated platform operators.
-- Platform-only accounts stay out of other departments via client_id matching.

create or replace function public.set_platform_view_as_profile(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  acting_client uuid;
  target_client uuid;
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

  if p_profile_id = auth.uid() then
    raise exception 'Cannot view as yourself.';
  end if;

  select p.client_id, coalesce(p.is_active, true)
    into target_client, target_is_active
  from public.profiles p
  where p.id = p_profile_id;

  if not found then
    raise exception 'Person not found.';
  end if;

  if target_client is distinct from acting_client then
    raise exception 'Person is not in the selected department.';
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
