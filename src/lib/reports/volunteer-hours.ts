import { getAuthContext } from "@/lib/auth";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { incidentPersonnelElapsedHours } from "@/lib/incident-types";
import { personnelDisplayName } from "@/lib/personnel-types";

export type VolunteerHoursReportRow = Record<string, unknown> & {
  person: string;
  employeeNumber: string;
  missions: number;
  hours: number;
  mileage: number;
};

/**
 * Mission hours and mileage per member from incident_personnel. Callers must gate on
 * manage_incidents or access_reports first; reads use the service client scoped to the
 * acting tenant so report viewers without manage_incidents still see the whole roster.
 */
export async function loadVolunteerHoursReport(options: {
  start: string;
  endExclusive: string;
}): Promise<{ rows: VolunteerHoursReportRow[] }> {
  const ctx = await getAuthContext();
  if (ctx.kind !== "authenticated") return { rows: [] };

  const admin = createSupabaseServiceClient();
  const [{ data: assignments, error: assignmentsError }, { data: profiles, error: profilesError }] =
    await Promise.all([
      admin
        .from("incident_personnel")
        .select("profile_id, incident_id, checked_in_at, checked_out_at, hours, mileage, created_at")
        .eq("client_id", ctx.clientId),
      admin
        .from("profiles")
        .select("id, display_name, first_name, last_name, email, employee_number, is_platform_operator")
        .eq("client_id", ctx.clientId),
    ]);
  if (assignmentsError) throw assignmentsError;
  if (profilesError) throw profilesError;

  const startMs = new Date(`${options.start}T00:00:00`).getTime();
  const endMs = new Date(`${options.endExclusive}T00:00:00`).getTime();
  const totals = new Map<string, { missions: Set<string>; hours: number; mileage: number }>();

  for (const row of assignments ?? []) {
    const when = new Date((row.checked_in_at as string | null) ?? (row.created_at as string)).getTime();
    if (!Number.isFinite(when) || when < startMs || when >= endMs) continue;
    const storedHours = row.hours == null ? null : Number(row.hours);
    const hours =
      storedHours != null && Number.isFinite(storedHours)
        ? storedHours
        : incidentPersonnelElapsedHours({
            checked_in_at: row.checked_in_at as string | null,
            checked_out_at: row.checked_out_at as string | null,
          }) ?? 0;
    const mileage = row.mileage == null ? 0 : Number(row.mileage) || 0;
    const profileId = row.profile_id as string;
    const current = totals.get(profileId) ?? { missions: new Set<string>(), hours: 0, mileage: 0 };
    current.missions.add(row.incident_id as string);
    current.hours += hours;
    current.mileage += mileage;
    totals.set(profileId, current);
  }

  const rows: VolunteerHoursReportRow[] = [];
  for (const profile of profiles ?? []) {
    if (profile.is_platform_operator) continue;
    const total = totals.get(profile.id as string);
    if (!total) continue;
    rows.push({
      person: personnelDisplayName({
        display_name: profile.display_name as string | null,
        first_name: profile.first_name as string | null,
        last_name: profile.last_name as string | null,
        email: profile.email as string | null,
      }),
      employeeNumber: (profile.employee_number as string | null) ?? "",
      missions: total.missions.size,
      hours: Math.round(total.hours * 100) / 100,
      mileage: Math.round(total.mileage * 10) / 10,
    });
  }

  rows.sort((a, b) => b.hours - a.hours || a.person.localeCompare(b.person));
  return { rows };
}

export const VOLUNTEER_HOURS_COLUMNS = [
  { key: "person", header: "Person" },
  { key: "employeeNumber", header: "Member #" },
  { key: "missions", header: "Missions" },
  { key: "hours", header: "Hours" },
  { key: "mileage", header: "Miles" },
];
