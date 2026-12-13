"use server";

import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/auth";
import { CLIENT_SELECT, normalizeClientCode, type Client } from "@/lib/clients";
import {
  isOrgProfile,
  isSarOrgProfile,
  orgProfileUsesShifts,
  type AdminInviteDraft,
  type OrgProfile,
  type SeedRankDraft,
  type SeedTeamDraft,
} from "@/lib/org-profiles";
import { normalizeAuthEmail } from "@/lib/auth-messages";
import { composePersonnelDisplayName } from "@/lib/personnel-types";
import {
  generateTemporaryPassword,
  withMustChangePassword,
} from "@/lib/auth-password";
import { replaceProfilePermissionLevels } from "@/lib/permission-levels";
import {
  isClientModuleKey,
  masterModuleKeys,
  normalizeClientModules,
  type ClientModule,
  type ClientModuleKey,
  type PlatformModuleOrderItem,
} from "@/lib/client-modules";
import { loadPlatformModuleOrder } from "@/lib/client-modules-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { supabaseErrorMessage } from "@/lib/supabase/errors";

export type ClientWithModules = Client & { modules: ClientModule[] };

function revalidateClients() {
  revalidatePath("/admin/clients");
  revalidatePath("/admin/modules");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
}

export async function listClients(): Promise<Client[]> {
  await requirePlatformAdmin();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("clients").select(CLIENT_SELECT).order("code");
  if (error) throw new Error(supabaseErrorMessage(error));
  return (data ?? []) as Client[];
}

export async function getPlatformModuleOrder(): Promise<PlatformModuleOrderItem[]> {
  await requirePlatformAdmin();
  return loadPlatformModuleOrder();
}

export async function reorderPlatformModules(input: { moduleKeys: string[] }) {
  await requirePlatformAdmin();
  if (input.moduleKeys.length === 0) return;

  const seen = new Set<string>();
  const keys: ClientModuleKey[] = [];
  for (const key of input.moduleKeys) {
    if (!isClientModuleKey(key) || seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
  }
  for (const key of masterModuleKeys()) {
    if (seen.has(key)) continue;
    keys.push(key);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("platform_module_catalog").upsert(
    keys.map((module_key, index) => ({
      module_key,
      sort_order: index + 1,
    })),
    { onConflict: "module_key" }
  );
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidateClients();
}

export async function listClientsWithModules(): Promise<ClientWithModules[]> {
  await requirePlatformAdmin();
  const masterOrder = await loadPlatformModuleOrder();
  const supabase = await createSupabaseServerClient();
  const { data: clients, error } = await supabase
    .from("clients")
    .select(CLIENT_SELECT)
    .order("code");
  if (error) throw new Error(supabaseErrorMessage(error));

  const { data: moduleRows, error: modulesError } = await supabase
    .from("client_modules")
    .select("client_id, module_key, enabled, sort_order")
    .order("sort_order")
    .order("module_key");

  if (modulesError) {
    if (
      modulesError.code === "PGRST205" ||
      modulesError.message.includes("client_modules") ||
      modulesError.message.includes("Could not find the table")
    ) {
      return ((clients ?? []) as Client[]).map((client) => ({
        ...client,
        modules: normalizeClientModules(null, masterOrder),
      }));
    }
    throw new Error(supabaseErrorMessage(modulesError));
  }

  const byClient = new Map<string, typeof moduleRows>();
  for (const row of moduleRows ?? []) {
    const list = byClient.get(row.client_id) ?? [];
    list.push(row);
    byClient.set(row.client_id, list);
  }

  return ((clients ?? []) as Client[]).map((client) => ({
    ...client,
    modules: normalizeClientModules(byClient.get(client.id) ?? [], masterOrder),
  }));
}

function normalizeSeedTeams(teams: SeedTeamDraft[] | undefined): SeedTeamDraft[] | null {
  if (teams == null) return null;
  const cleaned: SeedTeamDraft[] = [];
  const seenNames = new Set<string>();
  for (const row of teams) {
    const name = row.name.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seenNames.has(key)) throw new Error(`Duplicate team name: ${name}`);
    seenNames.add(key);
    cleaned.push({
      name,
      code: row.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24),
    });
  }
  return cleaned;
}

