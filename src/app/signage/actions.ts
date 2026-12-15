"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { assertCapability, requireCapability } from "@/lib/capability-access";
import { getAuthContext } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMissingSignageTables, supabaseErrorMessage } from "@/lib/supabase/errors";
import {
  createDisplayToken,
  decryptSecret,
  encryptSecret,
  hashDisplayToken,
} from "@/lib/signage/crypto";
import { testGraphConnection } from "@/lib/signage/graph";
import { syncClientSignage } from "@/lib/signage/sync";
import {
  SIGNAGE_DISPLAY_SELECT,
  SIGNAGE_INTEGRATION_SELECT,
  SIGNAGE_ROOM_SELECT,
  DEFAULT_SIGNAGE_SITE_MAP,
  defaultLayoutForKind,
  isSignageDisplayKind,
  isSignageLayoutKey,
  isSignageSiteMapKey,
  layoutsForKind,
  toPublicSignageDisplay,
  type SignageDisplay,
  type SignageDisplayKind,
  type SignageDisplayRow,
  type SignageIntegration,
  type SignageIntegrationPublic,
  type SignageLayoutKey,
  type SignageRoom,
  type SignageSiteMapKey,
} from "@/lib/signage-types";

function throwIfMissing(error: { code?: string; message: string } | null) {
  if (isMissingSignageTables(error)) {
    throw new Error("Signage tables are not set up yet. Run the signage migration, then refresh.");
  }
}

