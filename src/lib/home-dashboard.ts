import type { SupabaseClient } from "@supabase/supabase-js";
import {
  approvalCommitteeBodyLabel,
  approvalDocTypeLabel,
  approvalStageLabel,
  daysInApprovalStageLabel,
  groupStageMemberIds,
  isWaitingOnApprovalUser,
  APPROVAL_COMMITTEE_MEMBER_SELECT,
  APPROVAL_DOCUMENT_LIST_SELECT,
  APPROVAL_STAGE_MEMBER_SELECT,
  type ApprovalCommitteeMember,
  type ApprovalDocument,
  type ApprovalProfileSummary,
  type ApprovalStageMember,
} from "@/lib/approval-tracker-types";
import { assetDisplayLabel, type ApparatusType } from "@/lib/assets-types";
import type { AppCapability } from "@/lib/capabilities";
import {
  DEFAULT_WEATHER_LOCATION,
  HOME_WIDGET_CATALOG,
  parseHomeWidgetTypes,
  type ActiveCalloutItem,
  type ApparatusOosItem,
  type ApprovalQueueItem,
  type ExpiringCredentialItem,
  type FlagLevel,
  type FlagSnapshot,
  type HomeDashboardPayload,
  type HomeWidgetCatalogItem,
  type HomeWidgetType,
  type OpenTaskbookItem,
} from "@/lib/home-dashboard-types";
import {
  CALLOUT_RESPONSE_LABELS,
  CALLOUT_URGENCY_LABELS,
} from "@/lib/callouts-types";
import { loadMyActiveCallouts } from "@/lib/my-active-callouts";
import { apparatusTypeLabel } from "@/lib/labels";
import { loadCdcSouthValleysFireDanger } from "@/lib/cdc-fire-danger";
import { loadNwsFlagAlerts, loadNwsWeather } from "@/lib/nws-weather";
import { loadFlagMastStatus } from "@/lib/flag-mast";
import {
  fetchPersonnelCertifications,
  fetchPersonnelEmsLicenses,
  fetchPersonnelQualifications,
  fetchPersonnelTaskbooks,
} from "@/lib/personnel";
import {
  collectExpiringPersonnelItems,
  expiringItemKindLabel,
  expiringWhenLabel,
  isTaskbookOverdue,
  personnelDisplayName,
  taskbookStatusLabel,
  taskbookTimeLeftLabel,
  type PersonnelTaskbook,
} from "@/lib/personnel-types";
import { isAdmin } from "@/lib/permissions";
import {
  isMissingApprovalTrackerTables,
  isMissingAssetsTable,
  isMissingHomeDashboardTables,
  isMissingPersonnelTables,
} from "@/lib/supabase/errors";
import type { Profile } from "@/lib/training-lms-types";

function availableWidgetTypes(caps: Record<AppCapability, boolean>): HomeWidgetType[] {
  const types: HomeWidgetType[] = ["weather", "fire_danger", "flag_mast"];
  if (caps.view_apparatus || caps.view_fleet || caps.manage_assets) types.push("apparatus_oos");
  if (caps.approval_tracker) types.push("approvals_queue");
  types.push("open_taskbooks");
  types.push("expiring_credentials");
  if (caps.access_callouts) types.push("active_callouts");
  return types;
}

/** Keep callouts visible even when a saved layout predates the widget. */
function withCalloutsWidget(widgets: HomeWidgetType[], available: HomeWidgetType[]): HomeWidgetType[] {
  if (!available.includes("active_callouts") || widgets.includes("active_callouts")) return widgets;
  return ["active_callouts", ...widgets];
}

function catalogFor(types: HomeWidgetType[]): HomeWidgetCatalogItem[] {
  return types.map((type) => ({ type, ...HOME_WIDGET_CATALOG[type] }));
}

function greetingName(profile: Profile) {
  const first = profile.first_name?.trim();
  if (first) return first;
  const display = profile.display_name?.trim();
  if (display) return display.split(/\s+/)[0] ?? display;
  return "there";
}

async function loadLayout(
  supabase: SupabaseClient,
  profileId: string
): Promise<{ widgets: HomeWidgetType[] | null; persisted: boolean }> {
  const { data, error } = await supabase
    .from("home_dashboard_layouts")
    .select("widget_types")
    .eq("profile_id", profileId)
    .maybeSingle();

  if (error) {
    if (isMissingHomeDashboardTables(error)) return { widgets: null, persisted: false };
    throw error;
  }
  if (!data) return { widgets: null, persisted: true };
  return { widgets: parseHomeWidgetTypes(data.widget_types), persisted: true };
}