function normalizeSeedRanks(ranks: SeedRankDraft[] | undefined): SeedRankDraft[] | null {
  if (ranks == null) return null;
  const cleaned: SeedRankDraft[] = [];
  const seenNames = new Set<string>();
  for (const row of ranks) {
    const name = row.name.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seenNames.has(key)) throw new Error(`Duplicate rank name: ${name}`);
    seenNames.add(key);
    const titleOnly = Boolean(row.title_only);
    cleaned.push({
      name,
      is_shift_supervisor: Boolean(row.is_shift_supervisor),
      is_entry_rank: Boolean(row.is_entry_rank),
      has_title: Boolean(row.has_title) || titleOnly,
      title_only: titleOnly,
      no_probation: Boolean(row.no_probation),
      swing_up_eligible: Boolean(row.swing_up_eligible),
    });
  }
  if (cleaned.length === 0) throw new Error("Add at least one rank.");
  if (!cleaned.some((row) => row.is_entry_rank)) {
    cleaned[0] = { ...cleaned[0], is_entry_rank: true };
  }
  return cleaned;
}

async function replaceSeededTeams(clientId: string, teams: SeedTeamDraft[]) {
  const admin = createSupabaseServiceClient();
  const { error: deleteError } = await admin.from("teams").delete().eq("client_id", clientId);
  if (deleteError) throw new Error(supabaseErrorMessage(deleteError));
  if (teams.length === 0) return;
  const { error } = await admin.from("teams").insert(
    teams.map((team, index) => ({
      client_id: clientId,
      name: team.name,
      code: team.code || null,
      sort_order: index + 1,
      is_active: true,
      description: "",
    }))
  );
  if (error) throw new Error(supabaseErrorMessage(error));
}

async function replaceSeededRanks(clientId: string, ranks: SeedRankDraft[]) {
  const admin = createSupabaseServiceClient();
  const { error: deleteError } = await admin.from("personnel_ranks").delete().eq("client_id", clientId);
  if (deleteError) throw new Error(supabaseErrorMessage(deleteError));
  const { error } = await admin.from("personnel_ranks").insert(
    ranks.map((rank, index) => ({
      client_id: clientId,
      name: rank.name,
      sort_order: index + 1,
      is_active: true,
      notes: "",
      has_title: rank.has_title,
      title_only: rank.title_only,
      no_probation: rank.no_probation,
      swing_up_eligible: rank.swing_up_eligible,
      is_shift_supervisor: rank.is_shift_supervisor,
      is_entry_rank: rank.is_entry_rank,
    }))
  );
  if (error) throw new Error(supabaseErrorMessage(error));
}

export type CreateClientAdminInvite = {
  profileId: string;
  email: string;
  temporaryPassword: string;
};

export type CreateClientResult = {
  client: Client;
  adminInvite: CreateClientAdminInvite | null;
};

