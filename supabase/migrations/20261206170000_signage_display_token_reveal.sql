-- Allow admins to view a display's kiosk URL again.
-- The raw token is stored encrypted (AES-GCM, same scheme as the Graph client secret);
-- token_hash remains the lookup key for kiosk requests.
-- Existing displays have '' until their token is rotated once.

alter table public.signage_displays
  add column if not exists token_encrypted text not null default '';
