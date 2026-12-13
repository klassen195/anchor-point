import type { ClientModuleKey } from "@/lib/client-modules";

export const ORG_PROFILES = [
  "fire_career",
  "fire_combination",
  "fire_volunteer",
  "sar_volunteer",
] as const;
export type OrgProfile = (typeof ORG_PROFILES)[number];

export function isOrgProfile(value: string | null | undefined): value is OrgProfile {
  return Boolean(value && (ORG_PROFILES as readonly string[]).includes(value));
}

export function isSarOrgProfile(profile: OrgProfile | null | undefined): boolean {
  return profile === "sar_volunteer";
}

/** Platoon shifts / swing-up apply to career and combination fire departments. */
export function orgProfileUsesShifts(profile: OrgProfile | null | undefined): boolean {
  return profile === "fire_career" || profile === "fire_combination";
}

export function orgProfileLabel(profile: OrgProfile) {
  switch (profile) {
    case "sar_volunteer":
      return "Search & Rescue (volunteer)";
    case "fire_combination":
      return "Fire (combination)";
    case "fire_volunteer":
      return "Fire (volunteer)";
    case "fire_career":
    default:
      return "Fire (career)";
  }
}

export function orgProfileShortLabel(profile: OrgProfile | null | undefined) {
  switch (profile) {
    case "sar_volunteer":
      return "SAR";
    case "fire_combination":
      return "Fire combo";
    case "fire_volunteer":
      return "Fire vol";
    case "fire_career":
    default:
      return "Fire career";
  }
}

/** Default terminology keys. Overrides live on `clients.terminology`. */
export type TerminologyKey =
  | "organization"
  | "member"
  | "location"
  | "resource"
  | "supervisor"
  | "shiftGroup";

export type TerminologyDict = Partial<Record<TerminologyKey, string>>;

const FIRE_TERMINOLOGY: Record<TerminologyKey, string> = {
  organization: "Department",
  member: "Firefighter",
  location: "Station",
  resource: "Apparatus",
  supervisor: "Battalion Chief",
  shiftGroup: "Battalion",
};

const SAR_TERMINOLOGY: Record<TerminologyKey, string> = {
  organization: "Team",
  member: "Member",
  location: "Base",
  resource: "Resource",
  supervisor: "Operations Lead",
  shiftGroup: "Team",
};

export function terminologyForProfile(
  profile: OrgProfile | null | undefined,
  overrides?: TerminologyDict | null
): Record<TerminologyKey, string> {
  const base = isSarOrgProfile(profile) ? SAR_TERMINOLOGY : FIRE_TERMINOLOGY;
  return {
    ...base,
    ...(overrides ?? {}),
  };
}

export function term(
  dict: Record<TerminologyKey, string>,
  key: TerminologyKey
) {
  return dict[key];
}

/** Modules disabled by default for SAR volunteer orgs. */
export const SAR_DISABLED_MODULES: readonly ClientModuleKey[] = [
  "access_shift_exchange",
  "access_shift_plan",
  "view_fleet",
  "access_pdip",
  "access_signage",
  "access_station_supplies",
  "approval_tracker",
];

/** Modules enabled by default for SAR volunteer orgs (beyond shared defaults). */
export const SAR_ENABLED_MODULES: readonly ClientModuleKey[] = ["access_callouts"];

