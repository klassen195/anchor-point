-- Per-display site map for campus overview layouts (HQ vs Training Center options).

alter table public.signage_displays
  add column if not exists site_map_key text not null default 'training_center';

alter table public.signage_displays
  drop constraint if exists signage_displays_site_map_key_check;

alter table public.signage_displays
  add constraint signage_displays_site_map_key_check check (
    site_map_key in ('hq', 'training_center', 'training_center_alt')
  );

comment on column public.signage_displays.site_map_key is
  'Campus site map shown on overview layouts: hq | training_center | training_center_alt';
