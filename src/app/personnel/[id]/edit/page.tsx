import { notFound, redirect } from "next/navigation";
import { getEffectiveAccessProfile, isAdmin, requireUserProfile } from "@/lib/auth";
import {
  fetchPersonnelCertifications,
  fetchPersonnelCertificationSections,
  fetchPersonnelDocuments,
  fetchPersonnelEmsLicenses,
  fetchPersonnelEmsClearanceLog,
  fetchPersonnelNotes,
  fetchPersonnelProfile,
  fetchPersonnelQualifications,
  fetchPersonnelRecognitions,
  fetchPersonnelLanguages,
  fetchPersonnelTaskbooks,
  fetchPersonnelTaskbookPrerequisiteChecks,
  fetchPersonnelTraining,
  fetchPersonnelYtdTrainingHours,
} from "@/lib/personnel";
import { personnelDisplayName } from "@/lib/personnel-types";
import type { Profile } from "@/lib/training-lms-types";
import { LOCATION_SELECT, type Location } from "@/lib/locations-types";
import { listEmsClearanceLevels } from "@/lib/ems-clearance-levels";
import { listEmsLevels } from "@/lib/ems-levels";
import { listPersonnelRanks } from "@/lib/ranks";
import { listRecognitionAwards } from "@/lib/recognition-awards";
import { listQualifications } from "@/lib/qualifications";
import { listTaskbookTypes } from "@/lib/taskbooks";
import { listPermissionLevels } from "@/lib/permission-levels";
import { loadCurrentClient } from "@/lib/clients-server";
import { orgProfileUsesShifts } from "@/lib/org-profiles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  isMissingEmsLevelsTable,
  isMissingPersonnelTables,
  isMissingTrainingLmsTables,
} from "@/lib/supabase/errors";
import { PersonnelDatabaseSetup } from "@/components/PersonnelDatabaseSetup";
import { PersonnelEditForm } from "@/components/PersonnelEditForm";
import { PersonnelBackToFileButton } from "@/components/PersonnelSectionNavButtons";
import { currentUserHasCapability } from "@/lib/capability-access";
import {
  MEMBER_AVAILABILITY_COLUMNS,
  isContactChannel,
  isMemberStatus,
} from "@/lib/member-status";
import {
  PersonnelAvailabilityCard,
  type PersonnelAvailability,
} from "@/components/PersonnelAvailabilityCard";

