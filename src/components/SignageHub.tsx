"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Copy, ExternalLink, RefreshCw } from "lucide-react";
import {
  createSignageDisplay,
  createSignageRoom,
  deleteSignageDisplay,
  deleteSignageRoom,
  getSignageDisplayUrl,
  rotateSignageDisplayToken,
  runSignageSyncNow,
  saveSignageIntegration,
  testSignageConnection,
  updateSignageDisplay,
  updateSignageRoom,
} from "@/app/signage/actions";
import type { Location } from "@/lib/locations-types";
import {
  DEFAULT_SIGNAGE_SITE_MAP,
  SIGNAGE_LAYOUT_LABELS,
  SIGNAGE_SITE_MAPS,
  defaultLayoutForKind,
  layoutsForKind,
  type SignageDisplay,
  type SignageDisplayKind,
  type SignageIntegrationPublic,
  type SignageLayoutKey,
  type SignageRoom,
  type SignageSiteMapKey,
} from "@/lib/signage-types";
import { formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { FieldError, FieldHint, FieldLabel, FieldSuccess } from "@/components/ui/Field";
import { Input, Select, Textarea } from "@/components/ui/Input";

const createSectionClassName =
  "grid gap-3 rounded-lg border border-dashed border-border bg-muted/50 p-4 md:grid-cols-2";

type Props = {
  integration: SignageIntegrationPublic | null;
  rooms: SignageRoom[];
  displays: SignageDisplay[];
  locations: Pick<Location, "id" | "name">[];
};

export function SignageHub({ integration, rooms, displays, locations }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revealedUrl, setRevealedUrl] = useState<{ id: string; url: string } | null>(null);
  /** Displays that gained a recoverable token this session (after rotate/create). */
  const [recoverableIds, setRecoverableIds] = useState<string[]>([]);
  const [roomsOpen, setRoomsOpen] = useState(true);
  const [displaysOpen, setDisplaysOpen] = useState(true);

  const activeRooms = useMemo(() => rooms.filter((r) => r.is_active), [rooms]);

  function canShowUrl(display: SignageDisplay) {
    return display.has_recoverable_token || recoverableIds.includes(display.id);
  }

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("signage-reveal");
      if (!raw) return;
      sessionStorage.removeItem("signage-reveal");
      const parsed = JSON.parse(raw) as { id?: string; url?: string };
      if (parsed.id && parsed.url) {
        setRevealedUrl({ id: parsed.id, url: parsed.url });
        setRecoverableIds((prev) => (prev.includes(parsed.id!) ? prev : [...prev, parsed.id!]));
      }
    } catch {
      // Ignore corrupt session values.
    }
  }, []);

  function run(
    action: () => Promise<void>,
    success?: string,
    options?: { refresh?: boolean }
  ) {
    const shouldRefresh = options?.refresh !== false;
    setError(null);
    setMessage(null);
    startTransition(async () => {
      try {
        await action();
        if (success) setMessage(success);
        if (shouldRefresh) router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return (
    <div className="space-y-8">
      {error ? <FieldError>{error}</FieldError> : null}
      {message ? <FieldSuccess>{message}</FieldSuccess> : null}

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
          <div className="text-sm text-muted-foreground">
            Last sync:{" "}
            {integration?.last_sync_at ? formatDateTime(integration.last_sync_at) : "Never"}
            {integration ? (
              <>
                {" · "}
                <Badge
                  variant={
                    integration.last_sync_status === "ok"
                      ? "default"
                      : integration.last_sync_status === "error"
                        ? "destructive"
                        : "secondary"
                  }
                >
                  {integration.last_sync_status}
                </Badge>
              </>
            ) : null}
            {integration?.last_sync_error ? (
              <p className="mt-2 text-destructive">{integration.last_sync_error}</p>
            ) : null}
          </div>
          <Button
            type="button"
            variant="secondary"
            disabled={pending || !integration}
            onClick={() =>
              run(async () => {
                const result = await runSignageSyncNow();
                setMessage(`Synced ${result.rooms} room calendar(s).`);
              })
            }
          >
            <RefreshCw className="h-4 w-4" />
            Sync now
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-0">
          <button
            type="button"
            className="flex w-full items-start gap-2 p-6 text-left"
            aria-expanded={roomsOpen}
            onClick={() => setRoomsOpen((v) => !v)}
          >
            <ChevronDown
              className={cn(
                "mt-1 h-5 w-5 shrink-0 text-muted-foreground transition-transform",
                !roomsOpen && "-rotate-90"
              )}
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-xl">Rooms</CardTitle>
                <Badge variant="secondary">{rooms.length}</Badge>
              </div>
              <CardDescription>
                Map each bookable Outlook room resource mailbox to a display name.
              </CardDescription>
            </div>
          </button>
        </CardHeader>
        {roomsOpen ? (
          <CardContent className="space-y-6">
            <form
              className={createSectionClassName}
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                run(async () => {
                  await createSignageRoom({
                    name: String(form.get("name") ?? ""),
                    outlookUpn: String(form.get("outlookUpn") ?? ""),
                    locationId: String(form.get("locationId") ?? "") || null,
                  });
                  event.currentTarget.reset();
                }, "Room added.");
              }}
            >
              <div className="space-y-2">
                <FieldLabel htmlFor="room-name">Display name</FieldLabel>
                <Input
                  id="room-name"
                  name="name"
                  required
                  disabled={pending}
                  placeholder="Training Room A"
                />
              </div>
              <div className="space-y-2">
                <FieldLabel htmlFor="room-upn">Outlook room mailbox (UPN)</FieldLabel>
                <Input
                  id="room-upn"
                  name="outlookUpn"
                  required
                  disabled={pending}
                  placeholder="training.a@contoso.com"
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <FieldLabel htmlFor="room-location">Station / site (optional)</FieldLabel>
                <Select id="room-location" name="locationId" disabled={pending} defaultValue="">
                  <option value="">None</option>
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Button type="submit" size="sm" disabled={pending}>
                  Add room
                </Button>
              </div>
            </form>

            <ul className="divide-y rounded-lg border">
              {rooms.length === 0 ? (
                <li className="p-4 text-sm text-muted-foreground">No rooms yet.</li>
              ) : (
                rooms.map((room) => (
                  <RoomRow
                    key={room.id}
                    room={room}
                    locations={locations}
                    pending={pending}
                    onSave={(input) =>
                      run(async () => {
                        await updateSignageRoom(room.id, input);
                      }, "Room updated.")
                    }
                    onDelete={() =>
                      run(async () => {
                        await deleteSignageRoom(room.id);
                      }, "Room deleted.")
                    }
                  />
                ))
              )}
            </ul>
          </CardContent>
        ) : null}
      </Card>

      <Card>
        <CardHeader className="p-0">
          <button
            type="button"
            className="flex w-full items-start gap-2 p-6 text-left"
            aria-expanded={displaysOpen}
            onClick={() => setDisplaysOpen((v) => !v)}
          >
            <ChevronDown
              className={cn(
                "mt-1 h-5 w-5 shrink-0 text-muted-foreground transition-transform",
                !displaysOpen && "-rotate-90"
              )}
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-xl">Displays</CardTitle>
                <Badge variant="secondary">{displays.length}</Badge>
              </div>
              <CardDescription>
                Create a door sign or campus board, then paste the URL into the BrightSign HTML5/URL
                app. Rotate the token if a URL is exposed. Players should disable screensaver and
                auto-reload every few minutes if the browser cache sticks.
              </CardDescription>
            </div>
          </button>
        </CardHeader>
        {displaysOpen ? (
          <CardContent className="space-y-6">
            <CreateDisplayForm
              rooms={activeRooms}
              pending={pending}
              onCreate={(input) =>
                run(async () => {
                  const result = await createSignageDisplay(input);
                  try {
                    sessionStorage.setItem(
                      "signage-reveal",
                      JSON.stringify({ id: result.display.id, url: result.url })
                    );
                  } catch {
                    setRevealedUrl({ id: result.display.id, url: result.url });
                  }
                }, "Display created. Copy the BrightSign URL below. You can view it again any time with Show URL.")
              }
            />

            {revealedUrl ? (
              <div className="rounded-lg border border-primary/40 bg-primary/5 p-4">
                <p className="mb-2 text-sm font-medium">BrightSign URL</p>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="break-all text-xs">{revealedUrl.url}</code>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await navigator.clipboard.writeText(revealedUrl.url);
                      setMessage("URL copied.");
                    }}
                  >
                    <Copy className="h-4 w-4" />
                    Copy
                  </Button>
                  <Button type="button" size="sm" variant="ghost" asChild>
                    <a href={revealedUrl.url} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-4 w-4" />
                      Preview
                    </a>
                  </Button>
                </div>
              </div>
            ) : null}

            <ul className="divide-y rounded-lg border">
              {displays.length === 0 ? (
                <li className="p-4 text-sm text-muted-foreground">No displays yet.</li>
              ) : (
                displays.map((display) => (
                  <DisplayRow
                    key={display.id}
                    display={display}
                    rooms={rooms}
                    pending={pending}
                    revealedUrl={revealedUrl?.id === display.id ? revealedUrl.url : null}
                    canShowUrl={canShowUrl(display)}
                  onSave={(input) =>
                    run(async () => {
                      await updateSignageDisplay(display.id, {
                        ...input,
                        siteMapKey: display.kind === "overview" ? input.siteMapKey : null,
                      });
                    }, "Display updated.")
                  }
                    onShowUrl={() =>
                      run(
                        async () => {
                          const result = await getSignageDisplayUrl(display.id);
                          setRevealedUrl({ id: display.id, url: result.url });
                        },
                        "BrightSign URL revealed.",
                        { refresh: false }
                      )
                    }
                    onHideUrl={() => setRevealedUrl(null)}
                    onRotate={() =>
                      run(
                        async () => {
                          const result = await rotateSignageDisplayToken(display.id);
                          setRecoverableIds((prev) =>
                            prev.includes(display.id) ? prev : [...prev, display.id]
                          );
                          setRevealedUrl({ id: display.id, url: result.url });
                        },
                        "Token rotated. Update the BrightSign player with the new URL.",
                        { refresh: false }
                      )
                    }
                    onDelete={() =>
                      run(async () => {
                        await deleteSignageDisplay(display.id);
                        if (revealedUrl?.id === display.id) setRevealedUrl(null);
                      }, "Display deleted.")
                    }
                  />
                ))
              )}
            </ul>
          </CardContent>
        ) : null}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Microsoft 365 connection</CardTitle>
          <CardDescription>
            Register an Azure app with application permission <code>Calendars.Read</code>,
            admin-consent it, and restrict access to room mailboxes with an application access policy
            when possible.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              run(async () => {
                await saveSignageIntegration({
                  tenantId: String(form.get("tenantId") ?? ""),
                  appClientId: String(form.get("appClientId") ?? ""),
                  clientSecret: String(form.get("clientSecret") ?? ""),
                });
              }, "Connection settings saved.");
            }}
          >
            <div className="space-y-2">
              <FieldLabel htmlFor="tenantId">Directory (tenant) ID</FieldLabel>
              <Input
                id="tenantId"
                name="tenantId"
                required
                defaultValue={integration?.tenant_id ?? ""}
                disabled={pending}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              />
            </div>
            <div className="space-y-2">
              <FieldLabel htmlFor="appClientId">Application (client) ID</FieldLabel>
              <Input
                id="appClientId"
                name="appClientId"
                required
                defaultValue={integration?.app_client_id ?? ""}
                disabled={pending}
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <FieldLabel htmlFor="clientSecret">Client secret</FieldLabel>
              <Input
                id="clientSecret"
                name="clientSecret"
                type="password"
                autoComplete="off"
                disabled={pending}
                placeholder={
                  integration?.has_client_secret
                    ? "Leave blank to keep the current secret"
                    : "Required"
                }
              />
              <FieldHint>Stored encrypted server-side. Never shown again after save.</FieldHint>
            </div>
            <div className="flex flex-wrap gap-2 md:col-span-2">
              <Button type="submit" disabled={pending}>
                Save connection
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={pending || !integration}
                onClick={() =>
                  run(async () => {
                    const result = await testSignageConnection();
                    setMessage(
                      result.checkedRoom
                        ? `Connection OK. Read the calendar for ${result.checkedRoom}.`
                        : "Credentials OK. Add a room, then test again to confirm calendar access."
                    );
                  })
                }
              >
                Test connection
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function RoomRow({
  room,
  locations,
  pending,
  onSave,
  onDelete,
}: {
  room: SignageRoom;
  locations: Pick<Location, "id" | "name">[];
  pending: boolean;
  onSave: (input: {
    name: string;
    outlookUpn: string;
    locationId: string | null;
    isActive: boolean;
  }) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(room.name);
  const [outlookUpn, setOutlookUpn] = useState(room.outlook_upn);
  const [locationId, setLocationId] = useState(room.location_id ?? "");
  const [isActive, setIsActive] = useState(room.is_active);

  return (
    <li className="space-y-3 p-4">
      <div className="grid gap-3 md:grid-cols-2">
        <Input value={name} disabled={pending} onChange={(e) => setName(e.target.value)} />
        <Input value={outlookUpn} disabled={pending} onChange={(e) => setOutlookUpn(e.target.value)} />
        <Select
          value={locationId}
          disabled={pending}
          onChange={(e) => setLocationId(e.target.value)}
        >
          <option value="">No station link</option>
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
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={pending}
          onClick={() =>
            onSave({
              name,
              outlookUpn,
              locationId: locationId || null,
              isActive,
            })
          }
        >
          Save
        </Button>
        <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={onDelete}>
          Delete
        </Button>
      </div>
    </li>
  );
}

function CreateDisplayForm({
  rooms,
  pending,
  onCreate,
}: {
  rooms: SignageRoom[];
  pending: boolean;
  onCreate: (input: {
    name: string;
    kind: SignageDisplayKind;
    layoutKey: SignageLayoutKey;
    roomId?: string | null;
    roomIds?: string[];
    siteMapKey?: SignageSiteMapKey;
  }) => void;
}) {
  const [kind, setKind] = useState<SignageDisplayKind>("room");
  const [layoutKey, setLayoutKey] = useState<SignageLayoutKey>(defaultLayoutForKind("room"));
  const [siteMapKey, setSiteMapKey] = useState<SignageSiteMapKey>(DEFAULT_SIGNAGE_SITE_MAP);
  const [selectedRooms, setSelectedRooms] = useState<string[]>([]);

  return (
    <form
      className={createSectionClassName}
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        onCreate({
          name: String(form.get("name") ?? ""),
          kind,
          layoutKey,
          roomId: kind === "room" ? String(form.get("roomId") ?? "") || null : null,
          roomIds: kind === "overview" ? selectedRooms : [],
          siteMapKey: kind === "overview" ? siteMapKey : undefined,
        });
      }}
    >
      <div className="space-y-2">
        <FieldLabel htmlFor="display-name">Name</FieldLabel>
        <Input id="display-name" name="name" required disabled={pending} placeholder="Lobby overview" />
      </div>
      <div className="space-y-2">
        <FieldLabel htmlFor="display-kind">Type</FieldLabel>
        <Select
          id="display-kind"
          value={kind}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.value as SignageDisplayKind;
            setKind(next);
            setLayoutKey(defaultLayoutForKind(next));
          }}
        >
          <option value="room">Door sign (one room)</option>
          <option value="overview">Campus overview</option>
        </Select>
      </div>
      <div className="space-y-2">
        <FieldLabel htmlFor="display-layout">Layout preset</FieldLabel>
        <Select
          id="display-layout"
          value={layoutKey}
          disabled={pending}
          onChange={(e) => setLayoutKey(e.target.value as SignageLayoutKey)}
        >
          {layoutsForKind(kind).map((key) => (
            <option key={key} value={key}>
              {SIGNAGE_LAYOUT_LABELS[key]}
            </option>
          ))}
        </Select>
      </div>
      {kind === "room" ? (
        <div className="space-y-2">
          <FieldLabel htmlFor="display-room">Room</FieldLabel>
          <Select id="display-room" name="roomId" required disabled={pending || rooms.length === 0}>
            <option value="">Select room</option>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </Select>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <FieldLabel htmlFor="display-site-map">Site map</FieldLabel>
            <Select
              id="display-site-map"
              value={siteMapKey}
              disabled={pending}
              onChange={(e) => setSiteMapKey(e.target.value as SignageSiteMapKey)}
            >
              {SIGNAGE_SITE_MAPS.map((map) => (
                <option key={map.key} value={map.key}>
                  {map.label}
                </option>
              ))}
            </Select>
            <FieldHint>HQ or Training Center map shown on the right side of campus boards.</FieldHint>
          </div>
          <div className="space-y-2 md:col-span-2">
            <FieldLabel>Rooms on this board</FieldLabel>
            <div className="grid gap-2 sm:grid-cols-2">
              {rooms.map((room) => {
                const checked = selectedRooms.includes(room.id);
                return (
                  <label key={room.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={pending}
                      onChange={(e) => {
                        setSelectedRooms((prev) =>
                          e.target.checked ? [...prev, room.id] : prev.filter((id) => id !== room.id)
                        );
                      }}
                    />
                    {room.name}
                  </label>
                );
              })}
            </div>
          </div>
        </>
      )}
      <div>
        <Button type="submit" size="sm" disabled={pending || rooms.length === 0}>
          Create display
        </Button>
      </div>
    </form>
  );
}