async function loadOpsSettings(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("client_ops_settings")
    .select("weather_latitude, weather_longitude, weather_label, flag_level, flag_updated_at, flag_updated_by")
    .maybeSingle();

  if (error) {
    if (isMissingHomeDashboardTables(error)) return null;
    throw error;
  }
  if (!data) return null;

  let updater: {
    display_name: string | null;
    first_name: string | null;
    last_name: string | null;
    email: string | null;
  } | null = null;
  if (data.flag_updated_by) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("display_name, first_name, last_name, email")
      .eq("id", data.flag_updated_by)
      .maybeSingle();
    updater = profile;
  }

  return {
    weather_latitude: data.weather_latitude as number,
    weather_longitude: data.weather_longitude as number,
    weather_label: data.weather_label as string,
    flag_level: data.flag_level as FlagLevel,
    flag_updated_at: data.flag_updated_at as string | null,
    flag_updated_by: data.flag_updated_by as string | null,
    updater,
  };
}

async function loadWeatherAndFlag(
  settings: Awaited<ReturnType<typeof loadOpsSettings>>
): Promise<{
  weather: HomeDashboardPayload["data"]["weather"];
  flag: FlagSnapshot;
}> {
  const latitude = settings?.weather_latitude ?? DEFAULT_WEATHER_LOCATION.latitude;
  const longitude = settings?.weather_longitude ?? DEFAULT_WEATHER_LOCATION.longitude;
  const label = settings?.weather_label ?? DEFAULT_WEATHER_LOCATION.label;

  const [weatherResult, alertsResult, cdcResult] = await Promise.allSettled([
    loadNwsWeather({ latitude, longitude, label }),
    loadNwsFlagAlerts({ latitude, longitude }),
    loadCdcSouthValleysFireDanger(),
  ]);

  const updater = settings?.updater;
  const updatedByName = updater
    ? personnelDisplayName({
        first_name: updater.first_name,
        last_name: updater.last_name,
        display_name: updater.display_name,
        email: updater.email,
      })
    : null;

  const overrideLevel = settings?.flag_level ?? "unset";
  const overrideActive = overrideLevel !== "unset";
  const cdc =
    cdcResult.status === "fulfilled"
      ? cdcResult.value
      : null;
  const cdcError =
    cdcResult.status === "rejected"
      ? cdcResult.reason instanceof Error
        ? cdcResult.reason.message
        : "CDC fire danger is unavailable."
      : null;

  const detectedLevel = cdc?.level ?? null;
  const level: FlagLevel = overrideActive ? overrideLevel : detectedLevel ?? "unset";

  return {
    weather:
      weatherResult.status === "fulfilled"
        ? weatherResult.value
        : { error: weatherResult.reason instanceof Error ? weatherResult.reason.message : "Weather is unavailable." },
    flag: {
      level,
      source: overrideActive ? "override" : detectedLevel ? "cdc" : null,
      detectedLevel,
      detectedAt: cdc?.fetchedAt ?? null,
      imageUpdatedAt: cdc?.imageUpdatedAt ?? null,
      zoneLabel: cdc?.zone ?? "South Valleys",
      sourceUrl: cdc?.sourceUrl ?? "https://gacc.nifc.gov/nrcc/dc/idcdc/",
      overrideActive,
      updatedAt: overrideActive ? settings?.flag_updated_at ?? null : cdc?.imageUpdatedAt ?? cdc?.fetchedAt ?? null,
      updatedByName: overrideActive ? updatedByName : null,
      alerts: alertsResult.status === "fulfilled" ? alertsResult.value : [],
      error: overrideActive ? null : cdcError,
    },
  };
}

async function loadApparatusOos(supabase: SupabaseClient): Promise<ApparatusOosItem[] | { error: string }> {
  const { data, error } = await supabase
    .from("assets")
    .select("id, name, unit_number, build_number, status, station, apparatus_type, kind")
    .eq("kind", "apparatus")
    .eq("status", "out_of_service")
    .order("unit_number", { ascending: true });

  if (error) {
    if (isMissingAssetsTable(error)) return { error: "Apparatus inventory is not set up yet." };
    return { error: error.message };
  }

  return (data ?? []).map((row) => ({
    id: row.id as string,
    label: assetDisplayLabel({
      kind: "apparatus",
      name: row.name as string | null,
      unit_number: row.unit_number as string | null,
      build_number: row.build_number as string | null,
    }),
    station: (row.station as string | null) || null,
    typeLabel: row.apparatus_type ? apparatusTypeLabel(row.apparatus_type as ApparatusType) : null,
  }));
}

