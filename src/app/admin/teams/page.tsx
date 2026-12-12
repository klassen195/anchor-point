import Link from "next/link";
import { UsersRound } from "lucide-react";
import { requireCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listMemberships, listTeams } from "@/lib/teams";
import { comparePersonnelByName, personnelDisplayName } from "@/lib/personnel-types";
import { TeamsAdmin } from "@/app/admin/teams/ui";
import { Button } from "@/components/ui/Button";

export default async function AdminTeamsPage() {
  await requireCapability("manage_users");
  const supabase = await createSupabaseServerClient();

  const [teams, memberships, { data: people }] = await Promise.all([
    listTeams(supabase),
    listMemberships(supabase),
    supabase
      .from("profiles")
      .select("id, display_name, first_name, last_name, email")
      .eq("is_active", true),
  ]);

  const personnel = (people ?? [])
    .slice()
    .sort(comparePersonnelByName)
    .map((person) => ({ id: person.id as string, name: personnelDisplayName(person) }));

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-3">
            <UsersRound className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold">Teams</h1>
          </div>
          <p className="text-lg text-muted-foreground">
            Group members into teams (e.g. Ground, K9, Rope) for callout targeting and mission
            rosters.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/admin">Back to admin</Link>
        </Button>
      </div>

      <TeamsAdmin teams={teams} memberships={memberships} personnel={personnel} />
    </div>
  );
}
