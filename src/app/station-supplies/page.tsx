import Link from "next/link";
import { ScanBarcode } from "lucide-react";
import { requireCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMissingStationSuppliesTables, supabaseErrorMessage } from "@/lib/supabase/errors";
import { LOCATION_SELECT, type Location } from "@/lib/locations-types";
import {
  STATION_SUPPLY_DEVICE_SELECT,
  STATION_SUPPLY_ITEM_SELECT,
  toPublicStationSupplyDevice,
  type StationSupplyDeviceRow,
  type StationSupplyItem,
  type StationSupplyStationNeeds,
} from "@/lib/station-supplies-types";
import { loadOpenStationSupplyNeeds } from "@/lib/station-supplies/requests";
import { StationSuppliesHub } from "@/components/station-supplies/StationSuppliesHub";
import { Button } from "@/components/ui/Button";

export default async function StationSuppliesPage() {
  await requireCapability("access_station_supplies");
  const supabase = await createSupabaseServerClient();

  const [itemsRes, devicesRes, locationsRes] = await Promise.all([
    supabase
      .from("station_supply_items")
      .select(STATION_SUPPLY_ITEM_SELECT)
      .order("name", { ascending: true }),
    supabase
      .from("station_supply_devices")
      .select(STATION_SUPPLY_DEVICE_SELECT)
      .order("name", { ascending: true }),
    supabase
      .from("locations")
      .select(LOCATION_SELECT)
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  if (isMissingStationSuppliesTables(itemsRes.error)) {
    return (
      <div className="container mx-auto max-w-3xl px-4 py-8">
        <h1 className="mb-2 text-3xl font-bold">Station Supplies</h1>
        <p className="text-muted-foreground">
          Database not set up yet. Run the station supplies migration, then refresh this page.
        </p>
        <Button variant="outline" asChild className="mt-4">
          <Link href="/">Back home</Link>
        </Button>
      </div>
    );
  }

  if (itemsRes.error) throw new Error(supabaseErrorMessage(itemsRes.error));
  if (devicesRes.error) throw new Error(supabaseErrorMessage(devicesRes.error));
  if (locationsRes.error) throw new Error(supabaseErrorMessage(locationsRes.error));

  let stationNeeds: StationSupplyStationNeeds[] = [];
  try {
    stationNeeds = await loadOpenStationSupplyNeeds(supabase);
  } catch (err) {
    if (isMissingStationSuppliesTables(err as { code?: string; message?: string })) {
      stationNeeds = [];
    } else {
      throw err;
    }
  }

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8">
      <div className="mb-8">
        <div className="mb-2 flex items-center gap-3">
          <ScanBarcode className="h-8 w-8 text-primary" />
          <h1 className="text-4xl font-bold">Station Supplies</h1>
        </div>
        <p className="text-lg text-muted-foreground">
          Maintain the barcode catalog and station tablets, then clear station needs lists after
          restock is delivered.
        </p>
      </div>

      <StationSuppliesHub
        items={(itemsRes.data ?? []) as StationSupplyItem[]}
        devices={((devicesRes.data ?? []) as StationSupplyDeviceRow[]).map(toPublicStationSupplyDevice)}
        locations={(locationsRes.data ?? []) as Location[]}
        stationNeeds={stationNeeds}
      />
    </div>
  );
}
