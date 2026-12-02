-- Per-user pinned module keys for the top navigation bar

create table if not exists public.user_nav_preferences (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  client_id uuid not null references public.clients (id),
  pinned_module_keys text[] not null default '{}',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists user_nav_preferences_client_id_idx
  on public.user_nav_preferences (client_id);

create or replace function public.set_user_nav_preferences_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists user_nav_preferences_updated_at on public.user_nav_preferences;
create trigger user_nav_preferences_updated_at
  before update on public.user_nav_preferences
  for each row execute function public.set_user_nav_preferences_updated_at();

drop trigger if exists set_client_id_default on public.user_nav_preferences;
create trigger set_client_id_default
  before insert on public.user_nav_preferences
  for each row execute function public.set_row_client_id();

alter table public.user_nav_preferences enable row level security;

drop policy if exists tenant_isolation on public.user_nav_preferences;
create policy tenant_isolation on public.user_nav_preferences
  as restrictive for all to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists user_nav_preferences_select_own on public.user_nav_preferences;
create policy user_nav_preferences_select_own
  on public.user_nav_preferences for select
  to authenticated
  using (profile_id = auth.uid());

drop policy if exists user_nav_preferences_insert_own on public.user_nav_preferences;
create policy user_nav_preferences_insert_own
  on public.user_nav_preferences for insert
  to authenticated
  with check (profile_id = auth.uid());

drop policy if exists user_nav_preferences_update_own on public.user_nav_preferences;
create policy user_nav_preferences_update_own
  on public.user_nav_preferences for update
  to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

drop policy if exists user_nav_preferences_delete_own on public.user_nav_preferences;
create policy user_nav_preferences_delete_own
  on public.user_nav_preferences for delete
  to authenticated
  using (profile_id = auth.uid());
