import { StationSuppliesKiosk } from "@/components/station-supplies/StationSuppliesKiosk";
import { loadStationSupplyKioskByToken } from "@/lib/station-supplies/kiosk";

export const dynamic = "force-dynamic";

export default async function StationSuppliesKioskPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const payload = await loadStationSupplyKioskByToken(token);

  if (!payload) {
    return (
      <div className="flex min-h-full items-center justify-center bg-zinc-950 px-6 text-center text-zinc-300">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-50">Tablet not found</h1>
          <p className="mt-2 text-sm text-zinc-500">
            This kiosk URL is inactive or does not match a tablet. Ask an administrator to open
            Station Supplies and use Show URL for the correct link — rotate only if this URL was
            leaked.
          </p>
        </div>
      </div>
    );
  }

  return <StationSuppliesKiosk token={token} initial={payload} />;
}
