import { StationSuppliesKioskEntry } from "@/components/station-supplies/StationSuppliesKioskEntry";

export const dynamic = "force-dynamic";

export default async function ShortStationSuppliesKioskPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <StationSuppliesKioskEntry token={token} />;
}
