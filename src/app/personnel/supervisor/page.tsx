import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ClipboardList } from "lucide-react";
import { getEffectiveAccessProfile } from "@/lib/auth";
import { currentUserHasCapability } from "@/lib/capability-access";
import { listTrainingAttendanceRequestsWaitingOnMe } from "@/app/document-training/requests/actions";
import { fetchSupervisorCrew, fetchYtdTrainingHoursByProfileIds } from "@/lib/personnel";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  isMissingPersonnelTables,
  isMissingTrainingLmsTables,
} from "@/lib/supabase/errors";
import { PersonnelDatabaseSetup } from "@/components/PersonnelDatabaseSetup";
import { SupervisorDashboard } from "@/components/SupervisorDashboard";
import { Button } from "@/components/ui/Button";
import type { TrainingAttendanceRequestListItem } from "@/lib/upcoming-training-types";

export default async function SupervisorDashboardPage() {
  // Use view-as person when active so crew matches what that supervisor sees.
  const viewer = await getEffectiveAccessProfile();
  const supabase = await createSupabaseServerClient();
  const { rows, taskbooksByProfile, qualificationsByProfile, error } = await fetchSupervisorCrew(
    supabase,
    viewer
  );

  if (isMissingTrainingLmsTables(error) || isMissingPersonnelTables(error)) {
    return <PersonnelDatabaseSetup />;
  }
  if (error) throw error;

  if (rows.length === 0) {
    redirect("/personnel");
  }

  const { hoursByProfile: ytdHoursByProfile, year: ytdYear, error: ytdError } =
    await fetchYtdTrainingHoursByProfileIds(
      supabase,
      rows.map((row) => row.id)
    );
  if (ytdError) throw ytdError;

  let pendingTrainingRequests: TrainingAttendanceRequestListItem[] = [];
  if (await currentUserHasCapability("document_training")) {
    try {
      pendingTrainingRequests = await listTrainingAttendanceRequestsWaitingOnMe();
    } catch {
      pendingTrainingRequests = [];
    }
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-3">
            <ClipboardList className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold">Supervisor dashboard</h1>
          </div>
          <p className="text-lg text-muted-foreground">
            Station, EMS, rank, swing-up, YTD training hours, upcoming dates, qualifications, and
            open taskbooks for your crew. Captains see assigned personnel; mentors see mentees;
            Battalion Chiefs see everyone on their shift.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/personnel">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to directory
          </Link>
        </Button>
      </div>

      <SupervisorDashboard
        rows={rows}
        taskbooksByProfile={taskbooksByProfile}
        qualificationsByProfile={qualificationsByProfile}
        ytdHoursByProfile={ytdHoursByProfile}
        ytdYear={ytdYear}
        pendingTrainingRequests={pendingTrainingRequests}
      />
    </div>
  );
}
