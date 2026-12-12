"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  createClient,
  updateClient,
  updateClientOpsSettings,
  type ClientWithModules,
} from "@/app/admin/clients/actions";
import { ClientModulesEditor } from "@/components/ClientModulesEditor";
import { PlatformModuleOrderEditor } from "@/components/PlatformModuleOrderEditor";
import type { PlatformModuleOrderItem } from "@/lib/client-modules";
import type { Client } from "@/lib/clients";
import { ORG_PROFILES, orgProfileLabel, type OrgProfile } from "@/lib/org-profiles";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";

type WizardStep = "profile" | "identity" | "review" | "settings";

const WIZARD_STEPS: { key: WizardStep; label: string }[] = [
  { key: "profile", label: "Org profile" },
  { key: "identity", label: "Identity" },
  { key: "review", label: "Create" },
  { key: "settings", label: "Ops defaults" },
];

const PROFILE_SEED_NOTES: Record<OrgProfile, string[]> = {
  fire_career: [
    "Ranks: Firefighter → Fire Chief (Battalion Chief is shift supervisor)",
    "Permission levels: Recruit, Firefighter, Captain",
    "Fire taskbook pack and incident catalogs",
    "All modules on except PDIP, Signage, Station Supplies, Callouts",
  ],
  sar_volunteer: [
    "Ranks: Member, Field Team Leader, Operations Lead, Incident Commander, Support",
    "Permission levels: Applicant, Member, Team Lead (with Callouts)",
    "Teams: Ground, K9, Rope, Swiftwater, UAS, Mounted, Support",
    "SAR taskbook pack and mission catalogs; Callouts on, shift/fleet modules off",
  ],
};

function OrgProfileBadge({ profile }: { profile: OrgProfile | undefined }) {
  const value = profile ?? "fire_career";
  return (
    <Badge variant={value === "sar_volunteer" ? "default" : "secondary"} className="text-[10px]">
      {value === "sar_volunteer" ? "SAR" : "Fire"}
    </Badge>
  );
}

