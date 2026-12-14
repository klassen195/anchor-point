"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import {
  getAuthContext,
  getEffectiveAccessProfile,
  requireAdmin,
  requireUserProfile,
} from "@/lib/auth";
import { assertCapability, currentUserHasCapability } from "@/lib/capability-access";
import type { Profile } from "@/lib/training-lms-types";
import { isoDateLocal } from "@/lib/dates";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import {
  isMissingPersonnelTables,
  isMissingTrainingLmsTables,
  supabaseErrorMessage,
} from "@/lib/supabase/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  buildPersonnelCertificationStoragePath,
  buildPersonnelDocumentStoragePath,
  buildPersonnelTaskbookStoragePath,
  PERSONNEL_DOCUMENTS_BUCKET,
  sanitizePersonnelFileName,
  composePersonnelDisplayName,
  addYearsToDate,
  nextQualificationRenewalExpiry,
  effectiveRankPromotedOn,
  normalizeSwingUpRanks,
  isPersonnelSupervisorOf,
  EMS_CLEARANCE_NOT_SET_LABEL,
  type PersonnelShift,
} from "@/lib/personnel-types";
import { listShiftBattalionChiefIds, personHasSupervisorCoverage } from "@/lib/personnel";
import { swingUpRanks } from "@/lib/labels";
import { listPersonnelRanks } from "@/lib/ranks";
import { rankBehavior, swingUpRanksFromCatalog } from "@/lib/ranks-types";
import { listTaskbookTypes, findTaskbookTypeByName } from "@/lib/taskbooks";
import type { TaskbookTypeWithPrerequisites } from "@/lib/taskbook-types";
import {
  enrollUserInTaskbookPrograms,
  enrollUserInTaskbookProgramsByName,
} from "@/lib/taskbook-programs";
import { listRecognitionAwards } from "@/lib/recognition-awards";
import { normalizeAuthEmail } from "@/lib/auth-messages";
import { formatPhoneInput } from "@/lib/phone";
import { serializePostalAddress, parsePostalAddress } from "@/lib/address";
import {
  generateTemporaryPassword,
  withMustChangePassword,
} from "@/lib/auth-password";
import { isAdmin } from "@/lib/permissions";
import { replaceProfilePermissionLevels } from "@/lib/permission-levels";
import { isContactChannel, isMemberStatus } from "@/lib/member-status";

function throwIfDbError(error: PostgrestError | null) {
  if (!error) return;
  if (isMissingPersonnelTables(error) || isMissingTrainingLmsTables(error)) {
    throw new Error(
      "Personnel tables not set up yet. Run supabase/migrations/20260729420000_personnel_module.sql in the Supabase SQL editor."
    );
  }
  throw new Error(supabaseErrorMessage(error));
}

/** Resolve a same-tenant profile via the user-scoped client before service-role Auth Admin calls. */
async function requireTenantMemberProfile(userId: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, client_id, is_active")
    .eq("id", userId)
    .maybeSingle();
  throwIfDbError(error);
  if (!data) throw new Error("User not found.");
  return data;
}

async function upsertPersonnelPrivate(
  supabase: SupabaseClient,
  input: {
    profileId: string;
    clientId: string | null | undefined;
    homeAddress: string | null;
    emergencyContacts: string | null;
    hrInfo: string | null | undefined;
    anniversary: string | null;
    spouseName: string | null;
    spouseBirthday: string | null;
    kidsBirthdays: string | null;
    includeHrInfo: boolean;
  }
) {
  if (!input.clientId) {
    throw new Error("Your account is missing an organization. Sign out and sign back in.");
  }

  const row: Record<string, unknown> = {
    profile_id: input.profileId,
    client_id: input.clientId,
    home_address: input.homeAddress
      ? serializePostalAddress(parsePostalAddress(input.homeAddress))
      : null,
    emergency_contacts: input.emergencyContacts?.trim() || null,
    anniversary: input.anniversary || null,
    spouse_name: input.spouseName?.trim() || null,
    spouse_birthday: input.spouseBirthday || null,
    kids_birthdays: input.kidsBirthdays?.trim() || null,
  };
  if (input.includeHrInfo) {
    row.hr_info = input.hrInfo?.trim() || null;
  }

  const { error } = await supabase.from("personnel_private").upsert(row, { onConflict: "profile_id" });
  throwIfDbError(error);
}

async function assertCanEditPersonnelFile(profileId: string): Promise<{
  viewer: Profile;
  asAdmin: boolean;
}> {
  const viewer = await requireUserProfile();
  const access = await getEffectiveAccessProfile();
  if (isAdmin(viewer)) return { viewer, asAdmin: true };
  if (access.id === profileId && (await currentUserHasCapability("edit_own_personnel"))) {
    return { viewer, asAdmin: false };
  }
  throw new Error("You do not have permission to edit this personnel file.");
}

async function assertCanManagePersonnelLanguages(profileId: string): Promise<Profile> {
  const { viewer } = await assertCanEditPersonnelFile(profileId);
  return viewer;
}

function revalidatePersonnel(userId?: string) {
  revalidatePath("/personnel");
  revalidatePath("/admin");
  if (userId) {
    revalidatePath(`/personnel/${userId}`);
    revalidatePath(`/personnel/${userId}/edit`);
  }
}

