import type { Profile } from "@/lib/training-lms-types";
import { profilePermissionLevelIds } from "@/lib/permission-levels";

export const APP_CAPABILITIES = [
  "access_shift_exchange",
  "access_shift_plan",
  "access_professional_services",
  "access_programs",
  "access_assets",
  "access_personnel",
  "access_reports",
  "access_pdip",
  "access_signage",
  "access_station_supplies",
  "access_callouts",
  "browse_program_catalog",
  "self_enroll",
  "author_training",
  "ems_qi",
  "document_training",
  "delete_training_reports",
  "manage_upcoming_training",
  "approval_tracker",
  "view_apparatus",
  "view_fleet",
  "view_all_ppe",
  "submit_vehicle_checks",
  "submit_maintenance",
  "manage_assets",
  "manage_locations",
  "manage_vehicle_check_templates",
  "manage_quiz_banks",
  "resolve_maintenance",
  "manage_users",
  "edit_ems_clearance_log",
  "verify_personnel_languages",
  "edit_own_personnel",
  "view_org_chart",
  "manage_incidents",
  "view_rope_inventory",
  "manage_rope_inventory",
  "manage_callouts",
] as const;

export type AppCapability = (typeof APP_CAPABILITIES)[number];

export type CapabilityMatrix = Record<string, Record<AppCapability, boolean>>;

export type CapabilityPlacement = {
  capability: AppCapability;
  group: string;
  label: string;
};

export const DEFAULT_CAPABILITY_GROUPS = [
  "Modules",
  "Training",
  "Assets & operations",
  "Administration",
] as const;

export const capabilityMeta: Record<
  AppCapability,
  { label: string; description: string; group: string }
> = {
  access_shift_exchange: {
    group: "Modules",
    label: "Shift Exchange",
    description: "Show the Shift Exchange module in navigation and allow access.",
  },
  access_shift_plan: {
    group: "Modules",
    label: "Shift Plan",
    description: "Show the Shift Plan module in navigation and allow access.",
  },
  access_professional_services: {
    group: "Modules",
    label: "Professional Services",
    description: "Browse and review recommended professional services.",
  },
  access_programs: {
    group: "Modules",
    label: "Programs",
    description: "Show the Programs module in navigation and allow access.",
  },
  access_assets: {
    group: "Modules",
    label: "Assets",
    description: "Show the Assets module in navigation and allow access.",
  },
  access_personnel: {
    group: "Modules",
    label: "Personnel",
    description: "Show the Personnel module in navigation and allow access.",
  },
  access_reports: {
    group: "Modules",
    label: "Reports",
    description: "Open the Reports hub and export department reports.",
  },
  access_pdip: {
    group: "Modules",
    label: "PDIP",
    description:
      "Mark certifications, qualifications, and taskbooks for PDIP; verified languages also count. Run the PDIP report.",
  },
  access_signage: {
    group: "Modules",
    label: "Signage",
    description:
      "Configure campus room displays fed by Outlook calendars for BrightSign players.",
  },
  access_station_supplies: {
    group: "Modules",
    label: "Station Supplies",
    description:
      "Manage the supply catalog and station kiosk devices, and review restock requests from stations.",
  },
  access_callouts: {
    group: "Modules",
    label: "Callouts",
    description: "View member callouts and live response boards. Shows Callouts in navigation.",
  },
  browse_program_catalog: {
    group: "Training",
    label: "Browse program catalog",
    description: "See all published programs, not only assigned enrollments.",
  },
  self_enroll: {
    group: "Training",
    label: "Self-enroll in training",
    description: "Enroll in programs and modules without staff assignment.",
  },
  author_training: {
    group: "Training",
    label: "Author training",
    description: "Create and edit programs and modules (New program, Manage, Edit).",
  },
  ems_qi: {
    group: "Training",
    label: "EMS QI",
    description: "Access the EMS Call QA/QI review tool.",
  },
  document_training: {
    group: "Training",
    label: "Document training",
    description: "Log training sessions. Shows Training in navigation.",
  },
  delete_training_reports: {
    group: "Training",
    label: "Delete training reports",
    description: "Permanently delete documented training sessions.",
  },
  manage_upcoming_training: {
    group: "Training",
    label: "Manage upcoming training",
    description: "Create and publish external training opportunities under Training.",
  },
  approval_tracker: {
    group: "Training",
    label: "Policy Tracker",
    description: "Track policies and training aids. Shows Policy Tracker in navigation.",
  },
  view_apparatus: {
    group: "Assets & operations",
    label: "View apparatus inventory",
    description: "Browse the apparatus roster and unit pages.",
  },
  view_fleet: {
    group: "Assets & operations",
    label: "View fleet shop",
    description: "Open the Fleet board. Shows Fleet in navigation.",
  },
  view_all_ppe: {
    group: "Assets & operations",
    label: "View all equipment",
    description: "See department equipment inventory, not only items assigned to you.",
  },
  submit_vehicle_checks: {
    group: "Assets & operations",
    label: "Submit vehicle checks",
    description: "Complete daily/weekly apparatus checklists.",
  },
  submit_maintenance: {
    group: "Assets & operations",
    label: "Submit maintenance requests",
    description: "File maintenance requests for equipment and apparatus.",
  },
  manage_assets: {
    group: "Administration",
    label: "Manage assets",
    description: "Create, edit, and delete equipment and apparatus records.",
  },
  manage_locations: {
    group: "Administration",
    label: "Manage locations",
    description: "Create and edit stations and sites.",
  },
  manage_vehicle_check_templates: {
    group: "Administration",
    label: "Manage check templates",
    description: "Edit vehicle check checklist templates.",
  },
  manage_quiz_banks: {
    group: "Administration",
    label: "Manage quiz banks",
    description: "Configure quiz questions and pass rules.",
  },
  resolve_maintenance: {
    group: "Administration",
    label: "Resolve maintenance",
    description: "Review and resolve maintenance requests. Shows Maintenance requests on Assets.",
  },
  manage_users: {
    group: "Administration",
    label: "Manage users",
    description: "Edit member profiles, permission levels, and admin flags.",
  },
  edit_ems_clearance_log: {
    group: "Administration",
    label: "Edit EMS clearance log",
    description: "Add, edit, and delete EMS clearance history on personnel files.",
  },
  verify_personnel_languages: {
    group: "Administration",
    label: "Verify personnel languages",
    description: "Mark languages spoken on personnel files as verified (counts for PDIP).",
  },
  edit_own_personnel: {
    group: "Administration",
    label: "Edit own personnel file",
    description:
      "Edit your own demographics and languages. Does not grant language verification.",
  },
  view_org_chart: {
    group: "Administration",
    label: "View org chart",
    description: "Open the department organization chart under Personnel.",
  },
  manage_incidents: {
    group: "Assets & operations",
    label: "Manage incidents",
    description: "Run ICS tactical boards. Shows Incidents in navigation.",
  },
  view_rope_inventory: {
    group: "Assets & operations",
    label: "View tech rescue inventory",
    description:
      "See the tech rescue complement at each station, including compartments, bags, and the reserve cache.",
  },
  manage_rope_inventory: {
    group: "Assets & operations",
    label: "Manage tech rescue inventory",
    description:
      "Edit tech rescue compartments and bags, loadouts, and move gear to and from the reserve cache.",
  },
  manage_callouts: {
    group: "Assets & operations",
    label: "Manage callouts",
    description: "Create and send callouts by SMS/email, close them, and promote responders to an incident.",
  },
};

