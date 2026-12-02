-- Station / location logos for kiosk branding

alter table public.locations
  add column if not exists logo_storage_path text,
  add column if not exists logo_file_name text,
  add column if not exists logo_mime_type text,
  add column if not exists logo_updated_at timestamptz;

alter table public.locations
  drop constraint if exists locations_logo_fields_consistent;

alter table public.locations
  add constraint locations_logo_fields_consistent check (
    (
      logo_storage_path is null
      and logo_file_name is null
      and logo_mime_type is null
    )
    or (
      logo_storage_path is not null
      and length(trim(logo_storage_path)) > 0
      and logo_file_name is not null
      and length(trim(logo_file_name)) > 0
      and logo_mime_type is not null
      and length(trim(logo_mime_type)) > 0
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'station-logos',
  'station-logos',
  false,
  5242880,
  array[
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
on conflict (id) do update
set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Path layout: {client_id}/locations/{location_id}/{filename}

drop policy if exists "station_logos_storage_select" on storage.objects;
create policy "station_logos_storage_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'station-logos'
    and (
      public.is_platform_admin()
      or split_part(name, '/', 1) = public.current_client_id()::text
    )
  );

drop policy if exists "station_logos_storage_insert" on storage.objects;
create policy "station_logos_storage_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'station-logos'
    and (
      public.is_admin()
      or public.has_capability('manage_locations')
    )
    and split_part(name, '/', 1) = public.current_client_id()::text
  );

drop policy if exists "station_logos_storage_update" on storage.objects;
create policy "station_logos_storage_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'station-logos'
    and (
      public.is_admin()
      or public.has_capability('manage_locations')
    )
    and split_part(name, '/', 1) = public.current_client_id()::text
  )
  with check (
    bucket_id = 'station-logos'
    and (
      public.is_admin()
      or public.has_capability('manage_locations')
    )
    and split_part(name, '/', 1) = public.current_client_id()::text
  );

drop policy if exists "station_logos_storage_delete" on storage.objects;
create policy "station_logos_storage_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'station-logos'
    and (
      public.is_admin()
      or public.has_capability('manage_locations')
    )
    and split_part(name, '/', 1) = public.current_client_id()::text
  );
