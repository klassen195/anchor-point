-- Per-client program tag catalog (replaces global program_category enum vocabulary).
-- New clients start empty; existing tagged programs are remapped for clients that have them.

create table if not exists public.program_tag_definitions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null,
  slug text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  notes text not null default '',
  constraint program_tag_definitions_client_name_unique unique (client_id, name),
  constraint program_tag_definitions_client_slug_unique unique (client_id, slug),
  constraint program_tag_definitions_name_not_blank check (length(trim(name)) > 0),
  constraint program_tag_definitions_slug_not_blank check (length(trim(slug)) > 0)
);

create index if not exists program_tag_definitions_client_sort_idx
  on public.program_tag_definitions (client_id, sort_order, name);
create index if not exists program_tag_definitions_client_active_idx
  on public.program_tag_definitions (client_id, is_active);

create or replace function public.set_program_tag_definitions_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists program_tag_definitions_updated_at on public.program_tag_definitions;
create trigger program_tag_definitions_updated_at
  before update on public.program_tag_definitions
  for each row
  execute function public.set_program_tag_definitions_updated_at();

drop trigger if exists set_client_id_default on public.program_tag_definitions;
create trigger set_client_id_default
  before insert on public.program_tag_definitions
  for each row
  execute function public.set_row_client_id();

alter table public.program_tag_definitions enable row level security;

drop policy if exists tenant_isolation on public.program_tag_definitions;
create policy tenant_isolation
  on public.program_tag_definitions
  as restrictive
  for all
  to authenticated
  using (client_id = public.current_client_id())
  with check (client_id = public.current_client_id());

drop policy if exists "program_tag_definitions_select_authenticated" on public.program_tag_definitions;
create policy "program_tag_definitions_select_authenticated"
  on public.program_tag_definitions for select
  to authenticated
  using (true);

drop policy if exists "program_tag_definitions_insert_admin" on public.program_tag_definitions;
create policy "program_tag_definitions_insert_admin"
  on public.program_tag_definitions for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "program_tag_definitions_update_admin" on public.program_tag_definitions;
create policy "program_tag_definitions_update_admin"
  on public.program_tag_definitions for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "program_tag_definitions_delete_admin" on public.program_tag_definitions;
create policy "program_tag_definitions_delete_admin"
  on public.program_tag_definitions for delete
  to authenticated
  using (public.is_admin());

comment on table public.program_tag_definitions is
  'Per-client program tag catalog. New clients start empty; admins define tags.';

-- Seed legacy tags only for clients that already assign program tags.
insert into public.program_tag_definitions (client_id, name, slug, sort_order)
select
  c.client_id,
  seed.name,
  seed.slug,
  seed.sort_order
from (
  select distinct client_id
  from public.program_tags
) c
cross join (
  values
    ('Fire', 'fire', 1),
    ('Engineer', 'engineer', 2),
    ('Officer', 'officer', 3),
    ('Battalion Chief', 'battalion_chief', 4),
    ('EMS', 'ems', 5),
    ('Administration', 'administration', 6),
    ('Taskbooks', 'taskbooks', 7),
    ('Special Operations', 'special_operations', 8)
) as seed(name, slug, sort_order)
on conflict (client_id, slug) do nothing;

alter table public.program_tags
  add column if not exists tag_id uuid;

update public.program_tags pt
set tag_id = d.id
from public.program_tag_definitions d
where d.client_id = pt.client_id
  and d.slug = pt.tag::text
  and pt.tag_id is null;

alter table public.program_tags
  drop constraint if exists program_tags_pkey;

alter table public.program_tags
  drop column if exists tag;

alter table public.program_tags
  alter column tag_id set not null;

alter table public.program_tags
  drop constraint if exists program_tags_tag_id_fkey;
alter table public.program_tags
  add constraint program_tags_tag_id_fkey
  foreign key (tag_id) references public.program_tag_definitions (id)
  on delete restrict;

alter table public.program_tags
  add constraint program_tags_pkey primary key (program_id, tag_id);

create index if not exists program_tags_tag_id_idx
  on public.program_tags (tag_id);

-- Enum no longer referenced.
drop type if exists public.program_category;