function personnelFilePath(userId: string, section?: string | null) {
  const id = section?.replace(/^#/, "").trim();
  return id ? `/personnel/${userId}#${id}` : `/personnel/${userId}`;
}

function clearanceLevelNameFromRelation(
  value: { name?: string | null } | { name?: string | null }[] | null | undefined
) {
  if (!value) return null;
  const row = Array.isArray(value) ? value[0] : value;
  return row?.name?.trim() || null;
}

async function resolveEmsClearanceLevelSnapshot(
  supabase: SupabaseClient,
  clearanceLevelId: string | null,
  currentId?: string | null
) {
  if (!clearanceLevelId) {
    return { id: null as string | null, name: EMS_CLEARANCE_NOT_SET_LABEL };
  }

  const { data: level, error } = await supabase
    .from("ems_clearance_levels")
    .select("id, name, is_active")
    .eq("id", clearanceLevelId)
    .maybeSingle();
  throwIfDbError(error);
  if (!level) throw new Error("EMS clearance level not found.");
  if (!level.is_active && level.id !== currentId) {
    throw new Error("That clearance level is inactive.");
  }

  return {
    id: level.id as string,
    name: (level.name as string | null)?.trim() || EMS_CLEARANCE_NOT_SET_LABEL,
  };
}

export async function createPersonnelMember(input: {
  email: string;
  firstName?: string;
  lastName?: string;
  permissionLevelIds?: string[];
}) {
  await requireAdmin();
  const ctx = await getAuthContext();
  if (ctx.kind !== "authenticated") throw new Error("Not signed in.");

  const email = normalizeAuthEmail(input.email);
  if (!email) throw new Error("Enter a valid email address.");

  const firstName = input.firstName?.trim() || null;
  const lastName = input.lastName?.trim() || null;
  const displayName = composePersonnelDisplayName(firstName, lastName);
  // Prefer acting tenant (platform view-as / department switcher), not the operator home client.
  const clientId = ctx.clientId || ctx.profile.client_id;
  if (!clientId) throw new Error("Your account is missing an organization. Sign out and sign back in.");
  const supabase = await createSupabaseServerClient();
  let permissionLevelIds = [...new Set((input.permissionLevelIds ?? []).map((id) => id.trim()).filter(Boolean))];
  if (permissionLevelIds.length === 0) {
    const { data: defaultLevel, error: defaultError } = await supabase
      .from("permission_levels")
      .select("id")
      .order("is_default", { ascending: false })
      .order("sort_order", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (defaultError) throw new Error(defaultError.message);
    if (defaultLevel?.id) permissionLevelIds = [defaultLevel.id];
  }
  if (permissionLevelIds.length === 0) throw new Error("Create a permission level before adding members.");

  const { data: levels, error: levelError } = await supabase
    .from("permission_levels")
    .select("id")
    .in("id", permissionLevelIds);
  if (levelError) throw new Error(levelError.message);
  if ((levels?.length ?? 0) !== permissionLevelIds.length) throw new Error("Permission level not found.");

  const admin = createSupabaseServiceClient();

  // Create Auth user without sending email; a temporary password is issued from their file.
  // client_id must also go in user_metadata: GoTrue applies custom app_metadata
  // in a follow-up UPDATE, so the handle_new_user INSERT trigger never sees it.
  const userMetadata = {
    client_id: clientId,
    ...(firstName || lastName || displayName
      ? {
          first_name: firstName,
          last_name: lastName,
          display_name: displayName,
        }
      : {}),
  };
  const { data, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: false,
    app_metadata: { client_id: clientId },
    user_metadata: userMetadata,
  });

  if (error) {
    if (/already|registered|exists/i.test(error.message)) {
      throw new Error("A user with that email already exists.");
    }
    throw new Error(error.message?.trim() || "Could not create the sign-in account for this member.");
  }
  if (!data.user) throw new Error("Could not create user.");

  const userId = data.user.id;

  // Profile is created by handle_new_user; patch org/access fields via service role
  const profileFields = {
    display_name: displayName,
    first_name: firstName,
    last_name: lastName,
    email,
    client_id: clientId,
    invited_at: null as string | null,
  };

  const { error: updateError } = await admin.from("profiles").update(profileFields).eq("id", userId);

  if (updateError) {
    const { error: upsertError } = await admin.from("profiles").upsert(
      {
        id: userId,
        ...profileFields,
      },
      { onConflict: "id" }
    );
    if (upsertError) throw new Error(upsertError.message);
  }

  await replaceProfilePermissionLevels(admin, {
    profileId: userId,
    clientId,
    permissionLevelIds,
  });

  const approvedOn = new Date().toISOString().slice(0, 10);
  const dueOn = addYearsToDate(approvedOn, 1);
  // Use the signed-in client so RLS scopes taskbook types to the acting tenant.
  // Service-role inserts must set client_id explicitly (no JWT → set_row_client_id fails).
  const { rows: autoIssuedTypes } = await listTaskbookTypes(supabase, {
    activeOnly: true,
    withPrerequisites: false,
  });
  const autoIssued = autoIssuedTypes.filter((type) => type.auto_issued);
  if (autoIssued.length > 0) {
    const { error: taskbookError } = await admin.from("personnel_taskbooks").insert(
      autoIssued.map((type) => ({
        client_id: clientId,
        profile_id: userId,
        rank: type.name,
        status: "active",
        approved_on: approvedOn,
        due_on: dueOn,
        notes: "Issued automatically upon hire.",
        requested_by: userId,
        decided_by: null,
      }))
    );
    if (taskbookError && taskbookError.code !== "23505") {
      throw new Error(taskbookError.message);
    }

    for (const type of autoIssued) {
      const { programIds, error: enrollError } = await enrollUserInTaskbookPrograms({
        profileId: userId,
        clientId,
        taskbookTypeId: type.id,
      });
      if (enrollError) throw new Error(enrollError);
      for (const programId of programIds) {
        revalidatePath(`/programs/${programId}`);
      }
    }
  }

  revalidatePersonnel(userId);
  revalidatePath("/programs");
  redirect(`/personnel/${userId}/edit`);
}

export async function issueTemporaryPassword(input: { userId: string }) {
  await requireAdmin();

  const profile = await requireTenantMemberProfile(input.userId);
  if (profile.is_active === false) {
    throw new Error("Reactivate this account before issuing a password.");
  }

  const email = normalizeAuthEmail(profile.email ?? "");
  if (!email) throw new Error("This person needs an email address before you can issue a password.");

  const admin = createSupabaseServiceClient();
  const { data: authData, error: authLookupError } = await admin.auth.admin.getUserById(input.userId);
  if (authLookupError) throw new Error(authLookupError.message);
  if (!authData.user) throw new Error("Sign-in account not found.");

  const temporaryPassword = generateTemporaryPassword();
  const { error: updateAuthError } = await admin.auth.admin.updateUserById(input.userId, {
    password: temporaryPassword,
    email_confirm: true,
    app_metadata: withMustChangePassword(
      {
        ...authData.user.app_metadata,
        client_id: authData.user.app_metadata?.client_id ?? profile.client_id,
      },
      true
    ),
  });
  if (updateAuthError) throw new Error(updateAuthError.message);

  const supabase = await createSupabaseServerClient();
  const { error: updateError } = await supabase
    .from("profiles")
    .update({ invited_at: new Date().toISOString() })
    .eq("id", input.userId);
  throwIfDbError(updateError);

  revalidatePersonnel(input.userId);
  return { password: temporaryPassword };
}

export async function updatePersonnelProfile(input: {
  userId: string;
  firstName: string;
  lastName: string;
  rank: string | null;
  jobTitle: string | null;
  swingUp: string[];
  rankPromotedOn: string | null;
  employeeNumber: string | null;
  phone: string | null;
  hireDate: string | null;
  shift: "red" | "blue" | "green" | "white" | null;
  homeAddress: string | null;
  emergencyContacts: string | null;
  hrInfo: string | null;
  anniversary: string | null;
  spouseName: string | null;
  spouseBirthday: string | null;
  kidsBirthdays: string | null;
  primaryLocationId: string | null;
  supervisorId: string | null;
  mentorId: string | null;
  permissionLevelIds: string[];
  isAdmin: boolean;
  section?: string | null;
}) {
  const { viewer, asAdmin } = await assertCanEditPersonnelFile(input.userId);
  const access = await getEffectiveAccessProfile();
  if (asAdmin && input.userId === access.id && !input.isAdmin) {
    throw new Error("You cannot remove your own system admin access.");
  }
  if (input.supervisorId && input.supervisorId === input.userId) {
    throw new Error("A person cannot be their own supervisor.");
  }
  if (input.mentorId && input.mentorId === input.userId) {
    throw new Error("A person cannot be their own mentor.");
  }

  const firstName = input.firstName.trim() || null;
  const lastName = input.lastName.trim() || null;
  const displayName = composePersonnelDisplayName(firstName, lastName);

  const supabase = await createSupabaseServerClient();

  if (!asAdmin) {
    const { error } = await supabase
      .from("profiles")
      .update({
        display_name: displayName,
        first_name: firstName,
        last_name: lastName,
        phone: input.phone ? formatPhoneInput(input.phone.trim()) || null : null,
      })
      .eq("id", input.userId);
    throwIfDbError(error);
    await upsertPersonnelPrivate(supabase, {
      profileId: input.userId,
      clientId: viewer.client_id,
      homeAddress: input.homeAddress,
      emergencyContacts: input.emergencyContacts,
      hrInfo: undefined,
      anniversary: input.anniversary,
      spouseName: input.spouseName,
      spouseBirthday: input.spouseBirthday,
      kidsBirthdays: input.kidsBirthdays,
      includeHrInfo: false,
    });
    revalidatePersonnel(input.userId);
    redirect(personnelFilePath(input.userId, input.section));
  }

  const rank = input.rank?.trim() || null;
  const { rows: rankCatalog } = await listPersonnelRanks(supabase);
  const behavior = rankBehavior(rank, rankCatalog);
  const jobTitle = input.jobTitle?.trim() || null;
  const hireDate = input.hireDate || null;
  const rankPromotedOn = behavior.title_only
    ? null
    : effectiveRankPromotedOn(rank, input.rankPromotedOn || null, hireDate, rankCatalog);

  const swingUpOptions =
    rankCatalog.length > 0 ? swingUpRanksFromCatalog(rankCatalog) : [...swingUpRanks];

  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: displayName,
      first_name: firstName,
      last_name: lastName,
      rank,
      job_title: jobTitle,
      swing_up: (() => {
        const allowed = new Set<string>(swingUpOptions);
        const selected = input.swingUp
          .map((r) => r.trim())
          .filter((r) => r && allowed.has(r));
        const order = new Map<string, number>(swingUpOptions.map((name, index) => [name, index]));
        return [...selected].sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999));
      })(),
      rank_promoted_on: rankPromotedOn,
      employee_number: input.employeeNumber?.trim() || null,
      phone: input.phone ? formatPhoneInput(input.phone.trim()) || null : null,
      hire_date: hireDate,
      shift: input.shift,
      primary_location_id: input.primaryLocationId || null,
      supervisor_id: input.supervisorId || null,
      mentor_id: input.mentorId || null,
      is_admin: input.isAdmin,
    })
    .eq("id", input.userId);

  throwIfDbError(error);
  await upsertPersonnelPrivate(supabase, {
    profileId: input.userId,
    clientId: viewer.client_id,
    homeAddress: input.homeAddress,
    emergencyContacts: input.emergencyContacts,
    hrInfo: input.hrInfo,
    anniversary: input.anniversary,
    spouseName: input.spouseName,
    spouseBirthday: input.spouseBirthday,
    kidsBirthdays: input.kidsBirthdays,
    includeHrInfo: true,
  });
  await replaceProfilePermissionLevels(supabase, {
    profileId: input.userId,
    clientId: viewer.client_id,
    permissionLevelIds: input.permissionLevelIds,
  });
  revalidatePersonnel(input.userId);
  redirect(personnelFilePath(input.userId, input.section));
}