async function loadApprovalsQueue(
  supabase: SupabaseClient,
  profileId: string
): Promise<ApprovalQueueItem[] | { error: string }> {
  const [{ data: documents, error: documentsError }, { data: members, error: membersError }, { data: committeeRows, error: committeeError }] =
    await Promise.all([
      supabase
        .from("approval_documents")
        .select(APPROVAL_DOCUMENT_LIST_SELECT)
        .is("archived_at", null)
        .order("stage_entered_at", { ascending: true }),
      supabase.from("approval_stage_members").select(APPROVAL_STAGE_MEMBER_SELECT),
      supabase.from("approval_committee_members").select(APPROVAL_COMMITTEE_MEMBER_SELECT),
    ]);

  if (documentsError) {
    if (isMissingApprovalTrackerTables(documentsError)) {
      return { error: "Approval tracker is not set up yet." };
    }
    return { error: documentsError.message };
  }
  if (membersError) {
    if (isMissingApprovalTrackerTables(membersError)) {
      return { error: "Approval tracker is not set up yet." };
    }
    return { error: membersError.message };
  }
  if (committeeError) {
    if (isMissingApprovalTrackerTables(committeeError)) {
      return { error: "Approval tracker is not set up yet." };
    }
    return { error: committeeError.message };
  }

  const docs = (documents ?? []) as unknown as (ApprovalDocument & {
    creator?: ApprovalProfileSummary | null;
  })[];
  if (docs.length === 0) return [];

  const committeeDocIds = docs.filter((doc) => doc.current_stage === "committee").map((doc) => doc.id);
  const { data: voteRows, error: voteError } =
    committeeDocIds.length === 0
      ? { data: [], error: null }
      : await supabase
          .from("approval_document_committee_votes")
          .select("document_id, profile_id")
          .in("document_id", committeeDocIds);
  if (voteError) {
    if (isMissingApprovalTrackerTables(voteError)) {
      return { error: "Approval tracker is not set up yet." };
    }
    return { error: voteError.message };
  }

  const votesByDoc = new Map<string, string[]>();
  for (const row of voteRows ?? []) {
    const list = votesByDoc.get(row.document_id) ?? [];
    list.push(row.profile_id);
    votesByDoc.set(row.document_id, list);
  }

  const stageMemberIds = groupStageMemberIds((members ?? []) as unknown as ApprovalStageMember[]);
  const committeeMembers = (committeeRows ?? []) as unknown as ApprovalCommitteeMember[];

  return docs
    .filter((doc) =>
      isWaitingOnApprovalUser({
        userId: profileId,
        stage: doc.current_stage,
        createdBy: doc.created_by,
        assignedTo: doc.assigned_to,
        stageMemberIds,
        committee: doc.committee,
        subcommittee: doc.subcommittee,
        committeeMembers,
        votedProfileIds: votesByDoc.get(doc.id) ?? [],
      })
    )
    .map((doc) => ({
      id: doc.id,
      title: doc.title,
      docTypeLabel: approvalDocTypeLabel(doc.doc_type),
      stageLabel: `${approvalCommitteeBodyLabel(doc.committee, doc.subcommittee)} · ${approvalStageLabel(doc.current_stage)}`,
      daysInStage: daysInApprovalStageLabel(doc.stage_entered_at),
    }));
}

function toOpenTaskbookItem(taskbook: PersonnelTaskbook): OpenTaskbookItem {
  return {
    id: taskbook.id,
    rank: taskbook.rank,
    statusLabel: taskbookStatusLabel(taskbook),
    dueLabel: taskbook.status === "active" ? taskbookTimeLeftLabel(taskbook.due_on) : null,
    overdue: isTaskbookOverdue(taskbook),
  };
}

async function loadOpenTaskbooks(
  supabase: SupabaseClient,
  profileId: string
): Promise<OpenTaskbookItem[] | { error: string }> {
  const { rows, error } = await fetchPersonnelTaskbooks(supabase, profileId);
  if (error) {
    if (isMissingPersonnelTables(error)) return { error: "Taskbooks are not set up yet." };
    return { error: error.message };
  }
  return rows
    .filter((taskbook) => taskbook.status === "requested" || taskbook.status === "active")
    .map(toOpenTaskbookItem);
}

