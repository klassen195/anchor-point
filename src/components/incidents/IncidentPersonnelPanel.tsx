"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  addIncidentPersonnel,
  checkInIncidentPersonnel,
  checkOutIncidentPersonnel,
  removeIncidentPersonnel,
  updateIncidentPersonnel,
} from "@/app/incidents/[id]/personnel/actions";
import {
  INCIDENT_PERSONNEL_ROLE_LABELS,
  INCIDENT_PERSONNEL_ROLES,
  INCIDENT_PERSONNEL_STATUS_LABELS,
  INCIDENT_PERSONNEL_STATUSES,
  type IncidentPersonnel,
  type IncidentPersonnelRole,
  type IncidentPersonnelStatus,
} from "@/lib/incident-types";
import { personnelDisplayName } from "@/lib/personnel-types";
import { formatDateTime } from "@/lib/dates";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/Field";
import { Input, Select } from "@/components/ui/Input";

type Option = { id: string; name: string };

function rosterName(row: IncidentPersonnel) {
  return personnelDisplayName({
    display_name: row.profile?.display_name ?? null,
    first_name: row.profile?.first_name,
    last_name: row.profile?.last_name,
    email: row.profile?.email ?? null,
  });
}

function RosterRow({
  incidentId,
  row,
  teams,
  pending,
  run,
}: {
  incidentId: string;
  row: IncidentPersonnel;
  teams: Option[];
  pending: boolean;
  run: (action: () => Promise<void>) => void;
}) {
  const [hours, setHours] = useState(row.hours?.toString() ?? "");
  const [mileage, setMileage] = useState(row.mileage?.toString() ?? "");
  const [notes, setNotes] = useState(row.notes);
  const dirty =
    hours !== (row.hours?.toString() ?? "") ||
    mileage !== (row.mileage?.toString() ?? "") ||
    notes !== row.notes;
  const onScene = row.status === "on_scene";

  return (
    <tr className="border-b align-top last:border-0">
      <td className="px-2 py-2">
        <p className="font-medium">{rosterName(row)}</p>
        {row.eta_minutes != null && row.status === "en_route" ? (
          <p className="text-xs text-muted-foreground">ETA {row.eta_minutes} min</p>
        ) : null}
      </td>
      <td className="px-2 py-2">
        <Select
          className="h-8 py-1 text-xs"
          value={row.team_id ?? ""}
          disabled={pending}
          onChange={(e) =>
            run(() => updateIncidentPersonnel({ incidentId, id: row.id, teamId: e.target.value || null }))
          }
        >
          <option value="">—</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </Select>
      </td>
      <td className="px-2 py-2">
        <Select
          className="h-8 py-1 text-xs"
          value={row.role}
          disabled={pending}
          onChange={(e) =>
            run(() =>
              updateIncidentPersonnel({
                incidentId,
                id: row.id,
                role: e.target.value as IncidentPersonnelRole,
              })
            )
          }
        >
          {INCIDENT_PERSONNEL_ROLES.map((role) => (
            <option key={role} value={role}>
              {INCIDENT_PERSONNEL_ROLE_LABELS[role]}
            </option>
          ))}
        </Select>
      </td>
      <td className="px-2 py-2">
        <Select
          className="h-8 py-1 text-xs"
          value={row.status}
          disabled={pending}
          onChange={(e) =>
            run(() =>
              updateIncidentPersonnel({
                incidentId,
                id: row.id,
                status: e.target.value as IncidentPersonnelStatus,
              })
            )
          }
        >
          {INCIDENT_PERSONNEL_STATUSES.map((status) => (
            <option key={status} value={status}>
              {INCIDENT_PERSONNEL_STATUS_LABELS[status]}
            </option>
          ))}
        </Select>
      </td>
      <td className="whitespace-nowrap px-2 py-2 text-xs text-muted-foreground">
        <p>In: {formatDateTime(row.checked_in_at)}</p>
        <p>Out: {formatDateTime(row.checked_out_at)}</p>
      </td>
      <td className="px-2 py-2">
        <Input
          className="h-8 w-20 py-1 text-xs"
          type="number"
          step="0.25"
          min={0}
          value={hours}
          disabled={pending}
          onChange={(e) => setHours(e.target.value)}
        />
      </td>
      <td className="px-2 py-2">
        <Input
          className="h-8 w-20 py-1 text-xs"
          type="number"
          step="0.1"
          min={0}
          value={mileage}
          disabled={pending}
          onChange={(e) => setMileage(e.target.value)}
        />
      </td>
      <td className="px-2 py-2">
        <Input
          className="h-8 min-w-[8rem] py-1 text-xs"
          value={notes}
          disabled={pending}
          onChange={(e) => setNotes(e.target.value)}
        />
      </td>
      <td className="px-2 py-2">
        <div className="flex flex-wrap gap-1">
          {dirty ? (
            <Button
              size="sm"
              className="h-8 px-2"
              disabled={pending}
              onClick={() =>
                run(() => updateIncidentPersonnel({ incidentId, id: row.id, hours, mileage, notes }))
              }
            >
              Save
            </Button>
          ) : null}
          {onScene ? (
            <Button
              size="sm"
              variant="outline"
              className="h-8 px-2"
              disabled={pending}
              onClick={() => run(() => checkOutIncidentPersonnel(incidentId, row.id))}
            >
              Check out
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="h-8 px-2"
              disabled={pending}
              onClick={() => run(() => checkInIncidentPersonnel(incidentId, row.id))}
            >
              Check in
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="h-8 px-2"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(`Remove ${rosterName(row)} from this roster?`)) return;
              run(() => removeIncidentPersonnel(incidentId, row.id));
            }}
          >
            Remove
          </Button>
        </div>
      </td>
    </tr>
  );
}