export const ONBOARDING_STEPS = [
  "profile",
  "admins",
  "identity",
  "structure",
  "access",
  "modules",
  "credentials",
  "messaging",
  "checklist",
  "done",
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export function isOnboardingStep(value: string | null | undefined): value is OnboardingStep {
  return Boolean(value && (ONBOARDING_STEPS as readonly string[]).includes(value));
}

/** Starter packs the onboarding wizard can customize before create. */
export type SeedTeamDraft = {
  name: string;
  code: string;
};

export type SeedRankDraft = {
  name: string;
  is_shift_supervisor: boolean;
  is_entry_rank: boolean;
  has_title: boolean;
  title_only: boolean;
  no_probation: boolean;
  swing_up_eligible: boolean;
};

export type AdminInviteDraft = {
  email: string;
  firstName: string;
  lastName: string;
};

export const DEFAULT_SAR_TEAMS: readonly SeedTeamDraft[] = [
  { name: "Ground", code: "GROUND" },
  { name: "K9", code: "K9" },
  { name: "Rope", code: "ROPE" },
  { name: "Swiftwater", code: "WATER" },
  { name: "UAS", code: "UAS" },
  { name: "Mounted", code: "MOUNT" },
  { name: "Support", code: "SUPPORT" },
];

export const DEFAULT_FIRE_RANKS: readonly SeedRankDraft[] = [
  {
    name: "Firefighter",
    is_shift_supervisor: false,
    is_entry_rank: true,
    has_title: false,
    title_only: false,
    no_probation: false,
    swing_up_eligible: false,
  },
  {
    name: "Engineer",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: false,
    title_only: false,
    no_probation: false,
    swing_up_eligible: true,
  },
  {
    name: "Captain",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: false,
    title_only: false,
    no_probation: false,
    swing_up_eligible: true,
  },
  {
    name: "Battalion Chief",
    is_shift_supervisor: true,
    is_entry_rank: false,
    has_title: false,
    title_only: false,
    no_probation: false,
    swing_up_eligible: true,
  },
  {
    name: "Assistant Chief",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: true,
    title_only: false,
    no_probation: true,
    swing_up_eligible: false,
  },
  {
    name: "Division Chief",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: true,
    title_only: false,
    no_probation: true,
    swing_up_eligible: false,
  },
  {
    name: "Fire Chief",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: false,
    title_only: false,
    no_probation: true,
    swing_up_eligible: false,
  },
  {
    name: "Administration",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: true,
    title_only: true,
    no_probation: true,
    swing_up_eligible: false,
  },
];

/** Volunteer fire starter ranks (no platoon / swing-up flags). */
export const DEFAULT_VOLUNTEER_FIRE_RANKS: readonly SeedRankDraft[] = [
  {
    name: "Firefighter",
    is_shift_supervisor: false,
    is_entry_rank: true,
    has_title: false,
    title_only: false,
    no_probation: false,
    swing_up_eligible: false,
  },
  {
    name: "Engineer",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: false,
    title_only: false,
    no_probation: false,
    swing_up_eligible: false,
  },
  {
    name: "Captain",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: false,
    title_only: false,
    no_probation: false,
    swing_up_eligible: false,
  },
  {
    name: "Assistant Chief",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: true,
    title_only: false,
    no_probation: true,
    swing_up_eligible: false,
  },
  {
    name: "Fire Chief",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: false,
    title_only: false,
    no_probation: true,
    swing_up_eligible: false,
  },
  {
    name: "Administration",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: true,
    title_only: true,
    no_probation: true,
    swing_up_eligible: false,
  },
];

export const DEFAULT_SAR_RANKS: readonly SeedRankDraft[] = [
  {
    name: "Member",
    is_shift_supervisor: false,
    is_entry_rank: true,
    has_title: false,
    title_only: false,
    no_probation: false,
    swing_up_eligible: false,
  },
  {
    name: "Field Team Leader",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: false,
    title_only: false,
    no_probation: true,
    swing_up_eligible: false,
  },
  {
    name: "Operations Lead",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: false,
    title_only: false,
    no_probation: true,
    swing_up_eligible: false,
  },
  {
    name: "Incident Commander",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: false,
    title_only: false,
    no_probation: true,
    swing_up_eligible: false,
  },
  {
    name: "Support",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: true,
    title_only: true,
    no_probation: true,
    swing_up_eligible: false,
  },
];

export function defaultTeamsForProfile(profile: OrgProfile): SeedTeamDraft[] {
  return isSarOrgProfile(profile) ? DEFAULT_SAR_TEAMS.map((row) => ({ ...row })) : [];
}

export function defaultRanksForProfile(profile: OrgProfile): SeedRankDraft[] {
  const source =
    profile === "sar_volunteer"
      ? DEFAULT_SAR_RANKS
      : profile === "fire_volunteer"
        ? DEFAULT_VOLUNTEER_FIRE_RANKS
        : DEFAULT_FIRE_RANKS;
  return source.map((row) => ({ ...row }));
}
