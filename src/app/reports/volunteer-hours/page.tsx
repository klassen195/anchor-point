import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUserHasCapability } from "@/lib/capability-access";
import { loadReportBranding } from "@/lib/reports/branding";
import {
  VOLUNTEER_HOURS_COLUMNS,
  loadVolunteerHoursReport,
} from "@/lib/reports/volunteer-hours";
import { trainingHoursYearBounds } from "@/lib/personnel";
import { ReportShell } from "@/components/reports/ReportShell";
import { Button } from "@/components/ui/Button";
import { FieldLabel } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default async function VolunteerHoursReportPage({
  searchParams,
}: {
  searchParams: Promise<{ start?: string; end?: string }>;
}) {
  const [canManageIncidents, canReport] = await Promise.all([
    currentUserHasCapability("manage_incidents"),
    currentUserHasCapability("access_reports"),
  ]);
  if (!canManageIncidents && !canReport) redirect("/");

  const params = await searchParams;
  const bounds = trainingHoursYearBounds();
  const start = params.start && DATE_RE.test(params.start) ? params.start : bounds.start;
  const endInclusive =
    params.end && DATE_RE.test(params.end) ? params.end : `${bounds.year}-12-31`;

  const endDate = new Date(`${endInclusive}T00:00:00`);
  endDate.setDate(endDate.getDate() + 1);
  const endExclusive = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, "0")}-${String(endDate.getDate()).padStart(2, "0")}`;

  const [{ rows }, branding] = await Promise.all([
    loadVolunteerHoursReport({ start, endExclusive }),
    loadReportBranding(),
  ]);

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8">
      <div className="mb-4">
        <Button variant="outline" size="sm" asChild>
          <Link href={canReport ? "/reports" : "/incidents"}>
            {canReport ? "All reports" : "Incidents"}
          </Link>
        </Button>
      </div>
      <ReportShell
        title="Volunteer Mission Hours"
        description="Mission hours and mileage from incident personnel rosters, totaled by member for the selected date range."
        branding={branding}
        columns={VOLUNTEER_HOURS_COLUMNS}
        rows={rows}
        filterSummary={`${start} through ${endInclusive}`}
        filenameBase={`volunteer-hours-${start}-to-${endInclusive}`}
        filters={
          <form className="flex flex-wrap items-end gap-3" method="get">
            <div>
              <FieldLabel htmlFor="start">Start</FieldLabel>
              <Input id="start" name="start" type="date" defaultValue={start} />
            </div>
            <div>
              <FieldLabel htmlFor="end">End</FieldLabel>
              <Input id="end" name="end" type="date" defaultValue={endInclusive} />
            </div>
            <Button type="submit" size="sm">
              Apply
            </Button>
          </form>
        }
      />
    </div>
  );
}