async function inviteClientAdmin(input: {
  clientId: string;
  orgProfile: OrgProfile;
  invite: AdminInviteDraft;
}): Promise<CreateClientAdminInvite> {
  const email = normalizeAuthEmail(input.invite.email);
  if (!email || !email.includes("@")) throw new Error("Enter a valid admin email address.");

  const firstName = input.invite.firstName.trim() || null;
  const lastName = input.invite.lastName.trim() || null;
  const displayName = composePersonnelDisplayName(firstName, lastName);
  const admin = createSupabaseServiceClient();

  const adminLevelName = isSarOrgProfile(input.orgProfile) ? "Team Lead" : "Captain";
  const { data: level, error: levelError } = await admin
    .from("permission_levels")
    .select("id")
    .eq("client_id", input.clientId)
    .eq("name", adminLevelName)
    .maybeSingle();
  if (levelError) throw new Error(supabaseErrorMessage(levelError));
  if (!level?.id) {
    throw new Error(`Could not find the ${adminLevelName} permission level for this client.`);
  }

  const userMetadata = {
    client_id: input.clientId,
    ...(firstName || lastName || displayName
      ? {
          first_name: firstName,
          last_name: lastName,
          display_name: displayName,
        }
      : {}),
  };

  const temporaryPassword = generateTemporaryPassword();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: temporaryPassword,
    email_confirm: true,
    app_metadata: withMustChangePassword({ client_id: input.clientId }, true),
    user_metadata: userMetadata,
  });

  if (error) {
    if (/already|registered|exists/i.test(error.message)) {
      throw new Error("A user with that admin email already exists.");
    }
    throw new Error(error.message?.trim() || "Could not create the department admin account.");
  }
  if (!data.user) throw new Error("Could not create the department admin account.");

  const userId = data.user.id;
  const profileFields = {
    display_name: displayName,
    first_name: firstName,
    last_name: lastName,
    email,
    client_id: input.clientId,
    is_admin: true,
    is_active: true,
    invited_at: new Date().toISOString(),
  };

  const { error: updateError } = await admin.from("profiles").update(profileFields).eq("id", userId);
  if (updateError) {
    const { error: upsertError } = await admin.from("profiles").upsert(
      { id: userId, ...profileFields },
      { onConflict: "id" }
    );
    if (upsertError) throw new Error(supabaseErrorMessage(upsertError));
  }

  await replaceProfilePermissionLevels(admin, {
    profileId: userId,
    clientId: input.clientId,
    permissionLevelIds: [level.id],
  });

  return { profileId: userId, email, temporaryPassword };
}

export async function createClient(input: {
  code: string;
  name: string;
  orgProfile?: OrgProfile;
  agencyDisplayName?: string;
  teams?: SeedTeamDraft[];
  ranks?: SeedRankDraft[];
  adminInvite?: AdminInviteDraft | null;
}): Promise<CreateClientResult> {
  await requirePlatformAdmin();
  const code = normalizeClientCode(input.code);
  const name = input.name.trim();
  if (!code) throw new Error("Enter a Client ID code.");
  if (!/^[A-Z0-9_-]+$/.test(code)) {
    throw new Error("Client ID may only contain letters, numbers, hyphens, and underscores.");
  }
  if (!name) throw new Error("Enter a client name.");
  const orgProfile: OrgProfile = isOrgProfile(input.orgProfile) ? input.orgProfile : "fire_career";
  const teams = normalizeSeedTeams(input.teams);
  const ranks = normalizeSeedRanks(input.ranks);
  if (isSarOrgProfile(orgProfile) && teams && teams.length === 0) {
    throw new Error("Add at least one team, or remove the empty rows.");
  }
  const adminEmail = normalizeAuthEmail(input.adminInvite?.email ?? "");
  const hasAdminInvite = Boolean(adminEmail);
  if (hasAdminInvite && !adminEmail.includes("@")) {
    throw new Error("Enter a valid admin email address.");
  }

  const admin = createSupabaseServiceClient();
  const { data, error } = await admin
    .from("clients")
    .insert({
      code,
      name,
      is_active: true,
      org_profile: orgProfile,
      agency_display_name: input.agencyDisplayName?.trim() || name,
      onboarding_step: "modules",
    })
    .select("id")
    .single();
  if (error) throw new Error(supabaseErrorMessage(error));

  // Seeds modules, ranks, taskbooks, teams, incident catalogs, and permission levels by profile.
  const { error: seedError } = await admin.rpc("seed_client_permission_defaults", {
    p_client_id: data.id,
  });
  if (seedError) throw new Error(seedError.message);

  // Apply wizard customizations over the profile defaults.
  // Orgs without platoon shifts never keep shift-supervisor / swing-up flags.
  if (ranks) {
    const ranksForProfile = orgProfileUsesShifts(orgProfile)
      ? ranks
      : ranks.map((row) => ({ ...row, is_shift_supervisor: false, swing_up_eligible: false }));
    await replaceSeededRanks(data.id, ranksForProfile);
  }
  if (isSarOrgProfile(orgProfile) && teams) await replaceSeededTeams(data.id, teams);

  const adminInvite = hasAdminInvite
    ? await inviteClientAdmin({
        clientId: data.id,
        orgProfile,
        invite: {
          email: adminEmail,
          firstName: input.adminInvite?.firstName ?? "",
          lastName: input.adminInvite?.lastName ?? "",
        },
      })
    : null;

  const { data: created, error: createdError } = await admin
    .from("clients")
    .select(CLIENT_SELECT)
    .eq("id", data.id)
    .single();
  if (createdError) throw new Error(supabaseErrorMessage(createdError));

  revalidateClients();
  return { client: created as Client, adminInvite };
}