function DisplayRow({
  display,
  rooms,
  pending,
  revealedUrl,
  canShowUrl,
  onSave,
  onShowUrl,
  onHideUrl,
  onRotate,
  onDelete,
}: {
  display: SignageDisplay;
  rooms: SignageRoom[];
  pending: boolean;
  revealedUrl: string | null;
  canShowUrl: boolean;
  onShowUrl: () => void;
  onHideUrl: () => void;
  onSave: (input: {
    name: string;
    layoutKey: SignageLayoutKey;
    roomId: string | null;
    roomIds: string[];
    siteMapKey: SignageSiteMapKey;
    isActive: boolean;
  }) => void;
  onRotate: () => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(display.name);
  const [layoutKey, setLayoutKey] = useState(display.layout_key);
  const [roomId, setRoomId] = useState(display.room_id ?? "");
  const [roomIds, setRoomIds] = useState(display.room_ids ?? []);
  const [siteMapKey, setSiteMapKey] = useState<SignageSiteMapKey>(
    display.site_map_key ?? DEFAULT_SIGNAGE_SITE_MAP
  );
  const [isActive, setIsActive] = useState(display.is_active);

  return (
    <li className="space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{display.kind === "room" ? "Door sign" : "Overview"}</Badge>
        {!display.is_active ? <Badge variant="outline">Inactive</Badge> : null}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Input value={name} disabled={pending} onChange={(e) => setName(e.target.value)} />
        <Select
          value={layoutKey}
          disabled={pending}
          onChange={(e) => setLayoutKey(e.target.value as SignageLayoutKey)}
        >
          {layoutsForKind(display.kind).map((key) => (
            <option key={key} value={key}>
              {SIGNAGE_LAYOUT_LABELS[key]}
            </option>
          ))}
        </Select>
        {display.kind === "room" ? (
          <Select value={roomId} disabled={pending} onChange={(e) => setRoomId(e.target.value)}>
            <option value="">Select room</option>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </Select>
        ) : (
          <>
            <div className="space-y-2">
              <FieldLabel>Site map</FieldLabel>
              <Select
                value={siteMapKey}
                disabled={pending}
                onChange={(e) => setSiteMapKey(e.target.value as SignageSiteMapKey)}
              >
                {SIGNAGE_SITE_MAPS.map((map) => (
                  <option key={map.key} value={map.key}>
                    {map.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2 md:col-span-2">
              <FieldLabel>Rooms</FieldLabel>
              <div className="grid gap-2 sm:grid-cols-2">
                {rooms.map((room) => {
                  const checked = roomIds.includes(room.id);
                  return (
                    <label key={room.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={pending}
                        onChange={(e) => {
                          setRoomIds((prev) =>
                            e.target.checked ? [...prev, room.id] : prev.filter((id) => id !== room.id)
                          );
                        }}
                      />
                      {room.name}
                    </label>
                  );
                })}
              </div>
            </div>
          </>
        )}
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
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(revealedUrl);
              }}
            >
              <Copy className="h-4 w-4" />
              Copy
            </Button>
            <Button type="button" size="sm" variant="ghost" asChild>
              <a href={revealedUrl} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" />
                Preview
              </a>
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={onHideUrl}>
              Hide
            </Button>
          </div>
          <FieldHint>
            Copy this from the live site, not localhost, so the BrightSign player can reach it.
          </FieldHint>
        </div>
      ) : canShowUrl ? (
        <FieldHint>
          Click Show URL to view the BrightSign URL. Rotate URL mints a new one and stops the old one
          working.
        </FieldHint>
      ) : (
        <FieldHint>
          No recoverable URL yet. Click Rotate URL once to enable Show URL, then update the BrightSign
          player with the new link.
        </FieldHint>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={pending}
          onClick={() =>
            onSave({
              name,
              layoutKey,
              roomId: roomId || null,
              roomIds,
              siteMapKey,
              isActive,
            })
          }
        >
          Save
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending || !canShowUrl}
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
