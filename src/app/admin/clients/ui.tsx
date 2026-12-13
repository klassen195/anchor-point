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
import {
  ORG_PROFILES,
  defaultRanksForProfile,
  defaultTeamsForProfile,
  isSarOrgProfile,
  orgProfileLabel,
  orgProfileShortLabel,
  orgProfileUsesShifts,
  type OrgProfile,
  type SeedRankDraft,
  type SeedTeamDraft,
} from "@/lib/org-profiles";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import type { CreateClientAdminInvite } from "@/app/admin/clients/actions";

type WizardStep = "profile" | "admins" | "identity" | "structure" | "review" | "settings";

const WIZARD_STEPS: { key: WizardStep; label: string }[] = [
  { key: "profile", label: "Org profile" },
  { key: "admins", label: "Admin invite" },
  { key: "identity", label: "Identity" },
  { key: "structure", label: "Structure" },
  { key: "review", label: "Create" },
  { key: "settings", label: "Ops defaults" },
];

const PROFILE_SEED_NOTES: Record<OrgProfile, string[]> = {
  fire_career: [
    "Permission levels: Recruit, Firefighter, Captain",
    "Fire taskbook pack and incident catalogs",
    "Platoon shifts on; Policy Tracker, PDIP, Signage, Station Supplies, Callouts off",
    "Customize ranks later in the wizard",
  ],
  fire_combination: [
    "Permission levels: Recruit, Firefighter, Captain",
    "Fire taskbook pack and incident catalogs",
    "Platoon shifts on for career staff; same core modules as career fire",
    "Customize ranks later in the wizard",
  ],
  fire_volunteer: [
    "Permission levels: Recruit, Firefighter, Captain",
    "Fire taskbook pack and incident catalogs",
    "Shift exchange/plan off by default; fleet stays available",
    "Customize ranks later in the wizard",
  ],
  sar_volunteer: [
    "Permission levels: Applicant, Member, Team Lead (with Callouts)",
    "SAR taskbook pack and mission catalogs",
    "Callouts on; shift/fleet and Policy Tracker off by default",
    "Customize teams and ranks later in the wizard",
  ],
};

function emptyTeam(): SeedTeamDraft {
  return { name: "", code: "" };
}

function emptyRank(profile: OrgProfile): SeedRankDraft {
  return {
    name: "",
    is_shift_supervisor: false,
    is_entry_rank: false,
    has_title: false,
    title_only: false,
    no_probation: isSarOrgProfile(profile) || profile === "fire_volunteer",
    swing_up_eligible: orgProfileUsesShifts(profile),
  };
}