export function emptyCapabilityRow(): Record<AppCapability, boolean> {
  return Object.fromEntries(APP_CAPABILITIES.map((capability) => [capability, false])) as Record<
    AppCapability,
    boolean
  >;
}

export function emptyCapabilityMatrix(levelIds: string[]): CapabilityMatrix {
  return Object.fromEntries(levelIds.map((id) => [id, emptyCapabilityRow()])) as CapabilityMatrix;
}

export function profileHasCapability(
  profile: Profile,
  capability: AppCapability,
  matrix: CapabilityMatrix
) {
  if (profile.is_admin) return true;
  return profilePermissionLevelIds(profile).some((levelId) => Boolean(matrix[levelId]?.[capability]));
}

export function defaultCapabilityPlacements(): CapabilityPlacement[] {
  return APP_CAPABILITIES.map((capability) => ({
    capability,
    group: capabilityMeta[capability].group,
    label: capabilityMeta[capability].label,
  }));
}

export function normalizeCapabilityPlacements(
  placements?: readonly { capability: string; group?: string | null; label?: string | null }[] | null
): CapabilityPlacement[] {
  const known = new Set<string>(APP_CAPABILITIES);
  const seen = new Set<AppCapability>();
  const result: CapabilityPlacement[] = [];

  for (const row of placements ?? []) {
    if (!known.has(row.capability)) continue;
    const capability = row.capability as AppCapability;
    if (seen.has(capability)) continue;
    seen.add(capability);
    const group = row.group?.trim() || capabilityMeta[capability].group;
    const label = row.label?.trim() || capabilityMeta[capability].label;
    result.push({ capability, group, label });
  }

  for (const capability of APP_CAPABILITIES) {
    if (seen.has(capability)) continue;
    result.push({
      capability,
      group: capabilityMeta[capability].group,
      label: capabilityMeta[capability].label,
    });
  }

  return result;
}

export function orderedCapabilities(
  placements?: readonly { capability: string; group?: string | null; label?: string | null }[] | null
): AppCapability[] {
  return normalizeCapabilityPlacements(placements).map((row) => row.capability);
}

export function capabilityGroups(
  placements?: readonly { capability: string; group?: string | null; label?: string | null }[] | null
) {
  const normalized = normalizeCapabilityPlacements(placements);
  const groups = new Map<string, AppCapability[]>();

  for (const group of DEFAULT_CAPABILITY_GROUPS) {
    groups.set(group, []);
  }

  for (const row of normalized) {
    const list = groups.get(row.group) ?? [];
    list.push(row.capability);
    groups.set(row.group, list);
  }

  return [...groups.entries()].filter(([, caps]) => caps.length > 0);
}

/** All group names currently used, including empty defaults for drop targets. */
export function capabilityGroupNames(
  placements?: readonly { capability: string; group?: string | null; label?: string | null }[] | null
): string[] {
  const normalized = normalizeCapabilityPlacements(placements);
  const names: string[] = [...DEFAULT_CAPABILITY_GROUPS];
  for (const row of normalized) {
    if (!names.includes(row.group)) names.push(row.group);
  }
  return names;
}

export function capabilityLabel(
  capability: AppCapability,
  placements?: readonly CapabilityPlacement[] | null
) {
  return (
    placements?.find((row) => row.capability === capability)?.label?.trim() ||
    capabilityMeta[capability].label
  );
}
