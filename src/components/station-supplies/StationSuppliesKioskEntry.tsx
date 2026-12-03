import { headers } from "next/headers";
import { StationSuppliesKiosk } from "@/components/station-supplies/StationSuppliesKiosk";
import { loadStationSupplyKioskByToken } from "@/lib/station-supplies/kiosk";
import {
  allowStationSupplyKioskMiss,
  allowStationSupplyKioskRequest,
} from "@/lib/station-supplies/kiosk-rate-limit";

function KioskMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex min-h-full items-center justify-center bg-zinc-950 px-6 text-center text-zinc-300">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-50">{title}</h1>
        <p className="mt-2 text-sm text-zinc-500">{body}</p>
      </div>
    </div>
  );
}

export async function StationSuppliesKioskEntry({ token }: { token: string }) {
  const headerList = await headers();
  const gate = allowStationSupplyKioskRequest(headerList);
  if (!gate.ok) {
    return (
      <KioskMessage
        title="Slow down"
        body="Too many requests from this network. Wait a minute and try again."
      />
    );
  }

  const payload = await loadStationSupplyKioskByToken(token);

  if (!payload) {
    const miss = allowStationSupplyKioskMiss(gate.ip);
    if (!miss.ok) {
      return (
        <KioskMessage
          title="Slow down"
          body="Too many failed attempts from this network. Wait a minute and try again."
        />
      );
    }
    return (
      <KioskMessage
        title="Tablet not found"
        body="This kiosk URL is inactive or does not match a tablet. Ask an administrator to open Station Supplies and use Show URL for the correct link — rotate only if this URL was leaked."
      />
    );
  }

  return <StationSuppliesKiosk token={token} initial={payload} />;
}