function OrgProfileBadge({ profile }: { profile: OrgProfile | undefined }) {
  const value = profile ?? "fire_career";
  return (
    <Badge variant={isSarOrgProfile(value) ? "default" : "secondary"} className="text-[10px]">
      {orgProfileShortLabel(value)}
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
  const [adminEmail, setAdminEmail] = useState("");
  const [adminFirstName, setAdminFirstName] = useState("");
  const [adminLastName, setAdminLastName] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [agencyName, setAgencyName] = useState("");
  const [teams, setTeams] = useState<SeedTeamDraft[]>(() => defaultTeamsForProfile("fire_career"));
  const [ranks, setRanks] = useState<SeedRankDraft[]>(() => defaultRanksForProfile("fire_career"));
  const [created, setCreated] = useState<Client | null>(null);
  const [adminInvite, setAdminInvite] = useState<CreateClientAdminInvite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const usesShifts = orgProfileUsesShifts(orgProfile);
  const isSar = isSarOrgProfile(orgProfile);

  function selectProfile(profile: OrgProfile) {
    setOrgProfile(profile);
    setTeams(defaultTeamsForProfile(profile));
    setRanks(defaultRanksForProfile(profile));
  }

  function reset() {
    setStep("profile");
    setOrgProfile("fire_career");
    setAdminEmail("");
    setAdminFirstName("");
    setAdminLastName("");
    setCode("");
    setName("");
    setAgencyName("");
    setTeams(defaultTeamsForProfile("fire_career"));
    setRanks(defaultRanksForProfile("fire_career"));
    setCreated(null);
    setAdminInvite(null);
    setError(null);
  }

  function validateAdminInvite(): string | null {
    const email = adminEmail.trim().toLowerCase();
    if (!email) return null;
    if (!email.includes("@")) return "Enter a valid admin email address.";
    return null;
  }

  function adminInvitePayload() {
    const email = adminEmail.trim();
    if (!email) return null;
    return {
      email,
      firstName: adminFirstName,
      lastName: adminLastName,
    };
  }

  function validateStructure(): string | null {
    const rankNames = ranks.map((row) => row.name.trim()).filter(Boolean);
    if (rankNames.length === 0) return "Add at least one rank.";
    if (new Set(rankNames.map((value) => value.toLowerCase())).size !== rankNames.length) {
      return "Rank names must be unique.";
    }
    if (isSar) {
      const teamNames = teams.map((row) => row.name.trim()).filter(Boolean);
      if (teamNames.length === 0) return "Add at least one team.";
      if (new Set(teamNames.map((value) => value.toLowerCase())).size !== teamNames.length) {
        return "Team names must be unique.";
      }
    }
    return null;
  }

  async function onCreate() {
    setError(null);
    const adminError = validateAdminInvite();
    if (adminError) {
      setError(adminError);
      setStep("admins");
      return;
    }
    const structureError = validateStructure();
    if (structureError) {
      setError(structureError);
      setStep("structure");
      return;
    }
    setLoading(true);
    try {
      const result = await createClient({
        code,
        name,
        orgProfile,
        agencyDisplayName: agencyName,
        ranks: ranks.filter((row) => row.name.trim()),
        teams: isSar ? teams.filter((row) => row.name.trim()) : undefined,
        adminInvite: adminInvitePayload(),
      });
      setCreated(result.client);
      setAdminInvite(result.adminInvite);
      setStep("settings");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create client");
    } finally {
      setLoading(false);
    }
  }

  const stepIndex = WIZARD_STEPS.findIndex((row) => row.key === step);
  const namedTeams = teams.filter((row) => row.name.trim());
  const namedRanks = ranks.filter((row) => row.name.trim());

  return (
    <Card>
      <CardHeader>
        <CardTitle>Onboard a client</CardTitle>
        <CardDescription>
          Pick an org profile, invite the first department admin, then set identity and customize
          starter teams and ranks before creating the tenant.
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
                  onClick={() => selectProfile(profile)}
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
            <Button type="button" onClick={() => setStep("admins")}>
              Next
            </Button>
          </div>
        ) : null}

        {step === "admins" ? (
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              const adminError = validateAdminInvite();
              if (adminError) {
                setError(adminError);
                return;
              }
              setError(null);
              setStep("identity");
            }}
          >
            <div className="space-y-1.5 sm:col-span-2">
              <FieldLabel htmlFor="admin-email">Department admin email (optional)</FieldLabel>
              <Input
                id="admin-email"
                type="email"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="chief@example.org"
              />
              <FieldHint>
                Optional. Skip if you are setting the department up yourself. When provided, creates
                an admin account with a temporary password at create time.
              </FieldHint>
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="admin-first-name">First name (optional)</FieldLabel>
              <Input
                id="admin-first-name"
                value={adminFirstName}
                onChange={(e) => setAdminFirstName(e.target.value)}
                disabled={!adminEmail.trim()}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="admin-last-name">Last name (optional)</FieldLabel>
              <Input
                id="admin-last-name"
                value={adminLastName}
                onChange={(e) => setAdminLastName(e.target.value)}
                disabled={!adminEmail.trim()}
              />
            </div>
            {error ? <FieldError className="sm:col-span-2">{error}</FieldError> : null}
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setStep("profile")}>
                Back
              </Button>
              <Button type="submit">{adminEmail.trim() ? "Next" : "Skip for now"}</Button>
              {adminEmail.trim() ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setAdminEmail("");
                    setAdminFirstName("");
                    setAdminLastName("");
                    setError(null);
                    setStep("identity");
                  }}
                >
                  Skip invite
                </Button>
              ) : null}
            </div>
          </form>
        ) : null}

        {step === "identity" ? (
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              setStep("structure");
            }}
          >
            <div className="space-y-1.5">
              <FieldLabel htmlFor="client-code">Client ID code</FieldLabel>
              <Input
                id="client-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder={isSar ? "COUNTYSAR" : "ACMEFD"}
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
                placeholder={isSar ? "County Search & Rescue" : "Acme Fire Department"}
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
              <Button type="button" variant="outline" onClick={() => setStep("admins")}>
                Back
              </Button>
              <Button type="submit">Next</Button>
            </div>
          </form>
        ) : null}

        {step === "structure" ? (
          <div className="space-y-6">
            {isSar ? (
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-medium">Teams</h3>
                  <FieldHint>
                    Rename, add, or remove starter teams. Codes are optional short labels used in
                    filters and boards.
                  </FieldHint>
                </div>
                <ul className="space-y-2">
                  {teams.map((team, index) => (
                    <li key={`team-${index}`} className="grid gap-2 sm:grid-cols-[1fr_8rem_auto]">
                      <Input
                        aria-label={`Team ${index + 1} name`}
                        value={team.name}
                        placeholder="Team name"
                        onChange={(e) =>
                          setTeams((current) =>
                            current.map((row, i) =>
                              i === index ? { ...row, name: e.target.value } : row
                            )
                          )
                        }
                      />
                      <Input
                        aria-label={`Team ${index + 1} code`}
                        value={team.code}
                        placeholder="CODE"
                        className="uppercase tracking-wide"
                        onChange={(e) =>
                          setTeams((current) =>
                            current.map((row, i) =>
                              i === index
                                ? { ...row, code: e.target.value.toUpperCase() }
                                : row
                            )
                          )
                        }
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={teams.length <= 1}
                        onClick={() =>
                          setTeams((current) => current.filter((_, i) => i !== index))
                        }
                      >
                        Remove
                      </Button>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setTeams((current) => [...current, emptyTeam()])}
                  >
                    Add team
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setTeams(defaultTeamsForProfile(orgProfile))}
                  >
                    Reset teams
                  </Button>
                </div>
              </div>
            ) : null}

            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-medium">Ranks / roles</h3>
                <FieldHint>
                  {isSar
                    ? "Edit the starter role catalog. Mark one entry role for new members."
                    : usesShifts
                      ? "Edit the starter catalog. Mark one entry rank and any shift supervisors used for coverage."
                      : "Edit the starter catalog. Mark one entry rank for new members."}
                </FieldHint>
              </div>
              <ul className="space-y-3">
                {ranks.map((rank, index) => (
                  <li key={`rank-${index}`} className="space-y-2 rounded-md border p-3">
                    <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                      <Input
                        aria-label={`Rank ${index + 1} name`}
                        value={rank.name}
                        placeholder="Rank or role name"
                        onChange={(e) =>
                          setRanks((current) =>
                            current.map((row, i) =>
                              i === index ? { ...row, name: e.target.value } : row
                            )
                          )
                        }
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={ranks.length <= 1}
                        onClick={() =>
                          setRanks((current) => current.filter((_, i) => i !== index))
                        }
                      >
                        Remove
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={rank.is_entry_rank}
                          onChange={(e) =>
                            setRanks((current) =>
                              current.map((row, i) => ({
                                ...row,
                                is_entry_rank:
                                  i === index ? e.target.checked : e.target.checked ? false : row.is_entry_rank,
                              }))
                            )
                          }
                        />
                        Entry rank
                      </label>
                      {usesShifts ? (
                        <>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={rank.is_shift_supervisor}
                              onChange={(e) =>
                                setRanks((current) =>
                                  current.map((row, i) =>
                                    i === index
                                      ? { ...row, is_shift_supervisor: e.target.checked }
                                      : row
                                  )
                                )
                              }
                            />
                            Shift supervisor
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={rank.swing_up_eligible}
                              onChange={(e) =>
                                setRanks((current) =>
                                  current.map((row, i) =>
                                    i === index
                                      ? { ...row, swing_up_eligible: e.target.checked }
                                      : row
                                  )
                                )
                              }
                            />
                            Swing-up eligible
                          </label>
                        </>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRanks((current) => [...current, emptyRank(orgProfile)])}
                >
                  Add rank
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setRanks(defaultRanksForProfile(orgProfile))}
                >
                  Reset ranks
                </Button>
              </div>
            </div>

            {error ? <FieldError>{error}</FieldError> : null}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setStep("identity")}>
                Back
              </Button>
              <Button
                type="button"
                onClick={() => {
                  const structureError = validateStructure();
                  if (structureError) {
                    setError(structureError);
                    return;
                  }
                  setError(null);
                  setStep("review");
                }}
              >
                Next
              </Button>
            </div>
          </div>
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
              <dt className="text-muted-foreground">Admin invite</dt>
              <dd>
                {adminEmail.trim()
                  ? `${adminEmail.trim().toLowerCase()}${
                      adminFirstName.trim() || adminLastName.trim()
                        ? ` (${[adminFirstName, adminLastName]
                            .map((v) => v.trim())
                            .filter(Boolean)
                            .join(" ")})`
                        : ""
                    }`
                  : "Skipped — set up yourself"}
              </dd>
              {isSar ? (
                <>
                  <dt className="text-muted-foreground">Teams</dt>
                  <dd>{namedTeams.map((team) => team.name).join(", ") || "—"}</dd>
                </>
              ) : null}
              <dt className="text-muted-foreground">Ranks</dt>
              <dd>{namedRanks.map((rank) => rank.name).join(", ") || "—"}</dd>
            </dl>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {PROFILE_SEED_NOTES[orgProfile].slice(0, 3).map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
            {error ? <FieldError>{error}</FieldError> : null}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={loading}
                onClick={() => setStep("structure")}
              >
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
            {adminInvite ? (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                <p className="font-medium">Department admin temporary password</p>
                <p className="mt-1 text-muted-foreground">
                  Give this to <span className="font-medium text-foreground">{adminInvite.email}</span>.
                  They must change it on first sign-in. It is shown only once.
                </p>
                <p className="mt-2 font-mono text-base tracking-wide">{adminInvite.temporaryPassword}</p>
              </div>
            ) : null}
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
