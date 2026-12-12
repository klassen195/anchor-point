export const TEAM_ROLES = ["member", "ftl", "team_lead", "support"] as const;

export type TeamRole = (typeof TEAM_ROLES)[number];

export const TEAM_ROLE_LABELS: Record<TeamRole, string> = {
  member: "Member",
  ftl: "Field team leader",
  team_lead: "Team lead",
  support: "Support",
};

export function isTeamRole(value: string | null | undefined): value is TeamRole {
  return Boolean(value && (TEAM_ROLES as readonly string[]).includes(value));
}

export type Team = {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  code: string | null;
  description: string;
  sort_order: number;
  is_active: boolean;
};

export type TeamMembership = {
  id: string;
  team_id: string;
  profile_id: string;
  role: TeamRole;
  is_primary: boolean;
  created_at: string;
  profile?: {
    id: string;
    display_name: string | null;
    first_name: string | null;
    last_name: string | null;
    email: string | null;
  } | null;
};

export const TEAM_SELECT =
  "id, created_at, updated_at, name, code, description, sort_order, is_active";

export const TEAM_MEMBERSHIP_SELECT =
  "id, team_id, profile_id, role, is_primary, created_at";

export const TEAM_MEMBERSHIP_WITH_PROFILE_SELECT = `${TEAM_MEMBERSHIP_SELECT}, profile:profiles!profile_id(id, display_name, first_name, last_name, email)`;
