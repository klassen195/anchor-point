import type { SupabaseClient } from "@supabase/supabase-js";
import {
  TEAM_MEMBERSHIP_WITH_PROFILE_SELECT,
  TEAM_SELECT,
  type Team,
  type TeamMembership,
} from "@/lib/teams-types";

export async function listTeams(
  supabase: SupabaseClient,
  options?: { activeOnly?: boolean }
): Promise<Team[]> {
  let query = supabase
    .from("teams")
    .select(TEAM_SELECT)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (options?.activeOnly) query = query.eq("is_active", true);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Team[];
}

export async function listMemberships(
  supabase: SupabaseClient,
  options?: { teamIds?: string[]; profileId?: string }
): Promise<TeamMembership[]> {
  let query = supabase.from("team_memberships").select(TEAM_MEMBERSHIP_WITH_PROFILE_SELECT);
  if (options?.teamIds?.length) query = query.in("team_id", options.teamIds);
  if (options?.profileId) query = query.eq("profile_id", options.profileId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as TeamMembership[];
}

export function groupMembershipsByTeam(memberships: readonly TeamMembership[]) {
  const byTeam = new Map<string, TeamMembership[]>();
  for (const row of memberships) {
    const list = byTeam.get(row.team_id) ?? [];
    list.push(row);
    byTeam.set(row.team_id, list);
  }
  return byTeam;
}