function parseOptionalNumber(value: string | number | null | undefined, label: string) {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) throw new Error(`${label} must be a number.`);
  return n;
}

export async function updateClientOpsSettings(input: {
  id: string;
  agencyDisplayName: string;
  timezone: string;
  defaultMapLat?: string | number | null;
  defaultMapLng?: string | number | null;
  defaultMapZoom?: string | number | null;
  completeOnboarding?: boolean;
}) {
  await requirePlatformAdmin();
  const lat = parseOptionalNumber(input.defaultMapLat, "Latitude");
  const lng = parseOptionalNumber(input.defaultMapLng, "Longitude");
  const zoom = parseOptionalNumber(input.defaultMapZoom, "Zoom");
  if (lat != null && (lat < -90 || lat > 90)) throw new Error("Latitude must be between -90 and 90.");
  if (lng != null && (lng < -180 || lng > 180)) {
    throw new Error("Longitude must be between -180 and 180.");
  }
  if ((lat == null) !== (lng == null)) throw new Error("Enter both latitude and longitude, or neither.");

  const patch: Record<string, unknown> = {
    agency_display_name: input.agencyDisplayName.trim() || null,
    timezone: input.timezone.trim() || "America/Los_Angeles",
    default_map_lat: lat,
    default_map_lng: lng,
    default_map_zoom: zoom,
  };
  if (input.completeOnboarding) {
    patch.onboarding_step = "done";
    patch.onboarding_completed_at = new Date().toISOString();
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("clients").update(patch).eq("id", input.id);
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidateClients();
}

export async function updateClient(input: {
  id: string;
  code?: string;
  name: string;
  isActive: boolean;
}) {
  await requirePlatformAdmin();
  const name = input.name.trim();
  if (!name) throw new Error("Enter a client name.");

  const patch: { name: string; is_active: boolean; code?: string } = {
    name,
    is_active: input.isActive,
  };

  if (input.code != null) {
    const code = normalizeClientCode(input.code);
    if (!code) throw new Error("Enter a Client ID code.");
    if (!/^[A-Z0-9_-]+$/.test(code)) {
      throw new Error("Client ID may only contain letters, numbers, hyphens, and underscores.");
    }
    patch.code = code;
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("clients").update(patch).eq("id", input.id);
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidateClients();
}

export async function setClientModuleEnabled(input: {
  clientId: string;
  moduleKey: string;
  enabled: boolean;
}) {
  await requirePlatformAdmin();
  if (!isClientModuleKey(input.moduleKey)) throw new Error("Unknown module.");

  const masterOrder = await loadPlatformModuleOrder();
  const supabase = await createSupabaseServerClient();
  const { data: existing, error: existingError } = await supabase
    .from("client_modules")
    .select("sort_order")
    .eq("client_id", input.clientId)
    .eq("module_key", input.moduleKey)
    .maybeSingle();
  if (existingError) throw new Error(supabaseErrorMessage(existingError));

  const masterIndex = masterModuleKeys(masterOrder).indexOf(input.moduleKey);
  const sortOrder = existing?.sort_order ?? (masterIndex >= 0 ? masterIndex + 1 : 99);

  const { error } = await supabase.from("client_modules").upsert(
    {
      client_id: input.clientId,
      module_key: input.moduleKey,
      enabled: input.enabled,
      sort_order: sortOrder,
    },
    { onConflict: "client_id,module_key" }
  );
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidateClients();
}