export async function updatePersonnelAvailability(input: {
  userId: string;
  memberStatus?: string;
  doNotPage: boolean;
  smsConsent: boolean;
  preferredContactChannel: string;
  awayUntil: string | null;
  awayNote: string;
}) {
  const { asAdmin } = await assertCanEditPersonnelFile(input.userId);
  if (!isContactChannel(input.preferredContactChannel)) throw new Error("Choose a contact channel.");

  let awayUntil: string | null = null;
  if (input.awayUntil?.trim()) {
    const parsed = new Date(`${input.awayUntil.trim()}T23:59:59`);
    if (Number.isNaN(parsed.getTime())) throw new Error("Use a valid away-until date.");
    awayUntil = parsed.toISOString();
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: readError } = await supabase
    .from("profiles")
    .select("sms_consent")
    .eq("id", input.userId)
    .maybeSingle();
  throwIfDbError(readError);

  const patch: Record<string, unknown> = {
    do_not_page: input.doNotPage,
    sms_consent: input.smsConsent,
    preferred_contact_channel: input.preferredContactChannel,
    away_until: awayUntil,
    away_note: input.awayNote.trim().slice(0, 200),
  };
  if (input.smsConsent && !existing?.sms_consent) patch.sms_consent_at = new Date().toISOString();
  if (!input.smsConsent) patch.sms_consent_at = null;
  if (asAdmin && input.memberStatus !== undefined) {
    if (!isMemberStatus(input.memberStatus)) throw new Error("Choose a member status.");
    patch.member_status = input.memberStatus;
  }

  const { error } = await supabase.from("profiles").update(patch).eq("id", input.userId);
  throwIfDbError(error);
  revalidatePersonnel(input.userId);
}

export async function setPersonnelActive(input: {
  userId: string;
  isActive: boolean;
  section?: string | null;
}) {
  const admin = await requireAdmin();
  if (input.userId === admin.id) {
    throw new Error("You cannot deactivate your own account.");
  }

  await requireTenantMemberProfile(input.userId);

  const supabase = await createSupabaseServerClient();
  const { data: updated, error } = await supabase
    .from("profiles")
    .update({ is_active: input.isActive })
    .eq("id", input.userId)
    .select("id")
    .maybeSingle();
  throwIfDbError(error);
  if (!updated) throw new Error("User not found.");

  const service = createSupabaseServiceClient();
  const { error: banError } = await service.auth.admin.updateUserById(input.userId, {
    ban_duration: input.isActive ? "none" : "876000h",
  });
  if (banError) {
    // Roll back profile flag if auth ban/unban failed
    await supabase.from("profiles").update({ is_active: !input.isActive }).eq("id", input.userId);
    throw new Error(banError.message);
  }

  revalidatePersonnel(input.userId);
  redirect(personnelFilePath(input.userId, input.section));
}

export async function deletePersonnelMember(input: { userId: string }) {
  const admin = await requireAdmin();
  if (input.userId === admin.id) {
    throw new Error("You cannot delete your own account.");
  }

  const supabase = await createSupabaseServerClient();
  const { data: target, error: lookupError } = await supabase
    .from("profiles")
    .select("id, display_name, first_name, last_name, email")
    .eq("id", input.userId)
    .maybeSingle();
  throwIfDbError(lookupError);
  if (!target) throw new Error("User not found.");

  // Auth delete cascades to profiles; RESTRICT FKs (e.g. maintenance, shift exchange) will block.
  const service = createSupabaseServiceClient();
  const { error: deleteError } = await service.auth.admin.deleteUser(input.userId);
  if (deleteError) {
    const message = deleteError.message || "Failed to delete user.";
    if (/foreign key|restrict|violates|referenced|database error deleting user/i.test(message)) {
      throw new Error(
        "This user cannot be deleted because other records still reference them. Deactivate the account instead."
      );
    }
    throw new Error(message);
  }

  revalidatePersonnel();
  redirect("/personnel");
}

export async function createPersonnelNote(input: {
  profileId: string;
  body: string;
}) {
  const admin = await requireAdmin();
  const body = input.body.trim();
  if (!body) throw new Error("Note text is required.");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("personnel_notes").insert({
    profile_id: input.profileId,
    body,
    created_by: admin.id,
  });
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function deletePersonnelNote(input: { id: string; profileId: string }) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("personnel_notes").delete().eq("id", input.id);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function createPersonnelCertification(input: {
  profileId: string;
  name: string;
  issuingAuthority?: string;
  issuedOn?: string;
  expiresOn?: string;
  notes?: string;
  fileName?: string | null;
  mimeType?: string | null;
  pdipEligible?: boolean;
}) {
  const admin = await requireAdmin();
  const name = input.name.trim();
  if (!name) throw new Error("Certification name is required.");

  const hasFile = Boolean(input.fileName?.trim());
  const fileName = hasFile ? sanitizePersonnelFileName(input.fileName!) : null;
  if (hasFile && !fileName) throw new Error("File name is required.");

  const certificationId = crypto.randomUUID();
  const storagePath =
    hasFile && fileName
      ? buildPersonnelCertificationStoragePath(input.profileId, certificationId, fileName)
      : null;

  const supabase = await createSupabaseServerClient();
  const sortOrder = await prependCertificationLayoutSortOrder(supabase, input.profileId);
  const { error } = await supabase.from("personnel_certifications").insert({
    id: certificationId,
    profile_id: input.profileId,
    name,
    issuing_authority: input.issuingAuthority?.trim() || null,
    issued_on: input.issuedOn || null,
    expires_on: input.expiresOn || null,
    notes: input.notes?.trim() || null,
    file_name: fileName,
    storage_path: storagePath,
    mime_type: hasFile ? input.mimeType?.trim() || null : null,
    sort_order: sortOrder,
    pdip_eligible: Boolean(input.pdipEligible),
    created_by: admin.id,
  });
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
  return { certificationId, storagePath };
}

export async function updatePersonnelCertification(input: {
  id: string;
  profileId: string;
  name: string;
  issuingAuthority?: string;
  issuedOn?: string;
  expiresOn?: string;
  notes?: string;
  /** When set with fileName, attach or replace the certification file. */
  fileName?: string | null;
  mimeType?: string | null;
  /** When true, remove any attached file. */
  removeFile?: boolean;
  pdipEligible?: boolean;
}) {
  await requireAdmin();
  const name = input.name.trim();
  if (!name) throw new Error("Certification name is required.");

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: existingError } = await supabase
    .from("personnel_certifications")
    .select("id, storage_path")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(existingError);
  if (!existing) throw new Error("Certification not found.");

  const patch: Record<string, string | number | boolean | null> = {
    name,
    issuing_authority: input.issuingAuthority?.trim() || null,
    issued_on: input.issuedOn || null,
    expires_on: input.expiresOn || null,
    notes: input.notes?.trim() || null,
  };
  if (input.pdipEligible !== undefined) {
    patch.pdip_eligible = Boolean(input.pdipEligible);
  }

  let storagePath: string | null = null;
  const attachingFile = Boolean(input.fileName?.trim()) && !input.removeFile;

  if (input.removeFile || attachingFile) {
    if (existing.storage_path) {
      await supabase.storage.from(PERSONNEL_DOCUMENTS_BUCKET).remove([existing.storage_path]);
    }
    if (input.removeFile) {
      patch.file_name = null;
      patch.storage_path = null;
      patch.mime_type = null;
    } else if (attachingFile) {
      const fileName = sanitizePersonnelFileName(input.fileName!);
      if (!fileName) throw new Error("File name is required.");
      storagePath = buildPersonnelCertificationStoragePath(input.profileId, input.id, fileName);
      patch.file_name = fileName;
      patch.storage_path = storagePath;
      patch.mime_type = input.mimeType?.trim() || null;
    }
  }

  const { error } = await supabase
    .from("personnel_certifications")
    .update(patch)
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
  return { storagePath };
}