async function loadExpiringCredentials(
  supabase: SupabaseClient,
  profileId: string
): Promise<ExpiringCredentialItem[] | { error: string }> {
  const [certs, licenses, qualifications] = await Promise.all([
    fetchPersonnelCertifications(supabase, profileId),
    fetchPersonnelEmsLicenses(supabase, profileId),
    fetchPersonnelQualifications(supabase, profileId),
  ]);

  if (certs.error) {
    if (isMissingPersonnelTables(certs.error)) {
      return { error: "Certifications are not set up yet." };
    }
    return { error: certs.error.message };
  }
  if (licenses.error) {
    if (isMissingPersonnelTables(licenses.error)) {
      return { error: "EMS licenses are not set up yet." };
    }
    return { error: licenses.error.message };
  }
  if (qualifications.error) {
    if (isMissingPersonnelTables(qualifications.error)) {
      return { error: "Qualifications are not set up yet." };
    }
    return { error: qualifications.error.message };
  }

  return collectExpiringPersonnelItems({
    certifications: certs.rows,
    emsLicenses: licenses.rows,
    qualifications: qualifications.rows,
  }).map((item) => ({
    id: item.id,
    kind: item.kind,
    kindLabel: expiringItemKindLabel(item.kind),
    label: item.label,
    expiresOn: item.expiresOn,
    daysUntil: item.daysUntil,
    whenLabel: expiringWhenLabel(item.daysUntil),
    sectionId: item.sectionId,
  }));
}

export async function loadHomeDashboard(input: {
  profile: Profile;
  capabilities: Record<AppCapability, boolean>;
  supabase: SupabaseClient;
}): Promise<HomeDashboardPayload> {
  const available = availableWidgetTypes(input.capabilities);
  const { widgets: stored, persisted } = await loadLayout(input.supabase, input.profile.id);
  const widgets = withCalloutsWidget(
    (stored ?? available).filter((type) => available.includes(type)),
    available
  );

  const needsWeather = available.includes("weather") || available.includes("fire_danger");
  const settings = needsWeather ? await loadOpsSettings(input.supabase) : null;

  const [
    weatherAndFlag,
    flagMast,
    apparatus,
    approvals,
    taskbooks,
    expiringCredentials,
    activeCallouts,
  ] = await Promise.all([
    needsWeather
      ? loadWeatherAndFlag(settings)
      : Promise.resolve({ weather: null, flag: null as FlagSnapshot | null }),
    available.includes("flag_mast")
      ? loadFlagMastStatus().catch((err: unknown) => ({
          error: err instanceof Error ? err.message : "Flag status is unavailable.",
        }))
      : Promise.resolve(null),
    available.includes("apparatus_oos")
      ? loadApparatusOos(input.supabase)
      : Promise.resolve(null),
    available.includes("approvals_queue")
      ? loadApprovalsQueue(input.supabase, input.profile.id)
      : Promise.resolve(null),
    available.includes("open_taskbooks")
      ? loadOpenTaskbooks(input.supabase, input.profile.id)
      : Promise.resolve(null),
    available.includes("expiring_credentials")
      ? loadExpiringCredentials(input.supabase, input.profile.id)
      : Promise.resolve(null),
    available.includes("active_callouts")
      ? loadActiveCalloutsWidget().catch((err: unknown) => ({
          error: err instanceof Error ? err.message : "Callouts are unavailable.",
        }))
      : Promise.resolve(null),
  ]);

  return {
    profileId: input.profile.id,
    greetingName: greetingName(input.profile),
    widgets,
    availableWidgets: catalogFor(available),
    canEditFlag: isAdmin(input.profile),
    layoutPersisted: persisted,
    data: {
      weather: available.includes("weather") ? weatherAndFlag.weather : null,
      flag: available.includes("fire_danger") ? weatherAndFlag.flag : null,
      flagMast,
      apparatus,
      approvals,
      taskbooks,
      expiringCredentials,
      activeCallouts,
    },
  };
}

async function loadActiveCalloutsWidget(): Promise<ActiveCalloutItem[]> {
  const rows = await loadMyActiveCallouts();
  return rows.map((row) => ({
    id: row.calloutId,
    title: row.title,
    urgency: row.urgency,
    urgencyLabel: CALLOUT_URGENCY_LABELS[row.urgency],
    responseStatus: row.responseStatus,
    responseLabel: CALLOUT_RESPONSE_LABELS[row.responseStatus],
    createdAt: row.createdAt,
    etaMinutes: row.etaMinutes,
    needsResponse: row.responseStatus === "pending",
  }));
}

