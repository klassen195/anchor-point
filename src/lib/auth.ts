import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CHANGE_PASSWORD_PATH, userMustChangePassword } from "@/lib/auth-password";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasSupabaseSessionCookie } from "@/lib/supabase/session-cookie";
import { PROFILE_PERMISSION_LEVELS_EMBED } from "@/lib/permission-levels-types";
import { loadProfilePermissionLevels, parseProfilePermissionLevels } from "@/lib/permission-levels";
import { isMissingTrainingLmsTables } from "@/lib/supabase/errors";
import { hasRole, isAdmin } from "@/lib/permissions";
import { loadCapabilityMatrix } from "@/lib/capability-matrix";
import { profileHasCapability } from "@/lib/capabilities";
import { isPlatformAdminFromUser, isPlatformOperatorEligibleFromUser } from "@/lib/platform-admin";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import type { Profile } from "@/lib/training-lms-types";

export type AuthContext =
  | { kind: "unauthenticated" }
  | { kind: "missing_tables" }
  | { kind: "missing_profile"; userId: string }
  | {
      kind: "authenticated";
      profile: Profile;
      /** When set in Platform mode, capability/admin gates use this person's access. */
      viewAsProfile: Profile | null;
      clientId: string;
      isPlatformAdmin: boolean;
      isPlatformOperatorEligible: boolean;
      mustChangePassword: boolean;
    };

export { canAuthorTraining, hasRole, isAdmin, isRecruit } from "@/lib/permissions";

async function loadViewAsProfile(
  viewAsProfileId: string,
  actingClientId: string
): Promise<Profile | null> {
  const admin = createSupabaseServiceClient();
  const { data, error } = await admin
    .from("profiles")
    .select(`*, ${PROFILE_PERMISSION_LEVELS_EMBED}`)
    .eq("id", viewAsProfileId)
    .maybeSingle();

  if (error || !data) {
    if (error) {
      const fallback = await admin.from("profiles").select("*").eq("id", viewAsProfileId).maybeSingle();
      if (fallback.error || !fallback.data) return null;
      const row = fallback.data as Profile;
      if (
        row.client_id !== actingClientId ||
        row.is_platform_operator ||
        row.is_active === false
      ) {
        return null;
      }
      return {
        ...row,
        ...(await loadProfilePermissionLevels(admin, viewAsProfileId)),
      };
    }
    return null;
  }

  const parsed = {
    ...(data as Profile),
    ...parseProfilePermissionLevels(data as Parameters<typeof parseProfilePermissionLevels>[0]),
  };
  if (
    parsed.client_id !== actingClientId ||
    parsed.is_platform_operator ||
    parsed.is_active === false
  ) {
    return null;
  }
  return parsed;
}

