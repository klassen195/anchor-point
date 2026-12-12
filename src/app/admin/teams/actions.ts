"use server";

import { revalidatePath } from "next/cache";
import { assertCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseErrorMessage } from "@/lib/supabase/errors";
import { isTeamRole, TEAM_SELECT, type Team, type TeamRole } from "@/lib/teams-types";

function revalidateTeams() {
  revalidatePath("/admin/teams");
  revalidatePath("/callouts/new");
}

export type TeamFormInput = {
  name: string;
  code?: string | null;
  description?: string;
  isActive?: boolean;
};

export async function createTeam(input: TeamFormInput): Promise<Team> {
  await assertCapability("manage_users");
  const name = input.name.trim();
  if (!name) throw new Error("Team name is required.");

  const supabase = await createSupabaseServerClient();
  const { data: maxRow } = await supabase
    .from("teams")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data, error } = await supabase
    .from("teams")
    .insert({
      name,
      code: input.code?.trim().toUpperCase() || null,
      description: input.description?.trim() ?? "",
      is_active: input.isActive ?? true,
      sort_order: (maxRow?.sort_order ?? 0) + 1,
    })
    .select(TEAM_SELECT)
    .single();
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidateTeams();
  return data as Team;
}

export async function updateTeam(id: string, input: TeamFormInput) {
  await assertCapability("manage_users");
  const name = input.name.trim();
  if (!name) throw new Error("Team name is required.");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("teams")
    .update({
      name,
      code: input.code?.trim().toUpperCase() || null,
      description: input.description?.trim() ?? "",
      is_active: input.isActive ?? true,
    })
    .eq("id", id);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidateTeams();
}

export async function deleteTeam(id: string) {
  await assertCapability("manage_users");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("teams").delete().eq("id", id);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidateTeams();
}

export async function addTeamMember(input: { teamId: string; profileId: string; role?: TeamRole }) {
  await assertCapability("manage_users");
  const role: TeamRole = isTeamRole(input.role) ? input.role : "member";
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("team_memberships")
    .upsert(
      { team_id: input.teamId, profile_id: input.profileId, role },
      { onConflict: "team_id,profile_id" }
    );
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidateTeams();
}

export async function updateTeamMemberRole(membershipId: string, role: TeamRole) {
  await assertCapability("manage_users");
  if (!isTeamRole(role)) throw new Error("Unknown team role.");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("team_memberships").update({ role }).eq("id", membershipId);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidateTeams();
}

export async function removeTeamMember(membershipId: string) {
  await assertCapability("manage_users");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("team_memberships").delete().eq("id", membershipId);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidateTeams();
}
