import type { ClientModuleKey } from "@/lib/client-modules";

export const ORG_PROFILES = ["fire_career", "sar_volunteer"] as const;
export type OrgProfile = (typeof ORG_PROFILES)[number];

export function isOrgProfile(value: string | null | undefined): value is OrgProfile {
  return Boolean(value && (ORG_PROFILES as readonly string[]).includes(value));
}

export function orgProfileLabel(profile: OrgProfile) {
  switch (profile) {
    case "sar_volunteer":
      return "Search & Rescue (volunteer)";
    case "fire_career":
    default:
      return "Fire department (career)";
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
  const base = profile === "sar_volunteer" ? SAR_TERMINOLOGY : FIRE_TERMINOLOGY;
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
];

/** Modules enabled by default for SAR volunteer orgs (beyond shared defaults). */
export const SAR_ENABLED_MODULES: readonly ClientModuleKey[] = ["access_callouts"];

export const ONBOARDING_STEPS = [
  "profile",
  "identity",
  "structure",
  "access",
  "modules",
  "credentials",
  "messaging",
  "admins",
  "checklist",
  "done",
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export function isOnboardingStep(value: string | null | undefined): value is OnboardingStep {
  return Boolean(value && (ONBOARDING_STEPS as readonly string[]).includes(value));
}