export const getAuthContext = cache(async (): Promise<AuthContext> => {
  const cookieStore = await cookies();
  if (!hasSupabaseSessionCookie(cookieStore.getAll())) {
    return { kind: "unauthenticated" };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { kind: "unauthenticated" };

  const { data, error } = await supabase
    .from("profiles")
    .select(`*, ${PROFILE_PERMISSION_LEVELS_EMBED}`)
    .eq("id", user.id)
    .maybeSingle();

  if (error && isMissingTrainingLmsTables(error)) return { kind: "missing_tables" };

  let profile: Profile | null = null;
  if (error) {
    const fallback = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
    if (fallback.error && isMissingTrainingLmsTables(fallback.error)) return { kind: "missing_tables" };
    if (fallback.error) throw fallback.error;
    if (!fallback.data) {
      const admin = createSupabaseServiceClient();
      const privileged = await admin.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (privileged.error) throw privileged.error;
      if (!privileged.data) return { kind: "missing_profile", userId: user.id };
      profile = privileged.data as Profile;
    } else {
      profile = fallback.data as Profile;
    }
    Object.assign(profile, await loadProfilePermissionLevels(supabase, user.id));
  } else if (!data) {
    const admin = createSupabaseServiceClient();
    const privileged = await admin
      .from("profiles")
      .select(`*, ${PROFILE_PERMISSION_LEVELS_EMBED}`)
      .eq("id", user.id)
      .maybeSingle();
    if (privileged.error && isMissingTrainingLmsTables(privileged.error)) return { kind: "missing_tables" };
    if (privileged.error) {
      const fallback = await admin.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (fallback.error) throw fallback.error;
      if (!fallback.data) return { kind: "missing_profile", userId: user.id };
      profile = fallback.data as Profile;
      Object.assign(profile, await loadProfilePermissionLevels(admin, user.id));
    } else if (!privileged.data) {
      return { kind: "missing_profile", userId: user.id };
    } else {
      profile = {
        ...(privileged.data as Profile),
        ...parseProfilePermissionLevels(
          privileged.data as Parameters<typeof parseProfilePermissionLevels>[0]
        ),
      };
    }
  } else {
    profile = {
      ...(data as Profile),
      ...parseProfilePermissionLevels(data as Parameters<typeof parseProfilePermissionLevels>[0]),
    };
  }

  if (!profile) return { kind: "missing_profile", userId: user.id };

  if (profile.is_active === false) {
    await supabase.auth.signOut();
    redirect("/login?error=account_deactivated");
  }

  const isPlatformAdmin = isPlatformAdminFromUser(user);
  const isPlatformOperatorEligible =
    Boolean(profile.platform_operator_eligible) || isPlatformOperatorEligibleFromUser(user);
  let clientId =
    profile.client_id ||
    (typeof user.app_metadata?.client_id === "string" ? user.app_metadata.client_id : "");
  let viewAsProfile: Profile | null = null;

  // Only elevated platform mode uses acting-department / view-as overrides.
  if (isPlatformAdmin) {
    const { data: acting } = await supabase
      .from("platform_operator_context")
      .select("acting_client_id, view_as_profile_id")
      .eq("profile_id", user.id)
      .maybeSingle();
    if (acting?.acting_client_id) {
      clientId = acting.acting_client_id as string;
    }
    if (acting?.view_as_profile_id && clientId) {
      viewAsProfile = await loadViewAsProfile(acting.view_as_profile_id as string, clientId);
    }
  }

  if (!clientId) {
    await supabase.auth.signOut();
    redirect("/login?error=client_required");
  }

  // Keep operator identity (id/email) for writes; overlay view-as access flags/levels for gates.
  const accessProfile = viewAsProfile
    ? {
        ...profile,
        client_id: clientId,
        is_admin: Boolean(viewAsProfile.is_admin),
        is_platform_operator: false,
        platform_operator_eligible: isPlatformOperatorEligible,
        is_active: true,
        permission_level_ids: viewAsProfile.permission_level_ids,
        permission_levels: viewAsProfile.permission_levels,
      }
    : {
        ...profile,
        client_id: clientId,
        is_admin: Boolean(profile.is_admin) || isPlatformAdmin,
        is_platform_operator: Boolean(profile.is_platform_operator) || isPlatformAdmin,
        platform_operator_eligible: isPlatformOperatorEligible,
        is_active: true,
      };

  return {
    kind: "authenticated",
    profile: accessProfile,
    viewAsProfile,
    clientId,
    isPlatformAdmin,
    isPlatformOperatorEligible,
    mustChangePassword: userMustChangePassword(user),
  };
});

/** Profile used for nav/capability/admin gates (view-as person when active). */
export async function getEffectiveAccessProfile(): Promise<Profile> {
  const ctx = await getAuthContext();
  if (ctx.kind === "unauthenticated") redirect("/login");
  if (ctx.kind !== "authenticated") redirect("/");
  if (ctx.mustChangePassword) redirect(CHANGE_PASSWORD_PATH);
  return ctx.viewAsProfile ?? ctx.profile;
}

export async function requirePlatformAdmin(): Promise<Profile> {
  const ctx = await getAuthContext();
  if (ctx.kind === "unauthenticated") redirect("/login");
  if (ctx.kind !== "authenticated" || !ctx.isPlatformAdmin) redirect("/");
  if (ctx.mustChangePassword) redirect(CHANGE_PASSWORD_PATH);
  return ctx.profile;
}

export async function getCurrentUserProfile(): Promise<Profile | null> {
  const ctx = await getAuthContext();
  return ctx.kind === "authenticated" ? ctx.profile : null;
}

export async function requireUserProfile(options?: {
  allowMustChangePassword?: boolean;
}): Promise<Profile> {
  const ctx = await getAuthContext();
  if (ctx.kind === "unauthenticated") redirect("/login");
  if (ctx.kind === "missing_profile" || ctx.kind === "missing_tables") redirect("/");
  if (ctx.mustChangePassword && !options?.allowMustChangePassword) {
    redirect(CHANGE_PASSWORD_PATH);
  }
  return ctx.profile;
}

export async function requireRole(permissionLevelIds: string[]): Promise<Profile> {
  const profile = await requireUserProfile();
  const access = await getEffectiveAccessProfile();
  if (!hasRole(access, permissionLevelIds) && !isAdmin(access)) redirect("/");
  return profile;
}

export async function requireAdmin(): Promise<Profile> {
  const ctx = await getAuthContext();
  if (ctx.kind === "unauthenticated") redirect("/login");
  if (ctx.kind !== "authenticated") redirect("/");
  if (ctx.mustChangePassword) redirect(CHANGE_PASSWORD_PATH);
  if (!isAdmin(ctx.profile)) redirect("/");
  return ctx.profile;
}

export async function requireCaptainOrAdmin(): Promise<Profile> {
  const profile = await requireUserProfile();
  const access = await getEffectiveAccessProfile();
  if (isAdmin(access)) return profile;
  const { matrix } = await loadCapabilityMatrix();
  if (!profileHasCapability(access, "author_training", matrix)) redirect("/");
  return profile;
}
