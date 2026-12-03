import Link from "next/link";
import { ArrowLeft, Network } from "lucide-react";
import { requireCapability } from "@/lib/capability-access";
import { fetchPersonnelDirectory } from "@/lib/personnel";
import { buildOrgChartGraph } from "@/lib/org-chart";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  isMissingPersonnelTables,
  isMissingTrainingLmsTables,
} from "@/lib/supabase/errors";
import { OrgChart } from "@/components/OrgChart";
import { PersonnelDatabaseSetup } from "@/components/PersonnelDatabaseSetup";
import { Button } from "@/components/ui/Button";

export default async function PersonnelOrgChartPage() {
  const profile = await requireCapability("view_org_chart");

  const supabase = await createSupabaseServerClient();
  const { rows, error } = await fetchPersonnelDirectory(supabase, profile.client_id);

  if (isMissingTrainingLmsTables(error) || isMissingPersonnelTables(error)) {
    return <PersonnelDatabaseSetup />;
  }
  if (error) throw error;

  const graph = buildOrgChartGraph(rows);

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-3">
            <Network className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold">Org chart</h1>
          </div>
          <p className="text-lg text-muted-foreground">
            Active members by assigned supervisor. Members without a supervisor are shown under
            their shift Battalion Chief when one is assigned.
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Solid lines are assigned supervisors. Dashed lines are Battalion Chief shift coverage.
            Battalion Chiefs also supervise their shift operationally even when a captain is assigned.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/personnel">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to directory
          </Link>
        </Button>
      </div>

      <OrgChart people={graph.nodes} links={graph.edges} />
    </div>
  );
}
