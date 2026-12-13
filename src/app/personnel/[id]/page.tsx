import { notFound, redirect } from "next/navigation";
import { Users } from "lucide-react";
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
  fetchPendingTaskbookApprovals,
  fetchPersonnelTraining,
  fetchPersonnelYtdTrainingHours,
  personHasSupervisorCoverage,
} from "@/lib/personnel";
import {
  collectExpiringPersonnelItems,
  isCertExpired,
  isRankOnProbation,
  effectiveRankPromotedOn,
  formatSwingUpRanks,
  isTitleOnlyRank,
  personnelDisplayName,
  personnelShiftLabel,
  isPersonnelSupervisorOf,
  isPersonnelSupervisorOrMentorOf,
  familyDateEventLabel,
  familyDateTitle,
  rankShowsPromotionDate,
  listFamilyDates,
} from "@/lib/personnel-types";
import { permissionLevelName } from "@/lib/permission-levels";
import { getProfileCapabilities } from "@/lib/capability-access";
import { formatPhoneNumber } from "@/lib/phone";
import { formatPostalAddressDisplay } from "@/lib/address";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listEmsClearanceLevels } from "@/lib/ems-clearance-levels";
import { listEmsLevels } from "@/lib/ems-levels";
import { PersonnelCertificationsPanel } from "@/components/PersonnelCertificationsPanel";
import { PersonnelDatabaseSetup } from "@/components/PersonnelDatabaseSetup";
import { PersonnelDocumentsPanel } from "@/components/PersonnelDocumentsPanel";
import { PersonnelEmsPanel } from "@/components/PersonnelEmsPanel";
import { PersonnelExpiringNotifications } from "@/components/PersonnelExpiringNotifications";
import {
  PersonnelFieldGrid,
  PersonnelFileLayout,
  type PersonnelFileSection,
} from "@/components/PersonnelFileLayout";
import { PersonnelNotesPanel } from "@/components/PersonnelNotesPanel";
import { PersonnelQualificationsPanel } from "@/components/PersonnelQualificationsPanel";
import { PersonnelRecognitionsPanel } from "@/components/PersonnelRecognitionsPanel";
import { PersonnelLanguagesPanel } from "@/components/PersonnelLanguagesPanel";
import { PersonnelTaskbooksPanel } from "@/components/PersonnelTaskbooksPanel";
import { PersonnelTrainingPanel } from "@/components/PersonnelTrainingPanel";
import { PersonnelDirectoryButton, PersonnelEditButton } from "@/components/PersonnelSectionNavButtons";
import { IssueTemporaryPasswordButton } from "@/components/IssueTemporaryPasswordButton";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent } from "@/components/ui/Card";
import { formatDate } from "@/lib/dates";
import {
  isMissingEmsLevelsTable,
  isMissingPersonnelTables,
  isMissingTrainingLmsTables,
} from "@/lib/supabase/errors";
import { listQualifications } from "@/lib/qualifications";
import { listTaskbookTypes } from "@/lib/taskbooks";
import { listPersonnelRanks } from "@/lib/ranks";
import { listRecognitionAwards } from "@/lib/recognition-awards";