export async function deletePersonnelCertification(input: {
  id: string;
  profileId: string;
  storagePath?: string | null;
}) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  let storagePath = input.storagePath ?? null;
  if (!storagePath) {
    const { data, error: fetchError } = await supabase
      .from("personnel_certifications")
      .select("storage_path")
      .eq("id", input.id)
      .eq("profile_id", input.profileId)
      .maybeSingle();
    throwIfDbError(fetchError);
    storagePath = data?.storage_path ?? null;
  }

  if (storagePath) {
    await supabase.storage.from(PERSONNEL_DOCUMENTS_BUCKET).remove([storagePath]);
  }

  const { error } = await supabase
    .from("personnel_certifications")
    .delete()
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

async function assertCanOrganizePersonnelCertifications(profileId: string) {
  const viewer = await requireUserProfile();
  const access = await getEffectiveAccessProfile();
  if (isAdmin(viewer) || access.id === profileId) return viewer;
  throw new Error("Not allowed to organize these certifications.");
}

async function certificationLayoutSortEdge(
  supabase: SupabaseClient,
  profileId: string,
  edge: "min" | "max"
) {
  const ascending = edge === "min";
  const [{ data: certs, error: certError }, { data: sections, error: sectionError }] =
    await Promise.all([
      supabase
        .from("personnel_certifications")
        .select("sort_order")
        .eq("profile_id", profileId)
        .order("sort_order", { ascending })
        .limit(1),
      supabase
        .from("personnel_certification_sections")
        .select("sort_order")
        .eq("profile_id", profileId)
        .order("sort_order", { ascending })
        .limit(1),
    ]);
  throwIfDbError(certError);
  throwIfDbError(sectionError);
  const certOrder = certs?.[0]?.sort_order;
  const sectionOrder = sections?.[0]?.sort_order;
  if (certOrder == null && sectionOrder == null) return null;
  if (certOrder == null) return sectionOrder as number;
  if (sectionOrder == null) return certOrder as number;
  return edge === "min" ? Math.min(certOrder, sectionOrder) : Math.max(certOrder, sectionOrder);
}

async function nextCertificationLayoutSortOrder(supabase: SupabaseClient, profileId: string) {
  const max = await certificationLayoutSortEdge(supabase, profileId, "max");
  return (max ?? -1) + 1;
}

async function prependCertificationLayoutSortOrder(supabase: SupabaseClient, profileId: string) {
  const min = await certificationLayoutSortEdge(supabase, profileId, "min");
  return min == null ? 0 : min - 1;
}

