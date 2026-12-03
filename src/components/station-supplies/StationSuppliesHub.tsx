"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import {
  clearStationSupplyNeeds,
  createStationSupplyDevice,
  createStationSupplyItem,
  deleteStationSupplyDevice,
  deleteStationSupplyItem,
  revealStationSupplyDeviceUrl,
  rotateStationSupplyDeviceToken,
  updateStationSupplyDevice,
  updateStationSupplyItem,
} from "@/app/station-supplies/actions";
import type { Location } from "@/lib/locations-types";
import { formatDateTime } from "@/lib/dates";
import type {
  StationSupplyDevice,
  StationSupplyItem,
  StationSupplyStationNeeds,
} from "@/lib/station-supplies-types";
import { SupplyBarcode } from "@/components/station-supplies/SupplyBarcode";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { FieldError, FieldHint, FieldLabel, FieldSuccess } from "@/components/ui/Field";
import { Input, Select, Textarea } from "@/components/ui/Input";

type Props = {
  items: StationSupplyItem[];
  devices: StationSupplyDevice[];
  locations: Pick<Location, "id" | "name">[];
  stationNeeds: StationSupplyStationNeeds[];
};

export function StationSuppliesHub({ items, devices, locations, stationNeeds }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revealedUrl, setRevealedUrl] = useState<{ id: string; url: string } | null>(null);
  const [catalogQuery, setCatalogQuery] = useState("");

  const locationName = useMemo(() => {
    const map = new Map(locations.map((l) => [l.id, l.name]));
    return (id: string) => map.get(id) ?? "Unknown station";
  }, [locations]);

  const filteredItems = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      [item.name, item.barcode, item.unit, item.notes].join(" ").toLowerCase().includes(q)
    );
  }, [items, catalogQuery]);

  function run(action: () => Promise<void>, successMessage?: string) {
    setMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await action();
        if (successMessage) setMessage(successMessage);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      }
    });
  }

  return (
    <div className="space-y-6">
      {message ? <FieldSuccess>{message}</FieldSuccess> : null}
      {error ? <FieldError>{error}</FieldError> : null}

      <Card className="border-sky-500/45 bg-sky-500/10 shadow-sm shadow-sky-500/10">
        <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
          <div className="space-y-1.5">
            <CardTitle className="text-sky-100">Station needs lists</CardTitle>
            <CardDescription className="text-sky-200/75">
              Running lists from station tablets. Clear a station’s list after restock has been
              delivered.
            </CardDescription>
          </div>
          <Button
            type="button"
            size="sm"
            asChild
            className="shrink-0 border-0 bg-sky-400 text-sky-950 hover:bg-sky-300"
          >
            <Link href="/reports/station-supplies-restock">Restock Report</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {stationNeeds.length === 0 ? (
            <p className="text-sm text-sky-200/60">No open station needs.</p>
          ) : (
            <ul className="divide-y divide-sky-500/20 overflow-hidden rounded-lg border border-sky-500/30 bg-card/80">
              {stationNeeds.map((station) => (
                <li key={station.location_id} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-medium">{station.location_name}</div>
                      <div className="text-sm text-muted-foreground">
                        Open since {formatDateTime(station.opened_at)}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={pending}
                      onClick={() =>
                        run(
                          async () => {
                            await clearStationSupplyNeeds(station.location_id);
                          },
                          `${station.location_name} list cleared.`
                        )
                      }
                    >
                      Clear list
                    </Button>
                  </div>
                  <ul className="space-y-1 text-sm">
                    {station.lines.map((line) => (
                      <li key={line.id} className="flex justify-between gap-4">
                        <span>
                          {line.item_name}{" "}
                          <span className="text-muted-foreground">({line.barcode_scanned})</span>
                        </span>
                        <span className="font-medium tabular-nums">×{line.quantity}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Supply catalog</CardTitle>
          <CardDescription>
            Add consumables stations can request. A barcode is generated automatically — or scan an
            existing UPC if the package already has one.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-3 rounded-lg border bg-muted/40 p-4">
            <div>
              <h3 className="text-sm font-semibold">Add item</h3>
              <p className="text-xs text-muted-foreground">
                Leave barcode blank to auto-generate a scannable Code 128 label.
              </p>
            </div>
            <form
              className="grid gap-3 md:grid-cols-2"
              onSubmit={(event) => {
                event.preventDefault();
                const formEl = event.currentTarget;
                const form = new FormData(formEl);
                run(async () => {
                  await createStationSupplyItem({
                    name: String(form.get("name") ?? ""),
                    barcode: String(form.get("barcode") ?? ""),
                    unit: String(form.get("unit") ?? ""),
                    notes: String(form.get("notes") ?? ""),
                  });
                  formEl.reset();
                }, "Item added.");
              }}
            >
              <div className="space-y-2">
                <FieldLabel htmlFor="item-name">Name</FieldLabel>
                <Input
                  id="item-name"
                  name="name"
                  required
                  disabled={pending}
                  placeholder="Toilet Paper"
                />
              </div>
              <div className="space-y-2">
                <FieldLabel htmlFor="item-barcode">Barcode</FieldLabel>
                <Input
                  id="item-barcode"
                  name="barcode"
                  disabled={pending}
                  placeholder="Auto-generated if blank"
                  className="font-mono"
                />
                <FieldHint>Optional — scan a manufacturer UPC, or leave blank.</FieldHint>
              </div>
              <div className="space-y-2">
                <FieldLabel htmlFor="item-unit">Unit</FieldLabel>
                <Input id="item-unit" name="unit" disabled={pending} placeholder="box, each, case" />
              </div>
              <div className="space-y-2">
                <FieldLabel htmlFor="item-notes">Notes</FieldLabel>
                <Input id="item-notes" name="notes" disabled={pending} placeholder="Optional" />
              </div>
              <div>
                <Button type="submit" size="sm" disabled={pending}>
                  Add item
                </Button>
              </div>
            </form>
          </div>

          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold">Catalog items</h3>
              <p className="text-xs text-muted-foreground">
                Edit or deactivate existing supplies.
              </p>
            </div>
            {items.length === 0 ? (
              <p className="text-sm text-muted-foreground">No catalog items yet.</p>
            ) : (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={catalogQuery}
                    onChange={(e) => setCatalogQuery(e.target.value)}
                    placeholder="Search by name or barcode…"
                    className="pl-9"
                    aria-label="Search catalog"
                  />
                </div>
                {filteredItems.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No items match that search.</p>
                ) : (
                  <ul className="max-h-[28rem] divide-y overflow-y-auto rounded-lg border">
                    {filteredItems.map((item) => (
                      <ItemRow
                        key={item.id}
                        item={item}
                        pending={pending}
                        onSave={(input) =>
                          run(async () => {
                            await updateStationSupplyItem(item.id, input);
                          }, "Item saved.")
                        }
                        onDelete={() =>
                          run(async () => {
                            await deleteStationSupplyItem(item.id);
                          }, "Item deleted.")
                        }
                      />
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Station tablets</CardTitle>
          <CardDescription>
            Each tablet gets a secret kiosk URL bound to a station — treat it like a password (anyone
            with the link can change that station&apos;s needs list). Open it only on the station
            tablet; use Show URL to re-copy a bookmark; rotate immediately if a URL leaks.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="grid gap-3 rounded-lg border p-4 md:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              run(async () => {
                const result = await createStationSupplyDevice({
                  name: String(form.get("name") ?? ""),
                  locationId: String(form.get("locationId") ?? ""),
                });
                setRevealedUrl({ id: result.device.id, url: result.url });
                event.currentTarget.reset();
              }, "Tablet created. Copy the kiosk URL below.");
            }}
          >
            <div className="space-y-2">
              <FieldLabel htmlFor="device-name">Tablet name</FieldLabel>
              <Input
                id="device-name"
                name="name"
                required
                disabled={pending}
                placeholder="Station 1 supply tablet"
              />
            </div>
            <div className="space-y-2">
              <FieldLabel htmlFor="device-location">Station</FieldLabel>
              <Select
                id="device-location"
                name="locationId"
                required
                disabled={pending || locations.length === 0}
                defaultValue=""
              >
                <option value="">Select station</option>
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Button type="submit" size="sm" disabled={pending || locations.length === 0}>
                Create tablet
              </Button>
            </div>
          </form>

          {devices.length === 0 ? (
            <p className="text-sm text-muted-foreground">No station tablets yet.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {devices.map((device) => (
                <DeviceRow
                  key={device.id}
                  device={device}
                  locationLabel={locationName(device.location_id)}
                  locations={locations}
                  pending={pending}
                  revealedUrl={revealedUrl?.id === device.id ? revealedUrl.url : null}
                  onSave={(input) =>
                    run(async () => {
                      await updateStationSupplyDevice(device.id, input);
                    }, "Tablet saved.")
                  }
                  onShowUrl={() =>
                    run(async () => {
                      const result = await revealStationSupplyDeviceUrl(device.id);
                      setRevealedUrl({ id: device.id, url: result.url });
                    }, "Kiosk URL revealed.")
                  }
                  onRotate={() => {
                    if (
                      !window.confirm(
                        "Rotate invalidates the current tablet bookmark. Continue only if the URL leaked or you need a fresh link?"
                      )
                    ) {
                      return;
                    }
                    run(async () => {
                      const result = await rotateStationSupplyDeviceToken(device.id);
                      setRevealedUrl({ id: device.id, url: result.url });
                    }, "New kiosk URL minted. Update the tablet bookmark.");
                  }}
                  onDelete={() =>
                    run(async () => {
                      await deleteStationSupplyDevice(device.id);
                      if (revealedUrl?.id === device.id) setRevealedUrl(null);
                    }, "Tablet deleted.")
                  }
                />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ItemRow({
  item,
  pending,
  onSave,
  onDelete,
}: {
  item: StationSupplyItem;
  pending: boolean;
  onSave: (input: {
    name: string;
    barcode: string;
    unit: string;
    notes: string;
    isActive: boolean;
  }) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [barcode, setBarcode] = useState(item.barcode);
  const [unit, setUnit] = useState(item.unit);
  const [notes, setNotes] = useState(item.notes);
  const [isActive, setIsActive] = useState(item.is_active);

  function startEdit() {
    setName(item.name);
    setBarcode(item.barcode);
    setUnit(item.unit);
    setNotes(item.notes);
    setIsActive(item.is_active);
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setName(item.name);
    setBarcode(item.barcode);
    setUnit(item.unit);
    setNotes(item.notes);
    setIsActive(item.is_active);
  }

  if (!editing) {
    return (
      <li className="flex items-center gap-3 px-3 py-2 text-sm">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium">{item.name}</span>
            {!item.is_active ? (
              <Badge variant="outline" className="shrink-0">
                Inactive
              </Badge>
            ) : null}
          </div>
          <div className="truncate text-xs text-muted-foreground">
            <span className="font-mono">{item.barcode}</span>
            {item.unit ? ` · ${item.unit}` : null}
            {item.notes ? ` · ${item.notes}` : null}
          </div>
        </div>
        <SupplyBarcode value={item.barcode} className="hidden h-12 w-36 shrink-0 sm:block" height={28} />
        <div className="flex shrink-0 gap-1">
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={startEdit}>
            Edit
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={pending}
            onClick={onDelete}
          >
            Delete
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li className="space-y-3 bg-muted/30 p-3">
      <div className="grid gap-2 md:grid-cols-2">
        <Input value={name} disabled={pending} onChange={(e) => setName(e.target.value)} />
        <Input
          value={barcode}
          disabled={pending}
          className="font-mono"
          onChange={(e) => setBarcode(e.target.value)}
        />
        <Input value={unit} disabled={pending} onChange={(e) => setUnit(e.target.value)} />
        <Input value={notes} disabled={pending} onChange={(e) => setNotes(e.target.value)} />
        <Select
          value={isActive ? "yes" : "no"}
          disabled={pending}
          onChange={(e) => setIsActive(e.target.value === "yes")}
        >
          <option value="yes">Active</option>
          <option value="no">Inactive</option>
        </Select>
      </div>
      <SupplyBarcode value={barcode} className="h-14 w-full max-w-xs" height={36} />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={pending}
          onClick={() => {
            onSave({ name, barcode, unit, notes, isActive });
            setEditing(false);
          }}
        >
          Save
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={cancelEdit}>
          Cancel
        </Button>
        <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={onDelete}>
          Delete
        </Button>
      </div>
    </li>
  );
}

function DeviceRow({
  device,
  locationLabel,
  locations,
  pending,
  revealedUrl,
  onSave,
  onShowUrl,
  onRotate,
  onDelete,
}: {
  device: StationSupplyDevice;
  locationLabel: string;
  locations: Pick<Location, "id" | "name">[];
  pending: boolean;
  revealedUrl: string | null;
  onSave: (input: { name: string; locationId: string; isActive: boolean }) => void;
  onShowUrl: () => void;
  onRotate: () => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(device.name);
  const [locationId, setLocationId] = useState(device.location_id);
  const [isActive, setIsActive] = useState(device.is_active);
  const [copied, setCopied] = useState(false);

  return (
    <li className="space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{locationLabel}</Badge>
        {!device.is_active ? <Badge variant="outline">Inactive</Badge> : null}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Input value={name} disabled={pending} onChange={(e) => setName(e.target.value)} />
        <Select
          value={locationId}
          disabled={pending}
          onChange={(e) => setLocationId(e.target.value)}
        >
          {locations.map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </Select>
        <Select
          value={isActive ? "yes" : "no"}
          disabled={pending}
          onChange={(e) => setIsActive(e.target.value === "yes")}
        >
          <option value="yes">Active</option>
          <option value="no">Inactive</option>
        </Select>
      </div>
      {revealedUrl ? (
        <div className="space-y-2">
          <Textarea readOnly value={revealedUrl} className="min-h-0 font-mono text-xs" rows={2} />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={pending}
              onClick={async () => {
                await navigator.clipboard.writeText(revealedUrl);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? "Copied" : "Copy URL"}
            </Button>
            <Button type="button" size="sm" variant="outline" asChild>
              <a href={revealedUrl} target="_blank" rel="noreferrer">
                Open
              </a>
            </Button>
          </div>
        </div>
      ) : device.has_recoverable_token ? (
        <FieldHint>Use Show URL to re-copy the current kiosk link without invalidating the tablet.</FieldHint>
      ) : (
        <FieldHint>
          No recoverable URL yet. Rotate once to enable Show URL, then bookmark that link on the
          tablet.
        </FieldHint>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={pending}
          onClick={() => onSave({ name, locationId, isActive })}
        >
          Save
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={pending || !device.has_recoverable_token}
          onClick={onShowUrl}
        >
          Show URL
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={onRotate}>
          Rotate URL
        </Button>
        <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={onDelete}>
          Delete
        </Button>
      </div>
    </li>
  );
}
