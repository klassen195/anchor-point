import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { INCIDENT_PERSONNEL_SELECT, type IncidentPersonnel } from "@/lib/incident-types";
import { comparePersonnelByName, personnelDisplayName } from "@/lib/personnel-types";
import { listTeams } from "@/lib/teams";
import { IncidentPersonnelPanel } from "@/components/incidents/IncidentPersonnelPanel";
import { Button } from "@/components/ui/Button";

export default async function IncidentPersonnelPage({ params }: { params: Promise<{ id: string }> }) {
  await requireCapability("manage_incidents");
  const { id } = await params;
  const supabase = await createSupabaseServerClient();

  const { data: incident } = await supabase
    .from("incidents")
    .select("id, name, status")
    .eq("id", id)
    .maybeSingle();
  if (!incident) notFound();

  const [{ data: roster, error }, { data: people }, teams] = await Promise.all([
    supabase
      .from("incident_personnel")
      .select(INCIDENT_PERSONNEL_SELECT)
      .eq("incident_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("profiles")
      .select("id, display_name, first_name, last_name, email")
      .eq("is_active", true),
    listTeams(supabase, { activeOnly: true }).catch(() => []),
  ]);
  if (error) throw new Error(error.message);

  const personnel = (people ?? [])
    .slice()
    .sort(comparePersonnelByName)
    .map((person) => ({ id: person.id as string, name: personnelDisplayName(person) }));

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{incident.name as string}</h1>
          <p className="text-muted-foreground">
            Personnel roster: check members in and out, and record hours and mileage.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href={`/incidents/${id}`}>Back to board</Link>
        </Button>
      </div>
      <IncidentPersonnelPanel
        incidentId={id}
        roster={(roster ?? []) as unknown as IncidentPersonnel[]}
        personnel={personnel}
        teams={teams.map((team) => ({ id: team.id, name: team.name }))}
      />
    </div>
  );
}