export default async function PersonnelDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const viewer = await requireUserProfile();
  const access = await getEffectiveAccessProfile();
  const canManage = isAdmin(viewer);
  const isSelf = access.id === id;

  const supabase = await createSupabaseServerClient();
  const { profile, error } = await fetchPersonnelProfile(supabase, id);

  if (isMissingTrainingLmsTables(error) || isMissingPersonnelTables(error)) {
    return <PersonnelDatabaseSetup />;
  }
  if (error) throw error;
  if (!profile) notFound();
  if (profile.is_platform_operator && !viewer.is_platform_operator) notFound();

  const { rows: rankCatalog } = await listPersonnelRanks(supabase);
  const isSupervisorOfPerson = isPersonnelSupervisorOf(access, profile, rankCatalog);
  if (!canManage && !isSelf && !isPersonnelSupervisorOrMentorOf(access, profile, rankCatalog)) {
    redirect(`/personnel/${access.id}`);
  }

  const [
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
    { rows: pendingApprovals, error: pendingError },
    { programs, error: trainingError },
    { hours: ytdHours, year: ytdYear, error: ytdError },
    { hasSupervisor, error: supervisorCoverageError },
    { rows: qualificationCatalog, error: catalogError },
    { rows: taskbookCatalog, error: taskbookCatalogError },
    { rows: emsLevelCatalog, error: emsCatalogError },
    { rows: emsClearanceCatalog, error: emsClearanceCatalogError },
    { rows: awardCatalog, error: awardCatalogError },
    viewerCaps,
  ] = await Promise.all([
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
    isSelf
      ? fetchPendingTaskbookApprovals(supabase, access)
      : Promise.resolve({ rows: [], error: null }),
    fetchPersonnelTraining(supabase, id),
    fetchPersonnelYtdTrainingHours(supabase, id),
    personHasSupervisorCoverage(supabase, profile),
    listQualifications(supabase, { activeOnly: true }),
    listTaskbookTypes(supabase, { withPrerequisites: true }),
    listEmsLevels(supabase, { activeOnly: true }),
    listEmsClearanceLevels(supabase, { activeOnly: true }),
    listRecognitionAwards(supabase),
    getProfileCapabilities(viewer),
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
    (pendingError && isMissingPersonnelTables(pendingError)) ||
    (supervisorCoverageError && isMissingPersonnelTables(supervisorCoverageError)) ||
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
  if (awardCatalogError) throw awardCatalogError;
  if (recognitionsError) throw recognitionsError;
  if (languagesError) throw languagesError;
  if (pendingError) throw pendingError;
  if (trainingError) throw trainingError;
  if (ytdError) throw ytdError;
  if (supervisorCoverageError) throw supervisorCoverageError;
  if (catalogError) throw new Error(catalogError.message);
  if (taskbookCatalogError) throw new Error(taskbookCatalogError.message);
  if (emsCatalogError) throw new Error(emsCatalogError.message);
  if (emsClearanceCatalogError) throw new Error(emsClearanceCatalogError.message);

  const canEditOwnFile = isSelf && viewerCaps.edit_own_personnel;
  const canEditFile = canManage || canEditOwnFile;
  const canManageLanguages = canManage || canEditOwnFile;

  const { data: allPrograms } = canManage
    ? await supabase.from("programs").select("id, title, status").order("title")
    : { data: [] as { id: string; title: string; status: string }[] };

  const expiredCount = certifications.filter((c) => isCertExpired(c.expires_on)).length;
  const expiringItems = collectExpiringPersonnelItems(
    { certifications, emsLicenses, qualifications },
    { withinMonths: 6 }
  );

  const demographicsRows = [
    { label: "First name", value: profile.first_name?.trim() || "—" },
    { label: "Last name", value: profile.last_name?.trim() || "—" },
    { label: "Email", value: profile.email || "—" },
    { label: "Phone", value: formatPhoneNumber(profile.phone) },
    { label: "Home address", value: formatPostalAddressDisplay(profile.home_address), fullWidth: true },
    {
      label: "Emergency contact(s)",
      value: profile.emergency_contacts || "—",
      fullWidth: true,
    },
    { label: "HR info", value: profile.hr_info || "—", fullWidth: true },
  ];

  const familyDates = listFamilyDates(profile);

  const rankPromotedOn = effectiveRankPromotedOn(
    profile.rank,
    profile.rank_promoted_on,
    profile.hire_date,
    rankCatalog
  );
  const onProbation = isRankOnProbation(profile.rank, rankPromotedOn);

  const workRows = [
    ...(profile.rank && !isTitleOnlyRank(profile.rank)
      ? [
          {
            label: "Rank",
            value: (
              <span className="inline-flex flex-wrap items-center gap-2">
                <span>{profile.rank}</span>
                {onProbation ? (
                  <Badge
                    variant="outline"
                    className="border-amber-300 bg-amber-50 text-amber-900"
                  >
                    Probation
                  </Badge>
                ) : null}
              </span>
            ),
          },
        ]
      : []),
    ...(rankShowsPromotionDate(profile.rank, rankCatalog)
      ? [
          {
            label: "Promoted to this rank",
            value: formatDate(rankPromotedOn),
          },
        ]
      : []),
    ...(profile.job_title?.trim()
      ? [{ label: "Title", value: profile.job_title, fullWidth: true as const }]
      : []),
    {
      label: "Swing up",
      value: formatSwingUpRanks(profile.swing_up),
      fullWidth: true as const,
    },
    { label: "Shift", value: personnelShiftLabel(profile.shift) },
    { label: "Station", value: profile.primary_location?.name || "—" },
    {
      label: "Supervisor",
      value: profile.supervisor ? personnelDisplayName(profile.supervisor) : "—",
      fullWidth: true as const,
    },
    {
      label: "Mentor",
      value: profile.mentor ? personnelDisplayName(profile.mentor) : "—",
      fullWidth: true as const,
    },
    { label: "Employee #", value: profile.employee_number || "—" },
    { label: "Hire date", value: formatDate(profile.hire_date) },
  ];

  const securityRows = [
    { label: "Permission levels", value: permissionLevelName(profile.permission_levels) },
    { label: "System admin", value: profile.is_admin ? "Yes" : "No" },
  ];

  const sections: PersonnelFileSection[] = [
    {
      id: "demographics",
      label: "Demographics",
      content: (
        <Card>
          <CardContent className="space-y-6 pt-6">
            <PersonnelFieldGrid rows={demographicsRows} />
            <div className="space-y-3 border-t pt-6">
              <h3 className="text-sm font-medium">Languages spoken</h3>
              <PersonnelLanguagesPanel
                profileId={id}
                languages={languages}
                canManage={canManageLanguages}
                canVerify={viewerCaps.verify_personnel_languages}
                pdipEnabled={viewerCaps.access_pdip}
              />
            </div>
            <div className="space-y-3 border-t pt-6">
              <h3 className="text-sm font-medium">Family</h3>
              {familyDates.length === 0 ? (
                <p className="text-sm text-muted-foreground">No family info recorded.</p>
              ) : (
                <ul className="space-y-3">
                  {familyDates.map((item) => {
                    const familyRole = familyDateEventLabel(item);
                    const dateLabel = item.date ? formatDate(item.date) : null;
                    // When the title is already the role (no name), don't repeat it in the detail.
                    const detailParts =
                      item.name || item.role === "anniversary"
                        ? [item.name ? familyRole : null, dateLabel]
                        : [dateLabel];
                    const detail = detailParts.filter(Boolean).join(" · ");
                    return (
                      <li key={`${item.role}-${item.name ?? ""}-${item.date ?? ""}`}>
                        <p className="text-sm font-medium">{familyDateTitle(item)}</p>
                        {detail ? (
                          <p className="text-sm text-muted-foreground">{detail}</p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      ),
    },
    {
      id: "work",
      label: "Work",
      content: (
        <Card className="max-w-2xl">
          <CardContent className="pt-6">
            <PersonnelFieldGrid rows={workRows} variant="compact" />
          </CardContent>
        </Card>
      ),
    },
    {
      id: "ems",
      label: "EMS",
      content: (
        <Card>
          <CardContent className="pt-6">
            <PersonnelEmsPanel
              profileId={id}
              licenses={emsLicenses}
              licenseCatalog={emsLevelCatalog}
              clearanceCatalog={emsClearanceCatalog}
              clearedLevelId={profile.ems_cleared_level_id}
              clearedLevel={profile.ems_cleared_level}
              clearanceLog={emsClearanceLog}
              canManage={canManage}
              canEditLog={viewerCaps.edit_ems_clearance_log}
            />
          </CardContent>
        </Card>
      ),
    },
    {
      id: "certifications",
      label: "Certifications",
      content: (
        <Card>
          <CardContent className="pt-6">
            <PersonnelCertificationsPanel
              profileId={id}
              certifications={certifications}
              sections={certificationSections}
              canManage={canManage}
              canOrganize={canManage || isSelf}
              pdipEnabled={viewerCaps.access_pdip}
            />
          </CardContent>
        </Card>
      ),
    },
    {
      id: "qualifications",
      label: "Qualifications",
      content: (
        <Card>
          <CardContent className="pt-6">
            <PersonnelQualificationsPanel
              profileId={id}
              qualifications={qualifications}
              catalog={qualificationCatalog}
              canManage={canManage}
            />
          </CardContent>
        </Card>
      ),
    },
    ...(profile.rank
      ? [
          {
            id: "taskbooks" as const,
            label: "Taskbooks",
            content: (
              <PersonnelTaskbooksPanel
                profileId={id}
                taskbooks={taskbooks}
                catalog={taskbookCatalog}
                prerequisiteChecks={prerequisiteChecks}
                pendingApprovals={isSelf ? pendingApprovals : []}
                canRequest={isSelf}
                canCheckPrerequisites={isSelf}
                canDecide={canManage || isSupervisorOfPerson}
                canIssue={canManage}
                hasSupervisor={hasSupervisor}
                pdipEnabled={viewerCaps.access_pdip}
              />
            ),
          },
        ]
      : []),
    {
      id: "recognitions",
      label: "Recognitions",
      content: (
        <Card>
          <CardContent className="pt-6">
            <PersonnelRecognitionsPanel
              profileId={id}
              recognitions={recognitions}
              awardCatalog={awardCatalog}
              canManage={canManage}
            />
          </CardContent>
        </Card>
      ),
    },
    ...(canManage
      ? [
          {
            id: "security" as const,
            label: "Security",
            content: (
              <Card>
                <CardContent className="space-y-6 pt-6">
                  <PersonnelFieldGrid rows={securityRows} />
                  <div className="space-y-3 border-t pt-6">
                    <div>
                      <p className="text-sm font-medium">Temporary password</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Share it with them directly; it will not be emailed. They will have to
                        change it on first sign-in.
                      </p>
                    </div>
                    {profile.is_active !== false && profile.email ? (
                      <IssueTemporaryPasswordButton
                        userId={profile.id}
                        hasPasswordIssued={Boolean(profile.invited_at)}
                      />
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        {profile.is_active === false
                          ? "Reactivate this account before issuing a temporary password."
                          : "Add an email address before issuing a temporary password."}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            ),
          },
        ]
      : []),
    {
      id: "training",
      label: "Training",
      content: (
        <PersonnelTrainingPanel
          profileId={id}
          programs={programs}
          allPrograms={allPrograms ?? []}
          canManage={canManage}
          ytdHours={ytdHours}
          ytdYear={ytdYear}
        />
      ),
    },
    {
      id: "documents",
      label: "Documents",
      content: (
        <Card>
          <CardContent className="pt-6">
            <PersonnelDocumentsPanel
              profileId={id}
              documents={documents}
              canManage={canManage}
            />
          </CardContent>
        </Card>
      ),
    },
    {
      id: "notes",
      label: "Notes",
      content: (
        <Card>
          <CardContent className="pt-6">
            <PersonnelNotesPanel profileId={id} notes={notes} canManage={canManage} />
          </CardContent>
        </Card>
      ),
    },
  ];

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <Users className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold">{personnelDisplayName(profile)}</h1>
            <PersonnelExpiringNotifications items={expiringItems} withinMonths={6} />
          </div>
          {profile.email ? (
            <p className="text-lg text-muted-foreground">{profile.email}</p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {profile.is_active === false ? <Badge variant="outline">Inactive</Badge> : null}
            {!profile.invited_at ? <Badge variant="outline">No password issued</Badge> : null}
            {profile.is_admin ? <Badge variant="outline">System admin</Badge> : null}
            {profile.rank && !isTitleOnlyRank(profile.rank) ? (
              <Badge variant="outline">{profile.rank}</Badge>
            ) : null}
            {profile.job_title?.trim() ? (
              <Badge variant="outline">{profile.job_title}</Badge>
            ) : null}
            {profile.rank && onProbation ? (
              <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-900">
                Probation
              </Badge>
            ) : null}
            {expiredCount > 0 ? (
              <Badge className="bg-destructive text-destructive-foreground">
                {expiredCount} expired certification{expiredCount === 1 ? "" : "s"}
              </Badge>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <PersonnelDirectoryButton />
          {canEditFile ? <PersonnelEditButton personId={id} /> : null}
        </div>
      </div>

      <PersonnelFileLayout sections={sections} />
    </div>
  );
}
