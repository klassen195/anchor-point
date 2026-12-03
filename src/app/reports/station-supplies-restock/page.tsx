import Link from "next/link";
import { requireCapability } from "@/lib/capability-access";
import { loadReportBranding } from "@/lib/reports/branding";
import {
  STATION_SUPPLIES_RESTOCK_COLUMNS,
  loadStationSuppliesRestockReport,
} from "@/lib/reports/station-supplies-restock";
import { ReportShell } from "@/components/reports/ReportShell";
import { Button } from "@/components/ui/Button";

export default async function StationSuppliesRestockReportPage() {
  await requireCapability("access_reports");
  await requireCapability("access_station_supplies");

  const [{ rows }, branding] = await Promise.all([
    loadStationSuppliesRestockReport(),
    loadReportBranding(),
  ]);

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8">
      <div className="mb-4 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" asChild>
          <Link href="/reports">All reports</Link>
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href="/station-supplies">Station Supplies</Link>
        </Button>
      </div>
      <ReportShell
        title="Station supplies restock"
        description="Aggregated open needs from station tablets, by station and item. Lists clear when logistics marks them delivered."
        branding={branding}
        columns={STATION_SUPPLIES_RESTOCK_COLUMNS}
        rows={rows}
        groupByKey="station"
        filterSummary="Status: open station needs only"
        filenameBase="station-supplies-restock"
      />
    </div>
  );
}
