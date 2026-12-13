-- SAR volunteer orgs do not use platoon shifts. Clear shift-supervisor flags
-- and keep seed_client_ranks from reintroducing them.

update public.personnel_ranks pr
set
  is_shift_supervisor = false,
  swing_up_eligible = false
from public.clients c
where c.id = pr.client_id
  and c.org_profile = 'sar_volunteer'
  and (pr.is_shift_supervisor or pr.swing_up_eligible);

create or replace function public.seed_client_ranks(p_client_id uuid, p_org_profile text default 'fire_career')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() is not null
     and auth.role() is distinct from 'service_role'
     and not public.is_platform_admin() then
    raise exception 'Only platform admins can seed client ranks';
  end if;

  if exists (select 1 from public.personnel_ranks where client_id = p_client_id) then
    return;
  end if;

  if p_org_profile = 'sar_volunteer' then
    -- No shift supervisors / swing-up — SAR is volunteer / on-call, not platoons.
    insert into public.personnel_ranks (
      client_id, name, sort_order, has_title, title_only, no_probation,
      swing_up_eligible, is_shift_supervisor, is_entry_rank
    ) values
      (p_client_id, 'Member', 1, false, false, false, false, false, true),
      (p_client_id, 'Field Team Leader', 2, false, false, true, false, false, false),
      (p_client_id, 'Operations Lead', 3, false, false, true, false, false, false),
      (p_client_id, 'Incident Commander', 4, false, false, true, false, false, false),
      (p_client_id, 'Support', 5, true, true, true, false, false, false);
  else
    insert into public.personnel_ranks (
      client_id, name, sort_order, has_title, title_only, no_probation,
      swing_up_eligible, is_shift_supervisor, is_entry_rank
    ) values
      (p_client_id, 'Firefighter', 1, false, false, false, false, false, true),
      (p_client_id, 'Engineer', 2, false, false, false, true, false, false),
      (p_client_id, 'Captain', 3, false, false, false, true, false, false),
      (p_client_id, 'Battalion Chief', 4, false, false, false, true, true, false),
      (p_client_id, 'Assistant Chief', 5, true, false, true, false, false, false),
      (p_client_id, 'Division Chief', 6, true, false, true, false, false, false),
      (p_client_id, 'Fire Chief', 7, false, false, true, false, false, false),
      (p_client_id, 'Administration', 8, true, true, true, false, false, false);
  end if;
end;
$$;
