export type StationSupplyItem = {
  id: string;
  client_id: string;
  name: string;
  barcode: string;
  unit: string;
  notes: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export const STATION_SUPPLY_ITEM_SELECT =
  "id, client_id, name, barcode, unit, notes, is_active, created_at, updated_at";

/** Public device shape — never include token_hash or ciphertext. */
export type StationSupplyDevice = {
  id: string;
  client_id: string;
  location_id: string;
  name: string;
  /** Present when an encrypted recoverable token is stored. */
  has_recoverable_token: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

/** Internal select includes hash + ciphertext; strip before sending to the client. */
export const STATION_SUPPLY_DEVICE_SELECT =
  "id, client_id, location_id, name, token_hash, token_encrypted, is_active, created_at, updated_at";

export type StationSupplyDeviceRow = {
  id: string;
  client_id: string;
  location_id: string;
  name: string;
  token_hash: string;
  token_encrypted: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export function toPublicStationSupplyDevice(row: StationSupplyDeviceRow): StationSupplyDevice {
  const { token_hash: _hash, token_encrypted, ...rest } = row;
  return {
    ...rest,
    has_recoverable_token: Boolean(token_encrypted?.trim()),
  };
}

export type StationSupplyRequestStatus = "open" | "fulfilled";

export type StationSupplyRequest = {
  id: string;
  client_id: string;
  location_id: string;
  device_id: string | null;
  status: StationSupplyRequestStatus;
  notes: string;
  submitted_at: string;
  fulfilled_at: string | null;
  fulfilled_by: string | null;
  created_at: string;
  updated_at: string;
};

export const STATION_SUPPLY_REQUEST_SELECT =
  "id, client_id, location_id, device_id, status, notes, submitted_at, fulfilled_at, fulfilled_by, created_at, updated_at";

export type StationSupplyRequestLine = {
  id: string;
  client_id: string;
  request_id: string;
  item_id: string | null;
  barcode_scanned: string;
  item_name: string;
  quantity: number;
  created_at: string;
};

export const STATION_SUPPLY_REQUEST_LINE_SELECT =
  "id, client_id, request_id, item_id, barcode_scanned, item_name, quantity, created_at";

export type StationSupplyKioskItem = {
  id: string;
  name: string;
  barcode: string;
  unit: string;
};

export type StationSupplyKioskNeededLine = {
  lineId: string;
  itemId: string | null;
  barcode: string;
  name: string;
  unit: string;
  quantity: number;
};

export type StationSupplyKioskPayload = {
  deviceId: string;
  deviceName: string;
  locationId: string;
  locationName: string;
  /** Signed URL for the station logo, if configured. */
  locationLogoUrl: string | null;
  items: StationSupplyKioskItem[];
  /** Open running needs list for this station (cleared by logistics when delivered). */
  needed: StationSupplyKioskNeededLine[];
};

export type StationSupplyRequestWithDetails = StationSupplyRequest & {
  location_name: string;
  device_name: string | null;
  lines: StationSupplyRequestLine[];
};

/** Aggregated open needs for one station (running list). */
export type StationSupplyStationNeeds = {
  location_id: string;
  location_name: string;
  opened_at: string;
  request_ids: string[];
  lines: StationSupplyRequestLine[];
};