export async function createPersonnelCertificationSection(input: {
  profileId: string;
  name: string;
}) {
  await assertCanOrganizePersonnelCertifications(input.profileId);
  const name = input.name.trim();
  if (!name) throw new Error("Section name is required.");

  const supabase = await createSupabaseServerClient();
  const sortOrder = await nextCertificationLayoutSortOrder(supabase, input.profileId);
  const { error } = await supabase.from("personnel_certification_sections").insert({
    profile_id: input.profileId,
    name,
    sort_order: sortOrder,
  });
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function updatePersonnelCertificationSection(input: {
  id: string;
  profileId: string;
  name: string;
}) {
  await assertCanOrganizePersonnelCertifications(input.profileId);
  const name = input.name.trim();
  if (!name) throw new Error("Section name is required.");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("personnel_certification_sections")
    .update({ name })
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function deletePersonnelCertificationSection(input: {
  id: string;
  profileId: string;
}) {
  await assertCanOrganizePersonnelCertifications(input.profileId);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("personnel_certification_sections")
    .delete()
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function reorderPersonnelCertificationLayout(input: {
  profileId: string;
  orderedItems: { id: string; kind: "cert" | "section" }[];
}) {
  await assertCanOrganizePersonnelCertifications(input.profileId);
  const supabase = await createSupabaseServerClient();
  const service = createSupabaseServiceClient();

  const [{ data: certs, error: certError }, { data: sections, error: sectionError }] =
    await Promise.all([
      supabase.from("personnel_certifications").select("id").eq("profile_id", input.profileId),
      supabase
        .from("personnel_certification_sections")
        .select("id")
        .eq("profile_id", input.profileId),
    ]);
  throwIfDbError(certError);
  throwIfDbError(sectionError);

  const certIds = new Set((certs ?? []).map((row) => row.id as string));
  const sectionIds = new Set((sections ?? []).map((row) => row.id as string));
  const seen = new Set<string>();

  if (input.orderedItems.length !== certIds.size + sectionIds.size) {
    throw new Error("Certification layout is out of date. Refresh and try again.");
  }

  for (const item of input.orderedItems) {
    if (seen.has(item.id)) throw new Error("Certification layout is out of date. Refresh and try again.");
    seen.add(item.id);
    if (item.kind === "cert" && !certIds.has(item.id)) {
      throw new Error("Certification layout is out of date. Refresh and try again.");
    }
    if (item.kind === "section" && !sectionIds.has(item.id)) {
      throw new Error("Certification layout is out of date. Refresh and try again.");
    }
  }

  for (const [index, item] of input.orderedItems.entries()) {
    if (item.kind === "section") {
      const { error } = await supabase
        .from("personnel_certification_sections")
        .update({ sort_order: index })
        .eq("id", item.id)
        .eq("profile_id", input.profileId);
      throwIfDbError(error);
    } else {
      const { error } = await service
        .from("personnel_certifications")
        .update({ sort_order: index })
        .eq("id", item.id)
        .eq("profile_id", input.profileId);
      throwIfDbError(error);
    }
  }

  revalidatePersonnel(input.profileId);
}

async function assertCanAccessPersonnelFiles(profileId: string) {
  const viewer = await requireUserProfile();
  const access = await getEffectiveAccessProfile();
  if (isAdmin(viewer) || access.id === profileId) return viewer;

  const supabase = await createSupabaseServerClient();
  const { data: target, error } = await supabase
    .from("profiles")
    .select("id, supervisor_id, shift")
    .eq("id", profileId)
    .maybeSingle();
  throwIfDbError(error);
  const { rows: rankCatalog } = await listPersonnelRanks(supabase);
  if (!target || !isPersonnelSupervisorOf(access, target, rankCatalog)) {
    throw new Error("Not allowed to download this file.");
  }
  return viewer;
}

export async function getPersonnelCertificationDownloadUrl(input: {
  id: string;
  profileId: string;
}) {
  await assertCanAccessPersonnelFiles(input.profileId);

  const supabase = await createSupabaseServerClient();
  const { data: cert, error } = await supabase
    .from("personnel_certifications")
    .select("storage_path, profile_id")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(error);
  if (!cert?.storage_path) throw new Error("Certification file not found.");

  const { data, error: signedError } = await supabase.storage
    .from(PERSONNEL_DOCUMENTS_BUCKET)
    .createSignedUrl(cert.storage_path, 60);
  if (signedError) throw new Error(signedError.message);
  if (!data?.signedUrl) throw new Error("Could not create download link.");
  return { url: data.signedUrl };
}

export async function createPersonnelQualification(input: {
  profileId: string;
  qualificationId: string;
  earnedOn?: string;
  expiresOn?: string;
  notes?: string;
}) {
  const admin = await requireAdmin();
  const qualificationId = input.qualificationId.trim();
  if (!qualificationId) throw new Error("Select a qualification.");

  const supabase = await createSupabaseServerClient();

  const { data: qualification, error: qualificationError } = await supabase
    .from("qualifications")
    .select("id, is_active")
    .eq("id", qualificationId)
    .maybeSingle();
  throwIfDbError(qualificationError);
  if (!qualification) throw new Error("Qualification not found.");
  if (!qualification.is_active) throw new Error("That qualification is inactive.");

  const { error } = await supabase.from("personnel_qualifications").insert({
    profile_id: input.profileId,
    qualification_id: qualificationId,
    earned_on: input.earnedOn || null,
    expires_on: input.expiresOn || null,
    notes: input.notes?.trim() || null,
    created_by: admin.id,
  });
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function updatePersonnelQualification(input: {
  id: string;
  profileId: string;
  qualificationId: string;
  earnedOn?: string;
  expiresOn?: string;
  notes?: string;
}) {
  await requireAdmin();
  const qualificationId = input.qualificationId.trim();
  if (!qualificationId) throw new Error("Select a qualification.");

  const supabase = await createSupabaseServerClient();

  const { data: existing, error: existingError } = await supabase
    .from("personnel_qualifications")
    .select("id, qualification_id")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(existingError);
  if (!existing) throw new Error("Qualification assignment not found.");

  const { data: qualification, error: qualificationError } = await supabase
    .from("qualifications")
    .select("id, is_active")
    .eq("id", qualificationId)
    .maybeSingle();
  throwIfDbError(qualificationError);
  if (!qualification) throw new Error("Qualification not found.");
  if (!qualification.is_active && qualification.id !== existing.qualification_id) {
    throw new Error("That qualification is inactive.");
  }

  const { error } = await supabase
    .from("personnel_qualifications")
    .update({
      qualification_id: qualificationId,
      earned_on: input.earnedOn || null,
      expires_on: input.expiresOn || null,
      notes: input.notes?.trim() || null,
    })
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function deletePersonnelQualification(input: { id: string; profileId: string }) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("personnel_qualifications")
    .delete()
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function renewPersonnelQualification(input: { id: string; profileId: string }) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { data: existing, error: existingError } = await supabase
    .from("personnel_qualifications")
    .select("id, expires_on")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(existingError);
  if (!existing) throw new Error("Qualification assignment not found.");

  const { error } = await supabase
    .from("personnel_qualifications")
    .update({ expires_on: nextQualificationRenewalExpiry(existing.expires_on) })
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function setPersonnelEmsClearance(input: {
  profileId: string;
  clearanceLevelId: string | null;
  notes?: string;
}) {
  const admin = await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const clearanceLevelId = input.clearanceLevelId?.trim() || null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select(
      "ems_cleared_level_id, client_id, ems_cleared_level:ems_clearance_levels!profiles_ems_cleared_level_id_fkey(id, name)"
    )
    .eq("id", input.profileId)
    .maybeSingle();
  throwIfDbError(profileError);
  if (!profile) throw new Error("Personnel record not found.");

  const nextLevel = await resolveEmsClearanceLevelSnapshot(
    supabase,
    clearanceLevelId,
    profile.ems_cleared_level_id
  );
  const previousId = profile.ems_cleared_level_id ?? null;
  if (previousId === nextLevel.id) {
    revalidatePersonnel(input.profileId);
    return;
  }

  const { error } = await supabase
    .from("profiles")
    .update({ ems_cleared_level_id: nextLevel.id })
    .eq("id", input.profileId);
  throwIfDbError(error);

  const previousName =
    clearanceLevelNameFromRelation(
      profile.ems_cleared_level as { name?: string | null } | { name?: string | null }[] | null
    ) ?? (previousId ? "Unknown" : EMS_CLEARANCE_NOT_SET_LABEL);

  const service = createSupabaseServiceClient();
  const { error: logError } = await service.from("personnel_ems_clearance_log").insert({
    client_id: profile.client_id,
    profile_id: input.profileId,
    clearance_level_id: nextLevel.id,
    clearance_level_name: nextLevel.name,
    previous_clearance_level_name: previousName,
    granted_on: isoDateLocal(new Date()),
    notes: input.notes?.trim() || null,
    created_by: admin.id,
  });
  throwIfDbError(logError);
  revalidatePersonnel(input.profileId);
}

export async function createPersonnelEmsClearanceLogEntry(input: {
  profileId: string;
  clearanceLevelId: string | null;
  grantedOn?: string;
  notes?: string;
}) {
  const actor = await assertCapability("edit_ems_clearance_log");
  const supabase = await createSupabaseServerClient();
  const clearanceLevelId = input.clearanceLevelId?.trim() || null;
  const grantedOn = input.grantedOn?.trim() || isoDateLocal(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(grantedOn)) {
    throw new Error("Enter a valid date.");
  }

  const level = await resolveEmsClearanceLevelSnapshot(supabase, clearanceLevelId);
  const { error } = await supabase.from("personnel_ems_clearance_log").insert({
    profile_id: input.profileId,
    clearance_level_id: level.id,
    clearance_level_name: level.name,
    granted_on: grantedOn,
    notes: input.notes?.trim() || null,
    created_by: actor.id,
  });
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function updatePersonnelEmsClearanceLogEntry(input: {
  id: string;
  profileId: string;
  clearanceLevelId: string | null;
  grantedOn: string;
  notes?: string;
}) {
  await assertCapability("edit_ems_clearance_log");
  const supabase = await createSupabaseServerClient();
  const clearanceLevelId = input.clearanceLevelId?.trim() || null;
  const grantedOn = input.grantedOn.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(grantedOn)) {
    throw new Error("Enter a valid date.");
  }

  const { data: existing, error: existingError } = await supabase
    .from("personnel_ems_clearance_log")
    .select("id, clearance_level_id")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(existingError);
  if (!existing) throw new Error("Clearance log entry not found.");

  const level = await resolveEmsClearanceLevelSnapshot(
    supabase,
    clearanceLevelId,
    existing.clearance_level_id
  );
  const { error } = await supabase
    .from("personnel_ems_clearance_log")
    .update({
      clearance_level_id: level.id,
      clearance_level_name: level.name,
      granted_on: grantedOn,
      notes: input.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function deletePersonnelEmsClearanceLogEntry(input: { id: string; profileId: string }) {
  await assertCapability("edit_ems_clearance_log");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("personnel_ems_clearance_log")
    .delete()
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function createPersonnelEmsLicense(input: {
  profileId: string;
  emsLevelId: string;
  issuedOn?: string;
  expiresOn?: string;
  licenseNumber?: string;
  notes?: string;
}) {
  const admin = await requireAdmin();
  const emsLevelId = input.emsLevelId.trim();
  if (!emsLevelId) throw new Error("Select an EMS level.");

  const supabase = await createSupabaseServerClient();

  const { data: level, error: levelError } = await supabase
    .from("ems_levels")
    .select("id, is_active")
    .eq("id", emsLevelId)
    .maybeSingle();
  throwIfDbError(levelError);
  if (!level) throw new Error("EMS level not found.");
  if (!level.is_active) throw new Error("That EMS level is inactive.");

  const { error } = await supabase.from("personnel_ems_licenses").insert({
    profile_id: input.profileId,
    ems_level_id: emsLevelId,
    issued_on: input.issuedOn || null,
    expires_on: input.expiresOn || null,
    license_number: input.licenseNumber?.trim() || null,
    notes: input.notes?.trim() || null,
    created_by: admin.id,
  });
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function updatePersonnelEmsLicense(input: {
  id: string;
  profileId: string;
  emsLevelId: string;
  issuedOn?: string;
  expiresOn?: string;
  licenseNumber?: string;
  notes?: string;
}) {
  await requireAdmin();
  const emsLevelId = input.emsLevelId.trim();
  if (!emsLevelId) throw new Error("Select an EMS level.");

  const supabase = await createSupabaseServerClient();

  const { data: existing, error: existingError } = await supabase
    .from("personnel_ems_licenses")
    .select("id, ems_level_id")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(existingError);
  if (!existing) throw new Error("EMS license not found.");

  const { data: level, error: levelError } = await supabase
    .from("ems_levels")
    .select("id, is_active")
    .eq("id", emsLevelId)
    .maybeSingle();
  throwIfDbError(levelError);
  if (!level) throw new Error("EMS level not found.");
  if (!level.is_active && level.id !== existing.ems_level_id) {
    throw new Error("That EMS level is inactive.");
  }

  const { error } = await supabase
    .from("personnel_ems_licenses")
    .update({
      ems_level_id: emsLevelId,
      issued_on: input.issuedOn || null,
      expires_on: input.expiresOn || null,
      license_number: input.licenseNumber?.trim() || null,
      notes: input.notes?.trim() || null,
    })
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function deletePersonnelEmsLicense(input: { id: string; profileId: string }) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("personnel_ems_licenses")
    .delete()
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

async function assertRecognitionAward(awardId: string, options?: { allowInactive?: boolean }) {
  const supabase = await createSupabaseServerClient();
  const { rows, error } = await listRecognitionAwards(supabase, {
    activeOnly: !options?.allowInactive,
  });
  if (error) throw new Error(error.message);
  const award = rows.find((row) => row.id === awardId);
  if (!award) throw new Error("Select a valid award.");
  return supabase;
}

export async function createPersonnelRecognition(input: {
  profileId: string;
  awardId: string;
  awardedOn?: string;
  notes?: string;
}) {
  const admin = await requireAdmin();
  const supabase = await assertRecognitionAward(input.awardId);
  const { error } = await supabase.from("personnel_recognitions").insert({
    profile_id: input.profileId,
    award_id: input.awardId,
    awarded_on: input.awardedOn || null,
    notes: input.notes?.trim() || null,
    created_by: admin.id,
  });
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function updatePersonnelRecognition(input: {
  id: string;
  profileId: string;
  awardId: string;
  awardedOn?: string;
  notes?: string;
}) {
  await requireAdmin();
  const supabase = await assertRecognitionAward(input.awardId, { allowInactive: true });
  const { error } = await supabase
    .from("personnel_recognitions")
    .update({
      award_id: input.awardId,
      awarded_on: input.awardedOn || null,
      notes: input.notes?.trim() || null,
    })
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function deletePersonnelRecognition(input: { id: string; profileId: string }) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("personnel_recognitions")
    .delete()
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function createPersonnelLanguage(input: {
  profileId: string;
  name: string;
  notes?: string;
}) {
  const actor = await assertCanManagePersonnelLanguages(input.profileId);
  const name = input.name.trim();
  if (!name) throw new Error("Language name is required.");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("personnel_languages").insert({
    profile_id: input.profileId,
    name,
    notes: input.notes?.trim() || null,
    created_by: actor.id,
  });
  if (error?.code === "23505") {
    throw new Error("That language is already on this file.");
  }
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function updatePersonnelLanguage(input: {
  id: string;
  profileId: string;
  name: string;
  notes?: string;
}) {
  await assertCanManagePersonnelLanguages(input.profileId);
  const name = input.name.trim();
  if (!name) throw new Error("Language name is required.");

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: existingError } = await supabase
    .from("personnel_languages")
    .select("id, name, verified")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(existingError);

  const nameChanged =
    existing && existing.name.trim().toLowerCase() !== name.toLowerCase();
  const clearVerification = Boolean(existing?.verified && nameChanged);

  const { error } = await supabase
    .from("personnel_languages")
    .update({
      name,
      notes: input.notes?.trim() || null,
      ...(clearVerification
        ? { verified: false, verified_at: null, verified_by: null }
        : {}),
    })
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  if (error?.code === "23505") {
    throw new Error("That language is already on this file.");
  }
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function setPersonnelLanguageVerified(input: {
  id: string;
  profileId: string;
  verified: boolean;
}) {
  const actor = await assertCapability("verify_personnel_languages");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("personnel_languages")
    .update({
      verified: input.verified,
      verified_at: input.verified ? new Date().toISOString() : null,
      verified_by: input.verified ? actor.id : null,
    })
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function deletePersonnelLanguage(input: { id: string; profileId: string }) {
  await assertCanManagePersonnelLanguages(input.profileId);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("personnel_languages")
    .delete()
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function createPersonnelDocument(input: {
  profileId: string;
  title: string;
  fileName: string;
  mimeType?: string | null;
}) {
  const admin = await requireAdmin();
  const title = input.title.trim();
  if (!title) throw new Error("Document title is required.");
  const fileName = sanitizePersonnelFileName(input.fileName);
  if (!fileName) throw new Error("File name is required.");

  const supabase = await createSupabaseServerClient();
  const documentId = crypto.randomUUID();
  const storagePath = buildPersonnelDocumentStoragePath(input.profileId, documentId, fileName);

  const { error } = await supabase.from("personnel_documents").insert({
    id: documentId,
    profile_id: input.profileId,
    title,
    file_name: fileName,
    storage_path: storagePath,
    mime_type: input.mimeType?.trim() || null,
    uploaded_by: admin.id,
  });
  throwIfDbError(error);

  revalidatePersonnel(input.profileId);
  return { documentId, storagePath };
}

export async function deletePersonnelDocument(input: {
  id: string;
  profileId: string;
}) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { data: doc, error: lookupError } = await supabase
    .from("personnel_documents")
    .select("id, storage_path")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(lookupError);
  if (!doc) throw new Error("Document not found.");

  if (doc.storage_path) {
    await supabase.storage.from(PERSONNEL_DOCUMENTS_BUCKET).remove([doc.storage_path]);
  }

  const { error } = await supabase
    .from("personnel_documents")
    .delete()
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function getPersonnelDocumentDownloadUrl(input: {
  id: string;
  profileId: string;
}) {
  const profile = await requireUserProfile();
  const access = await getEffectiveAccessProfile();
  if (!profile.is_admin && access.id !== input.profileId) {
    throw new Error("Not allowed to download this document.");
  }

  const supabase = await createSupabaseServerClient();
  const { data: doc, error } = await supabase
    .from("personnel_documents")
    .select("storage_path, profile_id")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(error);
  if (!doc) throw new Error("Document not found.");

  const { data, error: signedError } = await supabase.storage
    .from(PERSONNEL_DOCUMENTS_BUCKET)
    .createSignedUrl(doc.storage_path, 60);
  if (signedError) throw new Error(signedError.message);
  if (!data?.signedUrl) throw new Error("Could not create download link.");
  return { url: data.signedUrl };
}

export async function assignProgramToUser(input: { userId: string; programId: string }) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { data: programModuleRows, error: moduleError } = await supabase
    .from("program_modules")
    .select("module_id")
    .eq("program_id", input.programId);
  throwIfDbError(moduleError);

  const moduleIds = (programModuleRows ?? []).map((row) => row.module_id);
  if (moduleIds.length === 0) {
    throw new Error("This program has no modules to enroll in.");
  }

  const enrolledAt = new Date().toISOString();
  const { error } = await supabase.from("module_enrollments").upsert(
    moduleIds.map((moduleId) => ({
      module_id: moduleId,
      user_id: input.userId,
      enrolled_at: enrolledAt,
    })),
    { onConflict: "module_id,user_id" }
  );
  throwIfDbError(error);

  revalidatePersonnel(input.userId);
  revalidatePath("/programs");
  revalidatePath("/programs");
  revalidatePath(`/programs/${input.programId}`);
}

export async function unassignProgramFromUser(input: { userId: string; programId: string }) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { data: programModuleRows, error: moduleError } = await supabase
    .from("program_modules")
    .select("module_id")
    .eq("program_id", input.programId);
  throwIfDbError(moduleError);

  const moduleIds = (programModuleRows ?? []).map((row) => row.module_id);
  if (moduleIds.length === 0) return;

  const { error } = await supabase
    .from("module_enrollments")
    .delete()
    .eq("user_id", input.userId)
    .in("module_id", moduleIds);
  throwIfDbError(error);

  revalidatePersonnel(input.userId);
  revalidatePath("/programs");
  revalidatePath("/programs");
  revalidatePath(`/programs/${input.programId}`);
}

export async function assignModuleToUser(input: { userId: string; moduleId: string; programId?: string }) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { error } = await supabase.from("module_enrollments").upsert(
    {
      module_id: input.moduleId,
      user_id: input.userId,
      enrolled_at: new Date().toISOString(),
    },
    { onConflict: "module_id,user_id" }
  );
  throwIfDbError(error);

  revalidatePersonnel(input.userId);
  revalidatePath("/programs");
  revalidatePath("/programs");
  if (input.programId) revalidatePath(`/programs/${input.programId}`);
}

export async function unassignModuleFromUser(input: {
  userId: string;
  moduleId: string;
  programId?: string;
}) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { error } = await supabase
    .from("module_enrollments")
    .delete()
    .eq("module_id", input.moduleId)
    .eq("user_id", input.userId);
  throwIfDbError(error);

  revalidatePersonnel(input.userId);
  revalidatePath("/programs");
  revalidatePath("/programs");
  if (input.programId) revalidatePath(`/programs/${input.programId}`);
}

async function loadTaskbookCatalog(supabase?: Awaited<ReturnType<typeof createSupabaseServerClient>>) {
  const client = supabase ?? (await createSupabaseServerClient());
  const { rows, error } = await listTaskbookTypes(client, {
    activeOnly: false,
    withPrerequisites: true,
  });
  throwIfDbError(error);
  return rows;
}

async function assertTaskbookType(
  rankInput: string,
  options?: { requireActive?: boolean; catalog?: TaskbookTypeWithPrerequisites[] }
) {
  const rank = rankInput.trim();
  if (!rank) throw new Error("Invalid taskbook.");
  const catalog = options?.catalog ?? (await loadTaskbookCatalog());
  const type = findTaskbookTypeByName(catalog, rank);
  if (!type) throw new Error("Invalid taskbook.");
  if (options?.requireActive !== false && !type.is_active) {
    throw new Error("That taskbook is no longer available.");
  }
  return type;
}

async function requireTaskbookDecider(profileId: string) {
  const viewer = await requireUserProfile();
  if (isAdmin(viewer)) return viewer;

  const supabase = await createSupabaseServerClient();
  const { data: target, error } = await supabase
    .from("profiles")
    .select("id, supervisor_id, shift")
    .eq("id", profileId)
    .maybeSingle();
  throwIfDbError(error);
  if (!target) throw new Error("Person not found.");
  const { rows: rankCatalog } = await listPersonnelRanks(supabase);
  if (!isPersonnelSupervisorOf(viewer, target, rankCatalog)) {
    throw new Error("Only this person's supervisor or a system admin can do that.");
  }
  return viewer;
}

async function grantSwingUpForRank(profileId: string, rank: string) {
  const admin = createSupabaseServiceClient();
  const { data: profile, error } = await admin
    .from("profiles")
    .select("swing_up, client_id")
    .eq("id", profileId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!profile) throw new Error("Person not found.");

  let swingUpOptions: string[] = [...swingUpRanks];
  if (profile.client_id) {
    const { data: catalog } = await admin
      .from("personnel_ranks")
      .select("name, sort_order")
      .eq("client_id", profile.client_id)
      .eq("is_active", true)
      .eq("swing_up_eligible", true)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (catalog && catalog.length > 0) {
      swingUpOptions = catalog.map((row) => row.name as string);
    }
  }

  if (!swingUpOptions.includes(rank)) return;

  const current = normalizeSwingUpRanks(profile.swing_up);
  if (current.includes(rank)) return;

  const allowed = new Set<string>(swingUpOptions);
  const next = [...current, rank].filter((r) => allowed.has(r));
  const order = new Map<string, number>(swingUpOptions.map((r, i) => [r, i]));
  next.sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999));

  const { error: updateError } = await admin
    .from("profiles")
    .update({ swing_up: next })
    .eq("id", profileId);
  if (updateError) throw new Error(updateError.message);
}

async function grantQualificationForCompletedTaskbook(input: {
  profileId: string;
  taskbookId: string;
  rank: string;
  completedOn: string;
  createdBy: string | null;
}) {
  const type = await assertTaskbookType(input.rank, { requireActive: false });
  const qualificationId = type.qualification_id;
  if (!qualificationId) return;

  const admin = createSupabaseServiceClient();
  const { data: existing, error: existingError } = await admin
    .from("personnel_qualifications")
    .select("id, source_taskbook_id")
    .eq("profile_id", input.profileId)
    .eq("qualification_id", qualificationId)
    .maybeSingle();
  if (existingError) throw new Error(existingError.message);

  if (existing) {
    if (existing.source_taskbook_id == null) {
      const { error: linkError } = await admin
        .from("personnel_qualifications")
        .update({ source_taskbook_id: input.taskbookId })
        .eq("id", existing.id);
      if (linkError) throw new Error(linkError.message);
    }
    return;
  }

  const { error: insertError } = await admin.from("personnel_qualifications").insert({
    profile_id: input.profileId,
    qualification_id: qualificationId,
    earned_on: input.completedOn,
    expires_on: null,
    source_taskbook_id: input.taskbookId,
    created_by: input.createdBy,
  });
  if (insertError) throw new Error(insertError.message);
}

export async function requestPersonnelTaskbook(input: {
  rank: string;
  notes?: string;
}) {
  const viewer = await requireUserProfile();
  const type = await assertTaskbookType(input.rank);
  if (type.auto_issued || !type.requestable) {
    throw new Error(
      type.auto_issued
        ? "That taskbook is issued automatically upon hire."
        : "That taskbook cannot be requested."
    );
  }
  const rank = type.name;

  const supabase = await createSupabaseServerClient();
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, supervisor_id, shift")
    .eq("id", viewer.id)
    .maybeSingle();
  throwIfDbError(profileError);
  if (!profile) throw new Error("Person not found.");

  const { hasSupervisor, error: coverageError } = await personHasSupervisorCoverage(
    supabase,
    profile
  );
  throwIfDbError(coverageError);
  if (!hasSupervisor) {
    throw new Error(
      "You need an assigned captain supervisor or a Battalion Chief on your shift before requesting a taskbook."
    );
  }

  const { error } = await supabase.from("personnel_taskbooks").insert({
    profile_id: viewer.id,
    rank,
    status: "requested",
    notes: input.notes?.trim() || null,
    requested_by: viewer.id,
  });

  if (error) {
    if (error.code === "23505") {
      throw new Error("You already have an open taskbook request or active book for that rank.");
    }
    throwIfDbError(error);
  }

  revalidatePersonnel(viewer.id);
  if (profile.supervisor_id) revalidatePersonnel(profile.supervisor_id);
  if (profile.shift) {
    const { ids: bcIds } = await listShiftBattalionChiefIds(
      supabase,
      profile.shift as PersonnelShift,
      viewer.id
    );
    for (const bcId of bcIds) revalidatePersonnel(bcId);
  }
  revalidatePath("/personnel/supervisor");
}

export async function approvePersonnelTaskbook(input: { id: string; profileId: string }) {
  const decider = await requireTaskbookDecider(input.profileId);
  const supabase = await createSupabaseServerClient();

  const { data: row, error: lookupError } = await supabase
    .from("personnel_taskbooks")
    .select("id, status, rank, client_id")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(lookupError);
  if (!row) throw new Error("Taskbook not found.");
  if (row.status !== "requested") throw new Error("Only requested taskbooks can be approved.");

  const approvedOn = new Date().toISOString().slice(0, 10);
  const dueOn = addYearsToDate(approvedOn, 1);

  const { error } = await supabase
    .from("personnel_taskbooks")
    .update({
      status: "active",
      approved_on: approvedOn,
      due_on: dueOn,
      denied_on: null,
      denial_reason: null,
      decided_by: decider.id,
    })
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);

  const clientId =
    (row.client_id as string | null) ??
    (await supabase.from("profiles").select("client_id").eq("id", input.profileId).maybeSingle())
      .data?.client_id;
  if (clientId && row.rank) {
    const { programIds, error: enrollError } = await enrollUserInTaskbookProgramsByName({
      profileId: input.profileId,
      clientId,
      taskbookTypeName: row.rank as string,
    });
    if (enrollError) throw new Error(enrollError);
    for (const programId of programIds) {
      revalidatePath(`/programs/${programId}`);
    }
  }

  revalidatePersonnel(input.profileId);
  revalidatePersonnel(decider.id);
  revalidatePath("/personnel/supervisor");
  revalidatePath("/programs");
}

export async function denyPersonnelTaskbook(input: {
  id: string;
  profileId: string;
  reason?: string;
}) {
  const decider = await requireTaskbookDecider(input.profileId);
  const supabase = await createSupabaseServerClient();

  const { data: row, error: lookupError } = await supabase
    .from("personnel_taskbooks")
    .select("id, status")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(lookupError);
  if (!row) throw new Error("Taskbook not found.");
  if (row.status !== "requested") throw new Error("Only requested taskbooks can be denied.");

  const { error } = await supabase
    .from("personnel_taskbooks")
    .update({
      status: "denied",
      denied_on: new Date().toISOString().slice(0, 10),
      denial_reason: input.reason?.trim() || null,
      decided_by: decider.id,
    })
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);

  revalidatePersonnel(input.profileId);
  revalidatePersonnel(decider.id);
  revalidatePath("/personnel/supervisor");
}

export async function issuePersonnelTaskbook(input: {
  profileId: string;
  rank: string;
  approvedOn?: string;
  dueOn?: string;
  notes?: string;
}) {
  const admin = await requireAdmin();
  const type = await assertTaskbookType(input.rank);
  const rank = type.name;
  const approvedOn = input.approvedOn || new Date().toISOString().slice(0, 10);
  const dueOn = input.dueOn || addYearsToDate(approvedOn, 1);
  if (dueOn < approvedOn) throw new Error("Due date must be on or after the approval date.");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("personnel_taskbooks").insert({
    profile_id: input.profileId,
    rank,
    status: "active",
    approved_on: approvedOn,
    due_on: dueOn,
    notes: input.notes?.trim() || null,
    requested_by: admin.id,
    decided_by: admin.id,
  });

  if (error) {
    if (error.code === "23505") {
      throw new Error("This person already has an open request or active taskbook for that rank.");
    }
    throwIfDbError(error);
  }

  const clientId =
    type.client_id ??
    (await supabase.from("profiles").select("client_id").eq("id", input.profileId).maybeSingle())
      .data?.client_id;
  if (clientId) {
    const { programIds, error: enrollError } = await enrollUserInTaskbookPrograms({
      profileId: input.profileId,
      clientId,
      taskbookTypeId: type.id,
    });
    if (enrollError) throw new Error(enrollError);
    for (const programId of programIds) {
      revalidatePath(`/programs/${programId}`);
    }
  }

  revalidatePersonnel(input.profileId);
  revalidatePath("/programs");
}

async function createTaskbookSignedUpload(storagePath: string) {
  const service = createSupabaseServiceClient();
  const { data, error } = await service.storage
    .from(PERSONNEL_DOCUMENTS_BUCKET)
    .createSignedUploadUrl(storagePath);
  if (error) throw new Error(error.message);
  if (!data?.token || !data.path) throw new Error("Could not create upload link.");
  return { storagePath: data.path, token: data.token };
}

export async function completePersonnelTaskbook(input: {
  id: string;
  profileId: string;
  completedOn?: string;
  fileName?: string | null;
  mimeType?: string | null;
  pdipEligible?: boolean;
}) {
  const decider = await requireTaskbookDecider(input.profileId);
  const supabase = await createSupabaseServerClient();

  const { data: row, error: lookupError } = await supabase
    .from("personnel_taskbooks")
    .select("id, status, rank")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(lookupError);
  if (!row) throw new Error("Taskbook not found.");
  if (row.status !== "active") throw new Error("Only active taskbooks can be completed.");

  const completedOn = input.completedOn || new Date().toISOString().slice(0, 10);
  const hasFile = Boolean(input.fileName?.trim());
  const fileName = hasFile ? sanitizePersonnelFileName(input.fileName!) : null;
  if (hasFile && !fileName) throw new Error("File name is required.");

  const storagePath =
    hasFile && fileName
      ? buildPersonnelTaskbookStoragePath(input.profileId, input.id, fileName)
      : null;

  const { error } = await supabase
    .from("personnel_taskbooks")
    .update({
      status: "completed",
      completed_on: completedOn,
      file_name: fileName,
      storage_path: storagePath,
      mime_type: hasFile ? input.mimeType?.trim() || null : null,
      pdip_eligible: Boolean(input.pdipEligible),
    })
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);

  await grantSwingUpForRank(input.profileId, row.rank);
  await grantQualificationForCompletedTaskbook({
    profileId: input.profileId,
    taskbookId: input.id,
    rank: row.rank,
    completedOn,
    createdBy: decider.id,
  });
  revalidatePersonnel(input.profileId);
  revalidatePath("/personnel/supervisor");

  if (!storagePath) return { storagePath: null as string | null, token: null as string | null };
  return createTaskbookSignedUpload(storagePath);
}

export async function updatePersonnelTaskbookCompletion(input: {
  id: string;
  profileId: string;
  completedOn?: string;
  fileName?: string | null;
  mimeType?: string | null;
  removeFile?: boolean;
  pdipEligible?: boolean;
}) {
  const viewer = await requireTaskbookDecider(input.profileId);
  const supabase = await createSupabaseServerClient();

  const { data: row, error: lookupError } = await supabase
    .from("personnel_taskbooks")
    .select("id, status, storage_path")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(lookupError);
  if (!row) throw new Error("Taskbook not found.");
  if (row.status !== "completed") {
    throw new Error("Only completed taskbooks can be updated this way.");
  }

  const patch: Record<string, string | boolean | null> = {};
  if (input.completedOn !== undefined) {
    if (!isAdmin(viewer)) {
      throw new Error("Only a system admin can change the completion date.");
    }
    const completedOn = input.completedOn.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(completedOn)) {
      throw new Error("Enter a valid completion date.");
    }
    patch.completed_on = completedOn;
  }
  if (input.pdipEligible !== undefined) {
    patch.pdip_eligible = Boolean(input.pdipEligible);
  }

  let storagePath: string | null = null;
  const attachingFile = Boolean(input.fileName?.trim()) && !input.removeFile;

  if (input.removeFile || attachingFile) {
    if (row.storage_path) {
      const service = createSupabaseServiceClient();
      await service.storage.from(PERSONNEL_DOCUMENTS_BUCKET).remove([row.storage_path]);
    }
    if (input.removeFile) {
      patch.file_name = null;
      patch.storage_path = null;
      patch.mime_type = null;
    } else if (attachingFile) {
      const fileName = sanitizePersonnelFileName(input.fileName!);
      if (!fileName) throw new Error("File name is required.");
      storagePath = buildPersonnelTaskbookStoragePath(input.profileId, input.id, fileName);
      patch.file_name = fileName;
      patch.storage_path = storagePath;
      patch.mime_type = input.mimeType?.trim() || null;
    }
  }

  if (Object.keys(patch).length === 0) {
    return { storagePath: null as string | null, token: null as string | null };
  }

  const { error } = await supabase
    .from("personnel_taskbooks")
    .update(patch)
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);

  revalidatePersonnel(input.profileId);
  revalidatePath("/personnel/supervisor");

  if (!storagePath) return { storagePath: null as string | null, token: null as string | null };
  return createTaskbookSignedUpload(storagePath);
}

export async function updatePersonnelTaskbookCompletedOn(input: {
  id: string;
  profileId: string;
  completedOn: string;
}) {
  await requireAdmin();
  return updatePersonnelTaskbookCompletion({
    id: input.id,
    profileId: input.profileId,
    completedOn: input.completedOn,
  });
}

export async function getPersonnelTaskbookDownloadUrl(input: {
  id: string;
  profileId: string;
}) {
  await assertCanAccessPersonnelFiles(input.profileId);

  const supabase = await createSupabaseServerClient();
  const { data: taskbook, error } = await supabase
    .from("personnel_taskbooks")
    .select("storage_path, profile_id")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(error);
  if (!taskbook?.storage_path) throw new Error("Taskbook file not found.");

  const service = createSupabaseServiceClient();
  const { data, error: signedError } = await service.storage
    .from(PERSONNEL_DOCUMENTS_BUCKET)
    .createSignedUrl(taskbook.storage_path, 60);
  if (signedError) throw new Error(signedError.message);
  if (!data?.signedUrl) throw new Error("Could not create download link.");
  return { url: data.signedUrl };
}

export async function deletePersonnelTaskbook(input: { id: string; profileId: string }) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { data, error: fetchError } = await supabase
    .from("personnel_taskbooks")
    .select("storage_path")
    .eq("id", input.id)
    .eq("profile_id", input.profileId)
    .maybeSingle();
  throwIfDbError(fetchError);

  if (data?.storage_path) {
    const service = createSupabaseServiceClient();
    await service.storage.from(PERSONNEL_DOCUMENTS_BUCKET).remove([data.storage_path]);
  }

  const { error } = await supabase
    .from("personnel_taskbooks")
    .delete()
    .eq("id", input.id)
    .eq("profile_id", input.profileId);
  throwIfDbError(error);
  revalidatePersonnel(input.profileId);
}

export async function setPersonnelTaskbookPrerequisiteCheck(input: {
  rank: string;
  prerequisiteId: string;
  checked: boolean;
}) {
  const viewer = await requireUserProfile();
  const type = await assertTaskbookType(input.rank, { requireActive: false });
  const rank = type.name;
  const prerequisiteId = input.prerequisiteId.trim();
  if (!prerequisiteId) throw new Error("Invalid prerequisite.");

  if (!type.prerequisites.some((item) => item.code === prerequisiteId)) {
    throw new Error("Unknown prerequisite for that taskbook.");
  }

  const supabase = await createSupabaseServerClient();

  if (input.checked) {
    const { error } = await supabase.from("personnel_taskbook_prerequisite_checks").upsert(
      {
        profile_id: viewer.id,
        rank,
        prerequisite_id: prerequisiteId,
        checked_at: new Date().toISOString(),
      },
      { onConflict: "profile_id,rank,prerequisite_id" }
    );
    throwIfDbError(error);
  } else {
    const { error } = await supabase
      .from("personnel_taskbook_prerequisite_checks")
      .delete()
      .eq("profile_id", viewer.id)
      .eq("rank", rank)
      .eq("prerequisite_id", prerequisiteId);
    throwIfDbError(error);
  }

  revalidatePersonnel(viewer.id);
}
