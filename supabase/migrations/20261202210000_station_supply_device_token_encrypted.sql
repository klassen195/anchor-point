-- Recoverable kiosk URLs: store AES-GCM ciphertext alongside the lookup hash so
-- admins can re-reveal a tablet URL without rotating (and invalidating) it.
alter table public.station_supply_devices
  add column if not exists token_encrypted text not null default '';