function ClientOpsSettingsForm({
  client,
  submitLabel,
  completeOnboarding,
  onDone,
}: {
  client: Client;
  submitLabel: string;
  completeOnboarding?: boolean;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [agencyName, setAgencyName] = useState(client.agency_display_name ?? client.name);
  const [timezone, setTimezone] = useState(client.timezone ?? "America/Los_Angeles");
  const [lat, setLat] = useState(client.default_map_lat?.toString() ?? "");
  const [lng, setLng] = useState(client.default_map_lng?.toString() ?? "");
  const [zoom, setZoom] = useState(client.default_map_zoom?.toString() ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await updateClientOpsSettings({
        id: client.id,
        agencyDisplayName: agencyName,
        timezone,
        defaultMapLat: lat,
        defaultMapLng: lng,
        defaultMapZoom: zoom,
        completeOnboarding,
      });
      router.refresh();
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <FieldLabel htmlFor={`agency-${client.id}`}>Agency display name</FieldLabel>
        <Input
          id={`agency-${client.id}`}
          value={agencyName}
          onChange={(e) => setAgencyName(e.target.value)}
        />
        <FieldHint>Shown on incident units and exports.</FieldHint>
      </div>
      <div className="space-y-1.5">
        <FieldLabel htmlFor={`tz-${client.id}`}>Timezone</FieldLabel>
        <Input
          id={`tz-${client.id}`}
          value={timezone}
          placeholder="America/Los_Angeles"
          onChange={(e) => setTimezone(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <FieldLabel htmlFor={`lat-${client.id}`}>Default map latitude</FieldLabel>
        <Input
          id={`lat-${client.id}`}
          type="number"
          step="any"
          value={lat}
          onChange={(e) => setLat(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <FieldLabel htmlFor={`lng-${client.id}`}>Default map longitude</FieldLabel>
        <Input
          id={`lng-${client.id}`}
          type="number"
          step="any"
          value={lng}
          onChange={(e) => setLng(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <FieldLabel htmlFor={`zoom-${client.id}`}>Default map zoom</FieldLabel>
        <Input
          id={`zoom-${client.id}`}
          type="number"
          step="any"
          value={zoom}
          placeholder="14"
          onChange={(e) => setZoom(e.target.value)}
        />
      </div>
      {error ? <FieldError className="sm:col-span-2">{error}</FieldError> : null}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? "Saving..." : submitLabel}
        </Button>
        {onDone && !completeOnboarding ? (
          <Button type="button" size="sm" variant="outline" disabled={saving} onClick={onDone}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function CreateClientWizard() {
  const router = useRouter();
  const [step, setStep] = useState<WizardStep>("profile");
  const [orgProfile, setOrgProfile] = useState<OrgProfile>("fire_career");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [agencyName, setAgencyName] = useState("");
  const [created, setCreated] = useState<Client | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function reset() {
    setStep("profile");
    setOrgProfile("fire_career");
    setCode("");
    setName("");
    setAgencyName("");
    setCreated(null);
    setError(null);
  }

  async function onCreate() {
    setError(null);
    setLoading(true);
    try {
      const client = await createClient({ code, name, orgProfile, agencyDisplayName: agencyName });
      setCreated(client);
      setStep("settings");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create client");
    } finally {
      setLoading(false);
    }
  }

  const stepIndex = WIZARD_STEPS.findIndex((row) => row.key === step);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Onboard a client</CardTitle>
        <CardDescription>
          Pick an org profile, set the Client ID code used at login, and create the tenant. Starter
          ranks, permission levels, taskbooks, modules, and catalogs are seeded for the profile.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <ol className="flex flex-wrap gap-2 text-xs">
          {WIZARD_STEPS.map((row, index) => (
            <li
              key={row.key}
              className={cn(
                "rounded-full border px-3 py-1",
                index === stepIndex && "border-primary bg-primary text-primary-foreground",
                index < stepIndex && "text-muted-foreground line-through"
              )}
            >
              {index + 1}. {row.label}
            </li>
          ))}
        </ol>

        {step === "profile" ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              {ORG_PROFILES.map((profile) => (
                <button
                  key={profile}
                  type="button"
                  onClick={() => setOrgProfile(profile)}
                  className={cn(
                    "rounded-md border p-4 text-left transition-colors hover:bg-muted/50",
                    orgProfile === profile && "border-primary ring-2 ring-primary/30"
                  )}
                >
                  <p className="font-medium">{orgProfileLabel(profile)}</p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                    {PROFILE_SEED_NOTES[profile].map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </button>
              ))}
            </div>
            <Button type="button" onClick={() => setStep("identity")}>
              Next
            </Button>
          </div>
        ) : null}

        {step === "identity" ? (
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              setStep("review");
            }}
          >
            <div className="space-y-1.5">
              <FieldLabel htmlFor="client-code">Client ID code</FieldLabel>
              <Input
                id="client-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder={orgProfile === "sar_volunteer" ? "COUNTYSAR" : "ACMEFD"}
                className="uppercase tracking-wide"
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="client-name">Display name</FieldLabel>
              <Input
                id="client-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  orgProfile === "sar_volunteer" ? "County Search & Rescue" : "Acme Fire Department"
                }
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <FieldLabel htmlFor="client-agency">Agency display name (optional)</FieldLabel>
              <Input
                id="client-agency"
                value={agencyName}
                onChange={(e) => setAgencyName(e.target.value)}
                placeholder="Defaults to display name"
              />
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setStep("profile")}>
                Back
              </Button>
              <Button type="submit">Next</Button>
            </div>
          </form>
        ) : null}

        {step === "review" ? (
          <div className="space-y-4">
            <dl className="grid gap-2 rounded-md border p-4 text-sm sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted-foreground">Org profile</dt>
              <dd>{orgProfileLabel(orgProfile)}</dd>
              <dt className="text-muted-foreground">Client ID</dt>
              <dd className="font-medium tracking-wide">{code}</dd>
              <dt className="text-muted-foreground">Display name</dt>
              <dd>{name}</dd>
              <dt className="text-muted-foreground">Agency name</dt>
              <dd>{agencyName.trim() || name}</dd>
            </dl>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {PROFILE_SEED_NOTES[orgProfile].map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
            {error ? <FieldError>{error}</FieldError> : null}
            <div className="flex gap-2">
              <Button type="button" variant="outline" disabled={loading} onClick={() => setStep("identity")}>
                Back
              </Button>
              <Button type="button" disabled={loading} onClick={() => void onCreate()}>
                {loading ? "Creating..." : "Create client"}
              </Button>
            </div>
          </div>
        ) : null}

        {step === "settings" && created ? (
          <div className="space-y-3">
            <p className="text-sm">
              Created <span className="font-medium tracking-wide">{created.code}</span>. Starter
              data was seeded for the {orgProfileLabel(created.org_profile ?? orgProfile)} profile.
              Set ops defaults now, or finish later from the client list.
            </p>
            <ClientOpsSettingsForm
              client={created}
              submitLabel="Save and finish onboarding"
              completeOnboarding
              onDone={reset}
            />
            <Button type="button" variant="ghost" size="sm" onClick={reset}>
              Skip for now
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function ClientsAdminUi({
  clients,
  masterOrder,
}: {
  clients: ClientWithModules[];
  masterOrder: PlatformModuleOrderItem[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [rowLoading, setRowLoading] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editName, setEditName] = useState("");
  const [modulesOpenId, setModulesOpenId] = useState<string | null>(null);
  const [settingsOpenId, setSettingsOpenId] = useState<string | null>(null);

  function startEdit(client: ClientWithModules) {
    setError(null);
    setEditingId(client.id);
    setEditCode(client.code);
    setEditName(client.name);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditCode("");
    setEditName("");
  }

  async function onSave(client: ClientWithModules) {
    setError(null);
    setRowLoading(client.id);
    try {
      await updateClient({
        id: client.id,
        code: editCode,
        name: editName,
        isActive: client.is_active,
      });
      cancelEdit();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update client");
    } finally {
      setRowLoading(null);
    }
  }

  async function onToggleActive(client: ClientWithModules) {
    setError(null);
    setRowLoading(client.id);
    try {
      await updateClient({
        id: client.id,
        name: client.name,
        isActive: !client.is_active,
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update client");
    } finally {
      setRowLoading(null);
    }
  }

  return (
    <div className="space-y-8">
      <CreateClientWizard />

      <Card>
        <CardHeader>
          <CardTitle>Clients</CardTitle>
          <CardDescription>
            Edit the display name and Client ID, set ops defaults, then open Modules to turn
            features on/off and set a custom order for that client.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {clients.length === 0 ? (
            <p className="text-sm text-muted-foreground">No clients yet.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border">
              {clients.map((client) => {
                const isEditing = editingId === client.id;
                const busy = rowLoading === client.id;
                const modulesOpen = modulesOpenId === client.id;
                const settingsOpen = settingsOpenId === client.id;
                const enabledCount = client.modules.filter((module) => module.enabled).length;
                const onboardingDone = Boolean(client.onboarding_completed_at);
                return (
                  <li key={client.id} className="space-y-3 px-4 py-3">
                    {isEditing ? (
                      <form
                        className="grid gap-3 sm:grid-cols-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void onSave(client);
                        }}
                      >
                        <div className="space-y-2">
                          <label className="text-sm font-medium" htmlFor={`edit-code-${client.id}`}>
                            Client ID code
                          </label>
                          <Input
                            id={`edit-code-${client.id}`}
                            required
                            value={editCode}
                            onChange={(e) => setEditCode(e.target.value.toUpperCase())}
                            className="uppercase tracking-wide"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium" htmlFor={`edit-name-${client.id}`}>
                            Display name
                          </label>
                          <Input
                            id={`edit-name-${client.id}`}
                            required
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                          />
                        </div>
                        <div className="flex flex-wrap gap-2 sm:col-span-2">
                          <Button type="submit" disabled={busy}>
                            {busy ? "Saving..." : "Save"}
                          </Button>
                          <Button type="button" variant="outline" disabled={busy} onClick={cancelEdit}>
                            Cancel
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-medium tracking-wide">{client.code}</p>
                            <OrgProfileBadge profile={client.org_profile} />
                            {!onboardingDone ? (
                              <Badge variant="outline" className="text-[10px]">
                                Onboarding
                              </Badge>
                            ) : null}
                          </div>
                          <p className="text-sm text-muted-foreground">{client.name}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {enabledCount}/{client.modules.length} modules on
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={
                              client.is_active
                                ? "text-xs font-medium text-green-700"
                                : "text-xs font-medium text-muted-foreground"
                            }
                          >
                            {client.is_active ? "Active" : "Inactive"}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              setSettingsOpenId((current) => (current === client.id ? null : client.id))
                            }
                          >
                            {settingsOpen ? "Hide settings" : "Settings"}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              setModulesOpenId((current) => (current === client.id ? null : client.id))
                            }
                          >
                            {modulesOpen ? "Hide modules" : "Modules"}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() => startEdit(client)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() => void onToggleActive(client)}
                          >
                            {client.is_active ? "Deactivate" : "Activate"}
                          </Button>
                        </div>
                      </div>
                    )}
                    {settingsOpen ? (
                      <ClientOpsSettingsForm
                        client={client}
                        submitLabel={onboardingDone ? "Save settings" : "Save and finish onboarding"}
                        completeOnboarding={!onboardingDone}
                        onDone={() => setSettingsOpenId(null)}
                      />
                    ) : null}
                    {modulesOpen ? (
                      <ClientModulesEditor
                        clientId={client.id}
                        modules={client.modules}
                        allowToggle
                        title="Client modules"
                        description="Turn modules on or off for this client, then drag to set a custom nav order."
                      />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <PlatformModuleOrderEditor items={masterOrder} />

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