function emptyToNull(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

async function requireClientId() {
  const profile = await assertCapability("access_signage");
  const ctx = await getAuthContext();
  if (ctx.kind !== "authenticated") throw new Error("Not authenticated.");
  return { profile, clientId: ctx.clientId };
}

function toPublicIntegration(row: SignageIntegration): SignageIntegrationPublic {
  const { client_secret_encrypted, ...rest } = row;
  return {
    ...rest,
    has_client_secret: Boolean(client_secret_encrypted?.trim()),
  };
}

export async function getSignageIntegration(): Promise<SignageIntegrationPublic | null> {
  await requireCapability("access_signage");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("signage_integrations")
    .select(SIGNAGE_INTEGRATION_SELECT)
    .maybeSingle();
  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  if (!data) return null;
  return toPublicIntegration(data as SignageIntegration);
}

export async function saveSignageIntegration(input: {
  tenantId: string;
  appClientId: string;
  clientSecret?: string;
}) {
  const { clientId } = await requireClientId();
  const tenantId = emptyToNull(input.tenantId);
  const appClientId = emptyToNull(input.appClientId);
  if (!tenantId || !appClientId) throw new Error("Tenant ID and Application (client) ID are required.");

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("signage_integrations")
    .select(SIGNAGE_INTEGRATION_SELECT)
    .maybeSingle();

  let clientSecretEncrypted = (existing as SignageIntegration | null)?.client_secret_encrypted ?? "";
  const newSecret = input.clientSecret?.trim();
  if (newSecret) {
    clientSecretEncrypted = encryptSecret(newSecret);
  }
  if (!clientSecretEncrypted) {
    throw new Error("Client secret is required the first time you connect.");
  }

  const payload = {
    client_id: clientId,
    tenant_id: tenantId,
    app_client_id: appClientId,
    client_secret_encrypted: clientSecretEncrypted,
  };

  const { error } = existing
    ? await supabase.from("signage_integrations").update(payload).eq("id", existing.id)
    : await supabase.from("signage_integrations").insert(payload);

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidatePath("/signage");
}

export async function testSignageConnection() {
  await requireClientId();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("signage_integrations")
    .select(SIGNAGE_INTEGRATION_SELECT)
    .maybeSingle();
  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  if (!data) throw new Error("Save Microsoft Graph credentials first.");

  const { data: roomRow, error: roomError } = await supabase
    .from("signage_rooms")
    .select("outlook_upn")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .limit(1)
    .maybeSingle();
  throwIfMissing(roomError);
  if (roomError) throw new Error(supabaseErrorMessage(roomError));

  const row = data as SignageIntegration;
  return testGraphConnection(
    {
      tenantId: row.tenant_id,
      clientId: row.app_client_id,
      clientSecret: decryptSecret(row.client_secret_encrypted),
    },
    roomRow?.outlook_upn ?? null
  );
}

export async function runSignageSyncNow() {
  const { clientId } = await requireClientId();
  const result = await syncClientSignage(clientId);
  revalidatePath("/signage");
  return result;
}

export async function createSignageRoom(input: {
  name: string;
  outlookUpn: string;
  locationId?: string | null;
  sortOrder?: number;
}) {
  await requireClientId();
  const name = emptyToNull(input.name);
  const outlookUpn = emptyToNull(input.outlookUpn);
  if (!name || !outlookUpn) throw new Error("Name and Outlook room mailbox (UPN) are required.");

  const supabase = await createSupabaseServerClient();
  let sortOrder = input.sortOrder;
  if (sortOrder == null || Number.isNaN(sortOrder)) {
    const { data: maxRow } = await supabase
      .from("signage_rooms")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    sortOrder = (maxRow?.sort_order ?? 0) + 1;
  }

  const { data, error } = await supabase
    .from("signage_rooms")
    .insert({
      name,
      outlook_upn: outlookUpn,
      location_id: emptyToNull(input.locationId ?? undefined),
      sort_order: sortOrder,
      is_active: true,
    })
    .select(SIGNAGE_ROOM_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidatePath("/signage");
  return data as SignageRoom;
}

export async function updateSignageRoom(
  id: string,
  input: {
    name: string;
    outlookUpn: string;
    locationId?: string | null;
    sortOrder?: number;
    isActive?: boolean;
  }
) {
  await requireClientId();
  const name = emptyToNull(input.name);
  const outlookUpn = emptyToNull(input.outlookUpn);
  if (!name || !outlookUpn) throw new Error("Name and Outlook room mailbox (UPN) are required.");

  const supabase = await createSupabaseServerClient();
  const patch: Record<string, unknown> = {
    name,
    outlook_upn: outlookUpn,
    location_id: emptyToNull(input.locationId ?? undefined),
  };
  if (input.sortOrder != null) patch.sort_order = input.sortOrder;
  if (input.isActive != null) patch.is_active = input.isActive;

  const { data, error } = await supabase
    .from("signage_rooms")
    .update(patch)
    .eq("id", id)
    .select(SIGNAGE_ROOM_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidatePath("/signage");
  return data as SignageRoom;
}

export async function deleteSignageRoom(id: string) {
  await requireClientId();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("signage_rooms").delete().eq("id", id);
  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidatePath("/signage");
}

async function originFromHeaders() {
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || "https";
  if (!host) return "";
  return `${proto}://${host}`;
}

export async function createSignageDisplay(input: {
  name: string;
  kind: SignageDisplayKind;
  layoutKey?: SignageLayoutKey;
  roomId?: string | null;
  roomIds?: string[];
  siteMapKey?: SignageSiteMapKey | null;
}): Promise<{ display: SignageDisplay; token: string; url: string }> {
  await requireClientId();
  const name = emptyToNull(input.name);
  if (!name) throw new Error("Name is required.");
  if (!isSignageDisplayKind(input.kind)) throw new Error("Invalid display type.");

  const layoutKey = input.layoutKey ?? defaultLayoutForKind(input.kind);
  if (!isSignageLayoutKey(layoutKey) || !layoutsForKind(input.kind).includes(layoutKey)) {
    throw new Error("Invalid layout for this display type.");
  }

  if (input.kind === "room" && !emptyToNull(input.roomId ?? undefined)) {
    throw new Error("Choose a room for a door sign display.");
  }

  const siteMapKey =
    input.kind === "overview"
      ? input.siteMapKey && isSignageSiteMapKey(input.siteMapKey)
        ? input.siteMapKey
        : DEFAULT_SIGNAGE_SITE_MAP
      : DEFAULT_SIGNAGE_SITE_MAP;

  const token = createDisplayToken();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("signage_displays")
    .insert({
      name,
      kind: input.kind,
      layout_key: layoutKey,
      room_id: input.kind === "room" ? input.roomId : null,
      room_ids: input.kind === "overview" ? (input.roomIds ?? []) : [],
      site_map_key: siteMapKey,
      token_hash: hashDisplayToken(token),
      token_encrypted: encryptSecret(token),
      is_active: true,
    })
    .select(SIGNAGE_DISPLAY_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  const origin = await originFromHeaders();
  revalidatePath("/signage");
  return {
    display: toPublicSignageDisplay(data as SignageDisplayRow),
    token,
    url: `${origin}/signage/view/${token}`,
  };
}

export async function updateSignageDisplay(
  id: string,
  input: {
    name: string;
    layoutKey: SignageLayoutKey;
    roomId?: string | null;
    roomIds?: string[];
    siteMapKey?: SignageSiteMapKey | null;
    isActive?: boolean;
  }
) {
  await requireClientId();
  const name = emptyToNull(input.name);
  if (!name) throw new Error("Name is required.");
  if (!isSignageLayoutKey(input.layoutKey)) throw new Error("Invalid layout.");

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: existingError } = await supabase
    .from("signage_displays")
    .select(SIGNAGE_DISPLAY_SELECT)
    .eq("id", id)
    .maybeSingle();
  throwIfMissing(existingError);
  if (existingError) throw new Error(supabaseErrorMessage(existingError));
  if (!existing) throw new Error("Display not found.");

  const kind = (existing as SignageDisplayRow).kind;
  if (!layoutsForKind(kind).includes(input.layoutKey)) {
    throw new Error("Invalid layout for this display type.");
  }
  if (kind === "room" && !emptyToNull(input.roomId ?? undefined)) {
    throw new Error("Choose a room for a door sign display.");
  }
  if (
    kind === "overview" &&
    input.siteMapKey != null &&
    !isSignageSiteMapKey(input.siteMapKey)
  ) {
    throw new Error("Invalid site map.");
  }

  const patch: Record<string, unknown> = {
    name,
    layout_key: input.layoutKey,
    room_id: kind === "room" ? input.roomId : null,
    room_ids: kind === "overview" ? (input.roomIds ?? []) : [],
  };
  if (kind === "overview" && input.siteMapKey) patch.site_map_key = input.siteMapKey;
  if (input.isActive != null) patch.is_active = input.isActive;

  const { data, error } = await supabase
    .from("signage_displays")
    .update(patch)
    .eq("id", id)
    .select(SIGNAGE_DISPLAY_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidatePath("/signage");
  return toPublicSignageDisplay(data as SignageDisplayRow);
}

export async function rotateSignageDisplayToken(
  id: string
): Promise<{ token: string; url: string }> {
  await requireClientId();
  const token = createDisplayToken();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("signage_displays")
    .update({ token_hash: hashDisplayToken(token), token_encrypted: encryptSecret(token) })
    .eq("id", id);
  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  const origin = await originFromHeaders();
  revalidatePath("/signage");
  return { token, url: `${origin}/signage/view/${token}` };
}

/**
 * Returns the display's current kiosk URL. Displays minted before URL storage need one rotate.
 */
export async function getSignageDisplayUrl(id: string): Promise<{ url: string }> {
  await requireClientId();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("signage_displays")
    .select("token_encrypted")
    .eq("id", id)
    .maybeSingle();
  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  if (!data) throw new Error("Display not found.");

  const encrypted = (data as { token_encrypted: string | null }).token_encrypted?.trim();
  if (!encrypted) {
    throw new Error(
      "No recoverable URL yet. Click Rotate URL once to enable Show URL, then update the BrightSign player with the new link."
    );
  }

  let token: string;
  try {
    token = decryptSecret(encrypted);
  } catch {
    throw new Error("Could not read the stored URL. Rotate the URL once to mint a new one.");
  }
  const origin = await originFromHeaders();
  return { url: `${origin}/signage/view/${token}` };
}

export async function deleteSignageDisplay(id: string) {
  await requireClientId();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("signage_displays").delete().eq("id", id);
  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidatePath("/signage");
}