export function IncidentPersonnelPanel({
  incidentId,
  roster,
  personnel,
  teams,
}: {
  incidentId: string;
  roster: IncidentPersonnel[];
  personnel: Option[];
  teams: Option[];
}) {
  const router = useRouter();
  const [addProfileId, setAddProfileId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const onRoster = useMemo(() => new Set(roster.map((row) => row.profile_id)), [roster]);
  const available = personnel.filter((person) => !onRoster.has(person.id));
  const sorted = useMemo(
    () => [...roster].sort((a, b) => rosterName(a).localeCompare(rosterName(b))),
    [roster]
  );
  const totals = useMemo(
    () => ({
      onScene: roster.filter((row) => row.status === "on_scene").length,
      enRoute: roster.filter((row) => row.status === "en_route").length,
      hours: roster.reduce((sum, row) => sum + (Number(row.hours) || 0), 0),
      mileage: roster.reduce((sum, row) => sum + (Number(row.mileage) || 0), 0),
    }),
    [roster]
  );

  function run(action: () => Promise<void>) {
    setError(null);
    startTransition(async () => {
      try {
        await action();
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Update failed");
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-sm">
        <Badge>{totals.onScene} on scene</Badge>
        <Badge variant="outline">{totals.enRoute} en route</Badge>
        <Badge variant="secondary">{roster.length} on roster</Badge>
        <Badge variant="secondary">{totals.hours.toFixed(2)} h</Badge>
        <Badge variant="secondary">{totals.mileage.toFixed(1)} mi</Badge>
      </div>

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!addProfileId) return;
          run(async () => {
            await addIncidentPersonnel({ incidentId, profileId: addProfileId });
            setAddProfileId("");
          });
        }}
      >
        <Select
          className="min-w-0 max-w-sm flex-1"
          value={addProfileId}
          disabled={pending}
          onChange={(e) => setAddProfileId(e.target.value)}
        >
          <option value="">Add member to roster…</option>
          {available.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </Select>
        <Button type="submit" size="sm" disabled={pending || !addProfileId}>
          Add
        </Button>
      </form>

      {error ? <FieldError>{error}</FieldError> : null}

      {sorted.length === 0 ? (
        <p className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          No one on the roster yet. Add members above or promote responders from a callout.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-2 py-2">Member</th>
                <th className="px-2 py-2">Team</th>
                <th className="px-2 py-2">Role</th>
                <th className="px-2 py-2">Status</th>
                <th className="px-2 py-2">Times</th>
                <th className="px-2 py-2">Hours</th>
                <th className="px-2 py-2">Miles</th>
                <th className="px-2 py-2">Notes</th>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {sorted.map((row) => (
                <RosterRow
                  key={`${row.id}:${row.hours ?? ""}:${row.mileage ?? ""}:${row.notes}`}
                  incidentId={incidentId}
                  row={row}
                  teams={teams}
                  pending={pending}
                  run={run}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
