"use server";

import { revalidatePath } from "next/cache";
import { assertCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseErrorMessage } from "@/lib/supabase/errors";
import {
  INCIDENT_PERSONNEL_ROLES,
  INCIDENT_PERSONNEL_STATUSES,
  incidentPersonnelElapsedHours,
  type IncidentPersonnelRole,
  type IncidentPersonnelStatus,
} from "@/lib/incident-types";

function revalidatePersonnel(incidentId: string) {
  revalidatePath(`/incidents/${incidentId}`);
  revalidatePath(`/incidents/${incidentId}/personnel`);
  revalidatePath("/reports/volunteer-hours");
}

function parseOptionalDecimal(value: string | number | null | undefined, label: string, max: number) {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0 || n > max) throw new Error(`${label} must be between 0 and ${max}.`);
  return Math.round(n * 100) / 100;
}

export async function addIncidentPersonnel(input: {
  incidentId: string;
  profileId: string;
  role?: IncidentPersonnelRole;
  teamId?: string | null;
}) {
  await assertCapability("manage_incidents");
  const role = (INCIDENT_PERSONNEL_ROLES as readonly string[]).includes(input.role ?? "")
    ? input.role
    : "field";
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("incident_personnel").upsert(
    {
      incident_id: input.incidentId,
      profile_id: input.profileId,
      role,
      team_id: input.teamId || null,
    },
    { onConflict: "incident_id,profile_id", ignoreDuplicates: true }
  );
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidatePersonnel(input.incidentId);
}

export async function checkInIncidentPersonnel(incidentId: string, id: string) {
  await assertCapability("manage_incidents");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("incident_personnel")
    .update({ status: "on_scene", checked_in_at: new Date().toISOString(), checked_out_at: null })
    .eq("id", id)
    .eq("incident_id", incidentId);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidatePersonnel(incidentId);
}

export async function checkOutIncidentPersonnel(incidentId: string, id: string) {
  await assertCapability("manage_incidents");
  const supabase = await createSupabaseServerClient();
  const { data: row, error: readError } = await supabase
    .from("incident_personnel")
    .select("checked_in_at, hours")
    .eq("id", id)
    .eq("incident_id", incidentId)
    .maybeSingle();
  if (readError) throw new Error(supabaseErrorMessage(readError));
  if (!row) throw new Error("Roster entry not found.");

  const checkedOutAt = new Date().toISOString();
  const elapsed = incidentPersonnelElapsedHours({
    checked_in_at: row.checked_in_at as string | null,
    checked_out_at: checkedOutAt,
  });
  const { error } = await supabase
    .from("incident_personnel")
    .update({
      status: "released",
      checked_out_at: checkedOutAt,
      hours: row.hours ?? elapsed,
    })
    .eq("id", id)
    .eq("incident_id", incidentId);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidatePersonnel(incidentId);
}

export async function updateIncidentPersonnel(input: {
  incidentId: string;
  id: string;
  role?: IncidentPersonnelRole;
  status?: IncidentPersonnelStatus;
  teamId?: string | null;
  hours?: string | number | null;
  mileage?: string | number | null;
  notes?: string;
}) {
  await assertCapability("manage_incidents");
  const patch: Record<string, unknown> = {};
  if (input.role !== undefined) {
    if (!(INCIDENT_PERSONNEL_ROLES as readonly string[]).includes(input.role)) {
      throw new Error("Unknown role.");
    }
    patch.role = input.role;
  }
  if (input.status !== undefined) {
    if (!(INCIDENT_PERSONNEL_STATUSES as readonly string[]).includes(input.status)) {
      throw new Error("Unknown status.");
    }
    patch.status = input.status;
  }
  if (input.teamId !== undefined) patch.team_id = input.teamId || null;
  if (input.hours !== undefined) patch.hours = parseOptionalDecimal(input.hours, "Hours", 9999);
  if (input.mileage !== undefined) {
    patch.mileage = parseOptionalDecimal(input.mileage, "Mileage", 99999);
  }
  if (input.notes !== undefined) patch.notes = input.notes.trim();
  if (Object.keys(patch).length === 0) return;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("incident_personnel")
    .update(patch)
    .eq("id", input.id)
    .eq("incident_id", input.incidentId);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidatePersonnel(input.incidentId);
}

export async function removeIncidentPersonnel(incidentId: string, id: string) {
  await assertCapability("manage_incidents");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("incident_personnel")
    .delete()
    .eq("id", id)
    .eq("incident_id", incidentId);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidatePersonnel(incidentId);
}
