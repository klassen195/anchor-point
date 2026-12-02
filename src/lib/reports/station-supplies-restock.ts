import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/dates";
import {
  STATION_SUPPLY_REQUEST_LINE_SELECT,
  STATION_SUPPLY_REQUEST_SELECT,
  type StationSupplyRequest,
  type StationSupplyRequestLine,
} from "@/lib/station-supplies-types";

export type StationSuppliesRestockRow = Record<string, unknown> & {
  station: string;
  item: string;
  quantity: number;
  latestSubmitted: string;
};

export async function loadStationSuppliesRestockReport(): Promise<{
  rows: StationSuppliesRestockRow[];
}> {
  const supabase = await createSupabaseServerClient();

  const { data: requests, error: requestsError } = await supabase
    .from("station_supply_requests")
    .select(STATION_SUPPLY_REQUEST_SELECT)
    .eq("status", "open")
    .order("submitted_at", { ascending: false });

  if (requestsError) throw requestsError;
  const openRequests = (requests ?? []) as StationSupplyRequest[];
  if (openRequests.length === 0) return { rows: [] };

  const requestIds = openRequests.map((r) => r.id);
  const locationIds = [...new Set(openRequests.map((r) => r.location_id))];

  const [linesRes, locationsRes] = await Promise.all([
    supabase
      .from("station_supply_request_lines")
      .select(STATION_SUPPLY_REQUEST_LINE_SELECT)
      .in("request_id", requestIds),
    supabase.from("locations").select("id, name").in("id", locationIds),
  ]);

  if (linesRes.error) throw linesRes.error;
  if (locationsRes.error) throw locationsRes.error;

  const locationNames = new Map(
    ((locationsRes.data ?? []) as { id: string; name: string }[]).map((l) => [l.id, l.name])
  );
  const requestById = new Map(openRequests.map((r) => [r.id, r]));

  type Agg = {
    station: string;
    item: string;
    quantity: number;
    latestSubmitted: string;
  };

  const aggregates = new Map<string, Agg>();

  for (const line of (linesRes.data ?? []) as StationSupplyRequestLine[]) {
    const request = requestById.get(line.request_id);
    if (!request) continue;
    const station = locationNames.get(request.location_id) ?? "Unknown station";
    const key = `${request.location_id}::${line.item_id ?? line.barcode_scanned}`;
    const existing = aggregates.get(key);
    if (existing) {
      existing.quantity += line.quantity;
      if (request.submitted_at > existing.latestSubmitted) {
        existing.latestSubmitted = request.submitted_at;
      }
    } else {
      aggregates.set(key, {
        station,
        item: line.item_name,
        quantity: line.quantity,
        latestSubmitted: request.submitted_at,
      });
    }
  }

  const rows: StationSuppliesRestockRow[] = [...aggregates.values()]
    .map((agg) => ({
      station: agg.station,
      item: agg.item,
      quantity: agg.quantity,
      latestSubmitted: formatDateTime(agg.latestSubmitted),
    }))
    .sort((a, b) => a.station.localeCompare(b.station) || a.item.localeCompare(b.item));

  return { rows };
}

/** Display columns — station is shown as section headers via groupByKey. */
export const STATION_SUPPLIES_RESTOCK_COLUMNS = [
  { key: "item", header: "Item" },
  { key: "quantity", header: "Qty needed" },
  { key: "latestSubmitted", header: "Latest request" },
];
