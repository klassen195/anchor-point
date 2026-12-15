export const SIGNAGE_DISPLAY_KINDS = ["room", "overview"] as const;
export type SignageDisplayKind = (typeof SIGNAGE_DISPLAY_KINDS)[number];

export const SIGNAGE_ROOM_LAYOUTS = ["door_status", "door_agenda"] as const;
export const SIGNAGE_OVERVIEW_LAYOUTS = ["campus_grid", "campus_agenda"] as const;
export const SIGNAGE_LAYOUTS = [...SIGNAGE_ROOM_LAYOUTS, ...SIGNAGE_OVERVIEW_LAYOUTS] as const;
export type SignageLayoutKey = (typeof SIGNAGE_LAYOUTS)[number];

export const SIGNAGE_LAYOUT_LABELS: Record<SignageLayoutKey, string> = {
  door_status: "Door — status",
  door_agenda: "Door — agenda",
  campus_grid: "Campus — grid",
  campus_agenda: "Campus — agenda",
};

/** Campus overview site maps. Overall sites: HQ and Training Center. */
export const SIGNAGE_SITE_MAPS = [
  {
    key: "hq",
    site: "hq",
    label: "Headquarters only",
    siteLabel: "HQ",
    src: "/signage/site-map-hq.png?v=3",
  },
  {
    key: "training_center",
    site: "training_center",
    label: "Training Center",
    siteLabel: "Training Center",
    src: "/signage/site-map-training-center.png?v=3",
  },
  {
    key: "training_center_alt",
    site: "campus",
    label: "Campus combined (HQ + Training Center)",
    siteLabel: "Campus",
    src: "/signage/site-map-campus-combined.png?v=3",
  },
] as const;

export type SignageSiteMapKey = (typeof SIGNAGE_SITE_MAPS)[number]["key"];
export type SignageSiteKey = (typeof SIGNAGE_SITE_MAPS)[number]["site"];

export const SIGNAGE_SITE_MAP_KEYS = SIGNAGE_SITE_MAPS.map((m) => m.key);

export const DEFAULT_SIGNAGE_SITE_MAP: SignageSiteMapKey = "training_center";

export function isSignageSiteMapKey(value: string): value is SignageSiteMapKey {
  return (SIGNAGE_SITE_MAP_KEYS as readonly string[]).includes(value);
}

export function signageSiteMapByKey(key: string | null | undefined) {
  const match = SIGNAGE_SITE_MAPS.find((m) => m.key === key);
  return match ?? SIGNAGE_SITE_MAPS.find((m) => m.key === DEFAULT_SIGNAGE_SITE_MAP)!;
}

export type SignageIntegration = {
  id: string;
  client_id: string;
  tenant_id: string;
  app_client_id: string;
  client_secret_encrypted: string;
  last_sync_at: string | null;
  last_sync_status: "never" | "ok" | "error";
  last_sync_error: string;
  created_at: string;
  updated_at: string;
};

export type SignageIntegrationPublic = Omit<SignageIntegration, "client_secret_encrypted"> & {
  has_client_secret: boolean;
};

export const SIGNAGE_INTEGRATION_SELECT =
  "id, client_id, tenant_id, app_client_id, client_secret_encrypted, last_sync_at, last_sync_status, last_sync_error, created_at, updated_at";

export type SignageRoom = {
  id: string;
  client_id: string;
  name: string;
  outlook_upn: string;
  location_id: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export const SIGNAGE_ROOM_SELECT =
  "id, client_id, name, outlook_upn, location_id, sort_order, is_active, created_at, updated_at";

/** Internal row — includes hash + ciphertext. Never send ciphertext to the browser. */
export type SignageDisplayRow = {
  id: string;
  client_id: string;
  name: string;
  kind: SignageDisplayKind;
  room_id: string | null;
  layout_key: SignageLayoutKey;
  room_ids: string[];
  site_map_key: SignageSiteMapKey;
  token_hash: string;
  token_encrypted: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

/** Public display shape for the Signage hub. */
export type SignageDisplay = Omit<SignageDisplayRow, "token_hash" | "token_encrypted"> & {
  has_recoverable_token: boolean;
};

export const SIGNAGE_DISPLAY_SELECT =
  "id, client_id, name, kind, room_id, layout_key, room_ids, site_map_key, token_hash, token_encrypted, is_active, created_at, updated_at";

export function toPublicSignageDisplay(row: SignageDisplayRow): SignageDisplay {
  const { token_hash: _hash, token_encrypted, ...rest } = row;
  return {
    ...rest,
    site_map_key: isSignageSiteMapKey(row.site_map_key)
      ? row.site_map_key
      : DEFAULT_SIGNAGE_SITE_MAP,
    has_recoverable_token: Boolean(token_encrypted?.trim()),
  };
}

export type SignageEvent = {
  id: string;
  client_id: string;
  room_id: string;
  graph_event_id: string;
  subject: string;
  starts_at: string;
  ends_at: string;
  organizer_name: string;
  is_all_day: boolean;
  is_cancelled: boolean;
  synced_at: string;
  created_at: string;
  updated_at: string;
};

export const SIGNAGE_EVENT_SELECT =
  "id, client_id, room_id, graph_event_id, subject, starts_at, ends_at, organizer_name, is_all_day, is_cancelled, synced_at, created_at, updated_at";

export function isSignageLayoutKey(value: string): value is SignageLayoutKey {
  return (SIGNAGE_LAYOUTS as readonly string[]).includes(value);
}

export function isSignageDisplayKind(value: string): value is SignageDisplayKind {
  return (SIGNAGE_DISPLAY_KINDS as readonly string[]).includes(value);
}

export function defaultLayoutForKind(kind: SignageDisplayKind): SignageLayoutKey {
  return kind === "room" ? "door_status" : "campus_grid";
}

export function layoutsForKind(kind: SignageDisplayKind): readonly SignageLayoutKey[] {
  return kind === "room" ? SIGNAGE_ROOM_LAYOUTS : SIGNAGE_OVERVIEW_LAYOUTS;
}
