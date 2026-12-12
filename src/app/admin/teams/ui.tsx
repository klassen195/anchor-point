"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  addTeamMember,
  createTeam,
  deleteTeam,
  removeTeamMember,
  updateTeam,
  updateTeamMemberRole,
} from "@/app/admin/teams/actions";
import {
  TEAM_ROLE_LABELS,
  TEAM_ROLES,
  type Team,
  type TeamMembership,
  type TeamRole,
} from "@/lib/teams-types";
import { groupMembershipsByTeam } from "@/lib/teams";
import { personnelDisplayName } from "@/lib/personnel-types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { FieldError, FieldLabel } from "@/components/ui/Field";
import { Input, Select } from "@/components/ui/Input";

type PersonOption = { id: string; name: string };

function CreateTeamForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-3 rounded-lg border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        startTransition(async () => {
          try {
            await createTeam({ name, code });
            setName("");
            setCode("");
            router.refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to create team");
          }
        });
      }}
    >
      <p className="text-sm font-medium">New team</p>
      <div className="space-y-1.5">
        <FieldLabel htmlFor="new-team-name">Name</FieldLabel>
        <Input
          id="new-team-name"
          required
          value={name}
          disabled={pending}
          placeholder="e.g. Ground"
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <FieldLabel htmlFor="new-team-code">Code (optional)</FieldLabel>
        <Input
          id="new-team-code"
          value={code}
          disabled={pending}
          placeholder="GROUND"
          className="uppercase"
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
      <Button type="submit" size="sm" disabled={pending || !name.trim()}>
        {pending ? "Adding…" : "Add team"}
      </Button>
    </form>
  );
}

function TeamCard({
  team,
  members,
  personnel,
}: {
  team: Team;
  members: TeamMembership[];
  personnel: PersonOption[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(team.name);
  const [code, setCode] = useState(team.code ?? "");
  const [description, setDescription] = useState(team.description);
  const [isActive, setIsActive] = useState(team.is_active);
  const [addProfileId, setAddProfileId] = useState("");
  const [addRole, setAddRole] = useState<TeamRole>("member");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const memberIds = useMemo(() => new Set(members.map((row) => row.profile_id)), [members]);
  const available = personnel.filter((person) => !memberIds.has(person.id));
  const sortedMembers = [...members].sort((a, b) =>
    personnelDisplayName({
      display_name: a.profile?.display_name ?? null,
      first_name: a.profile?.first_name,
      last_name: a.profile?.last_name,
      email: a.profile?.email ?? null,
    }).localeCompare(
      personnelDisplayName({
        display_name: b.profile?.display_name ?? null,
        first_name: b.profile?.first_name,
        last_name: b.profile?.last_name,
        email: b.profile?.email ?? null,
      })
    )
  );

  function run(action: () => Promise<void>, fallback: string) {
    setError(null);
    startTransition(async () => {
      try {
        await action();
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : fallback);
      }
    });
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        {editing ? (
          <form
            className="grid gap-2 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await updateTeam(team.id, { name, code, description, isActive });
                setEditing(false);
              }, "Failed to update team");
            }}
          >
            <Input value={name} required disabled={pending} onChange={(e) => setName(e.target.value)} />
            <Input
              value={code}
              placeholder="Code"
              className="uppercase"
              disabled={pending}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
            <Input
              value={description}
              placeholder="Description"
              className="sm:col-span-2"
              disabled={pending}
              onChange={(e) => setDescription(e.target.value)}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isActive}
                disabled={pending}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              Active
            </label>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" size="sm" disabled={pending}>
                Save
              </Button>
              <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={pending}
                onClick={() => {
                  if (!window.confirm(`Delete team "${team.name}" and its memberships?`)) return;
                  run(() => deleteTeam(team.id), "Failed to delete team");
                }}
              >
                Delete
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-lg">{team.name}</CardTitle>
              {team.code ? <Badge variant="outline">{team.code}</Badge> : null}
              {!team.is_active ? <Badge variant="secondary">Inactive</Badge> : null}
              <span className="text-xs text-muted-foreground">
                {members.length} member{members.length === 1 ? "" : "s"}
              </span>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
              Edit
            </Button>
          </div>
        )}
        {!editing && team.description ? (
          <p className="text-sm text-muted-foreground">{team.description}</p>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3">
        {sortedMembers.length > 0 ? (
          <ul className="divide-y rounded-md border">
            {sortedMembers.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-2 px-3 py-1.5 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {personnelDisplayName({
                    display_name: row.profile?.display_name ?? null,
                    first_name: row.profile?.first_name,
                    last_name: row.profile?.last_name,
                    email: row.profile?.email ?? null,
                  })}
                </span>
                <Select
                  className="h-8 w-auto py-1 text-xs"
                  value={row.role}
                  disabled={pending}
                  onChange={(e) =>
                    run(
                      () => updateTeamMemberRole(row.id, e.target.value as TeamRole),
                      "Failed to update role"
                    )
                  }
                >
                  {TEAM_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {TEAM_ROLE_LABELS[role]}
                    </option>
                  ))}
                </Select>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2"
                  disabled={pending}
                  onClick={() => run(() => removeTeamMember(row.id), "Failed to remove member")}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No members yet.</p>
        )}
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!addProfileId) return;
            run(async () => {
              await addTeamMember({ teamId: team.id, profileId: addProfileId, role: addRole });
              setAddProfileId("");
            }, "Failed to add member");
          }}
        >
          <Select
            className="min-w-0 flex-1"
            value={addProfileId}
            disabled={pending}
            onChange={(e) => setAddProfileId(e.target.value)}
          >
            <option value="">Add member…</option>
            {available.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </Select>
          <Select
            className="w-auto"
            value={addRole}
            disabled={pending}
            onChange={(e) => setAddRole(e.target.value as TeamRole)}
          >
            {TEAM_ROLES.map((role) => (
              <option key={role} value={role}>
                {TEAM_ROLE_LABELS[role]}
              </option>
            ))}
          </Select>
          <Button type="submit" size="sm" disabled={pending || !addProfileId}>
            Add
          </Button>
        </form>
        {error ? <FieldError>{error}</FieldError> : null}
      </CardContent>
    </Card>
  );
}

export function TeamsAdmin({
  teams,
  memberships,
  personnel,
}: {
  teams: Team[];
  memberships: TeamMembership[];
  personnel: PersonOption[];
}) {
  const byTeam = useMemo(() => groupMembershipsByTeam(memberships), [memberships]);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-4">
        {teams.length === 0 ? (
          <p className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            No teams yet. Add one on the right.
          </p>
        ) : (
          teams.map((team) => (
            <TeamCard
              key={team.id}
              team={team}
              members={byTeam.get(team.id) ?? []}
              personnel={personnel}
            />
          ))
        )}
      </div>
      <CreateTeamForm />
    </div>
  );
}