export default async function PersonnelEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const viewer = await requireUserProfile();
  const access = await getEffectiveAccessProfile();
  const { id } = await params;
  const asAdmin = isAdmin(viewer);
  const isSelf = access.id === id;
  const canEditOwn = await currentUserHasCapability("edit_own_personnel");

  if (!asAdmin && !(isSelf && canEditOwn)) {
    redirect(isSelf ? `/personnel/${id}` : "/personnel");
  }

  const supabase = await createSupabaseServerClient();
  const client = await loadCurrentClient();
  const usesShifts = orgProfileUsesShifts(client?.org_profile);
  const pdipEnabled = await currentUserHasCapability("access_pdip");
  const canVerifyLanguages = await currentUserHasCapability("verify_personnel_languages");

  const { profile, error } = await fetchPersonnelProfile(supabase, id);
  if (isMissingTrainingLmsTables(error) || isMissingPersonnelTables(error)) {
    return <PersonnelDatabaseSetup />;
  }
  if (error) throw error;
  if (!profile) notFound();
  if (profile.is_platform_operator && !viewer.is_platform_operator) notFound();

  const [
    { data: locations },
    { data: supervisors },
    { rows: certifications, error: certError },
    { rows: certificationSections, error: certSectionError },
    { rows: emsLicenses, error: emsLicensesError },
    { rows: emsClearanceLog, error: emsClearanceLogError },
    { rows: qualifications, error: qualificationsError },
    { rows: documents, error: docError },
    { rows: notes, error: notesError },
    { rows: taskbooks, error: taskbooksError },
    { rows: prerequisiteChecks, error: prereqError },
    { rows: recognitions, error: recognitionsError },
    { rows: languages, error: languagesError },
    { programs, error: trainingError },
    { hours: ytdHours, year: ytdYear, error: ytdError },
    { rows: qualificationCatalog, error: catalogError },
    { rows: taskbookCatalog, error: taskbookCatalogError },
    { rows: emsLevelCatalog, error: emsCatalogError },
    { rows: emsClearanceCatalog, error: emsClearanceCatalogError },
    { rows: rankCatalog, error: rankCatalogError },
    { rows: awardCatalog, error: awardCatalogError },
    { rows: permissionLevels, error: permissionLevelsError },
  ] = await Promise.all([
    supabase
      .from("locations")
      .select(LOCATION_SELECT)
      .eq("is_active", true)
      .order("sort_order")
      .order("name"),
    (() => {
      const keepIds = [profile.supervisor_id, profile.mentor_id].filter(
        (id): id is string => Boolean(id)
      );
      const activeOrKeep =
        keepIds.length > 0
          ? `is_active.eq.true,${keepIds.map((id) => `id.eq.${id}`).join(",")}`
          : "is_active.eq.true";
      return supabase
        .from("profiles")
        .select(
          "id, display_name, first_name, last_name, email, rank, swing_up, rank_promoted_on, is_admin, is_active, invited_at, created_at, employee_number, job_title, department, phone, hire_date, shift, primary_location_id, supervisor_id, mentor_id"
        )
        .or(activeOrKeep)
        .order("display_name", { ascending: true, nullsFirst: false });
    })(),
    fetchPersonnelCertifications(supabase, id, { withPreviewUrls: true }),
    fetchPersonnelCertificationSections(supabase, id),
    fetchPersonnelEmsLicenses(supabase, id),
    fetchPersonnelEmsClearanceLog(supabase, id),
    fetchPersonnelQualifications(supabase, id),
    fetchPersonnelDocuments(supabase, id),
    fetchPersonnelNotes(supabase, id),
    fetchPersonnelTaskbooks(supabase, id),
    fetchPersonnelTaskbookPrerequisiteChecks(supabase, id),
    fetchPersonnelRecognitions(supabase, id),
    fetchPersonnelLanguages(supabase, id),
    fetchPersonnelTraining(supabase, id),
    fetchPersonnelYtdTrainingHours(supabase, id),
    listQualifications(supabase, { activeOnly: true }),
    listTaskbookTypes(supabase, { withPrerequisites: true }),
    listEmsLevels(supabase, { activeOnly: true }),
    listEmsClearanceLevels(supabase, { activeOnly: true }),
    listPersonnelRanks(supabase, { activeOnly: true }),
    listRecognitionAwards(supabase),
    listPermissionLevels(supabase),
  ]);

  if (
    (certError && isMissingPersonnelTables(certError)) ||
    (certSectionError && isMissingPersonnelTables(certSectionError)) ||
    (emsLicensesError &&
      (isMissingPersonnelTables(emsLicensesError) || isMissingEmsLevelsTable(emsLicensesError))) ||
    (emsClearanceLogError && isMissingPersonnelTables(emsClearanceLogError)) ||
    (qualificationsError && isMissingPersonnelTables(qualificationsError)) ||
    (docError && isMissingPersonnelTables(docError)) ||
    (notesError && isMissingPersonnelTables(notesError)) ||
    (taskbooksError && isMissingPersonnelTables(taskbooksError)) ||
    (prereqError && isMissingPersonnelTables(prereqError)) ||
    (recognitionsError && isMissingPersonnelTables(recognitionsError)) ||
    (languagesError && isMissingPersonnelTables(languagesError)) ||
    (taskbookCatalogError &&
      (taskbookCatalogError.code === "PGRST205" ||
        taskbookCatalogError.message.includes("taskbook_types")))
  ) {
    return <PersonnelDatabaseSetup />;
  }
  if (certError) throw certError;
  if (certSectionError) throw certSectionError;
  if (emsLicensesError) throw emsLicensesError;
  if (emsClearanceLogError) throw emsClearanceLogError;
  if (qualificationsError) throw qualificationsError;
  if (docError) throw docError;
  if (notesError) throw notesError;
  if (taskbooksError) throw taskbooksError;
  if (prereqError) throw prereqError;
  if (recognitionsError) throw recognitionsError;
  if (languagesError) throw languagesError;
  if (trainingError) throw trainingError;
  if (ytdError) throw ytdError;
  if (catalogError) throw new Error(catalogError.message);
  if (taskbookCatalogError) throw new Error(taskbookCatalogError.message);
  if (emsCatalogError) throw new Error(emsCatalogError.message);
  if (emsClearanceCatalogError) throw new Error(emsClearanceCatalogError.message);
  if (rankCatalogError) throw new Error(rankCatalogError.message);
  if (awardCatalogError) throw new Error(awardCatalogError.message);
  if (permissionLevelsError) throw new Error(permissionLevelsError.message);

  const { data: allPrograms } = asAdmin
    ? await supabase.from("programs").select("id, title, status").order("title")
    : { data: [] as { id: string; title: string; status: string }[] };

  const { data: availabilityRow } = await supabase
    .from("profiles")
    .select(MEMBER_AVAILABILITY_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  const availability: PersonnelAvailability | null = availabilityRow
    ? {
        member_status: isMemberStatus(availabilityRow.member_status)
          ? availabilityRow.member_status
          : "active",
        do_not_page: Boolean(availabilityRow.do_not_page),
        sms_consent: Boolean(availabilityRow.sms_consent),
        preferred_contact_channel: isContactChannel(availabilityRow.preferred_contact_channel)
          ? availabilityRow.preferred_contact_channel
          : "sms",
        away_until: (availabilityRow.away_until as string | null) ?? null,
        away_note: (availabilityRow.away_note as string | null) ?? "",
      }
    : null;

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{asAdmin ? "Edit personnel" : "Edit my file"}</h1>
          <p className="mt-2 text-muted-foreground">{personnelDisplayName(profile)}</p>
        </div>
        <PersonnelBackToFileButton personId={id} />
      </div>

      {availability ? (
        <PersonnelAvailabilityCard userId={id} initial={availability} canEditStatus={asAdmin} />
      ) : null}

      <PersonnelEditForm
        person={profile}
        viewerId={access.id}
        locations={(locations ?? []) as Location[]}
        supervisors={(supervisors ?? []) as Profile[]}
        certifications={certifications}
        certificationSections={certificationSections}
        emsLicenses={emsLicenses}
        emsClearanceLog={emsClearanceLog}
        emsLevelCatalog={emsLevelCatalog}
        emsClearanceCatalog={emsClearanceCatalog}
        rankCatalog={rankCatalog}
        qualifications={qualifications}
        qualificationCatalog={qualificationCatalog}
        documents={documents}
        notes={notes}
        taskbooks={taskbooks}
        taskbookCatalog={taskbookCatalog}
        prerequisiteChecks={prerequisiteChecks}
        recognitions={recognitions}
        awardCatalog={awardCatalog}
        languages={languages}
        programs={programs}
        allPrograms={allPrograms ?? []}
        ytdHours={ytdHours}
        ytdYear={ytdYear}
        permissionLevels={permissionLevels}
        pdipEnabled={pdipEnabled}
        canVerifyLanguages={canVerifyLanguages}
        asAdminEditor={asAdmin}
        usesShifts={usesShifts}
      />
    </div>
  );
}
