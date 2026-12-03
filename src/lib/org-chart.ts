import {
  comparePersonnelByName,
  formatPersonnelRankDisplay,
  isBattalionChiefRank,
  personnelDisplayName,
  personnelShiftLabel,
  type PersonnelProfile,
  type PersonnelShift,
} from "@/lib/personnel-types";

export type OrgChartEdgeKind = "supervisor" | "battalion_chief";

export type OrgChartPersonNode = {
  id: string;
  name: string;
  rankLabel: string;
  shiftLabel: string;
  stationLabel: string;
  isBattalionChief: boolean;
};

export type OrgChartEdge = {
  id: string;
  parentId: string;
  childId: string;
  kind: OrgChartEdgeKind;
};

export type OrgChartGraph = {
  nodes: OrgChartPersonNode[];
  edges: OrgChartEdge[];
};

function isActiveProfile(person: PersonnelProfile) {
  return person.is_active !== false;
}

/** True if following supervisor_id from `fromId` eventually reaches `targetId`. */
function supervisorChainReaches(
  fromId: string,
  targetId: string,
  byId: Map<string, PersonnelProfile>
) {
  const visited = new Set<string>();
  let current: string | null = fromId;
  while (current) {
    if (current === targetId) return true;
    if (visited.has(current)) return true; // existing cycle upstream — treat as reach
    visited.add(current);
    const row = byId.get(current);
    if (!row?.supervisor_id || !byId.has(row.supervisor_id)) return false;
    current = row.supervisor_id;
  }
  return false;
}

function resolveParent(
  person: PersonnelProfile,
  byId: Map<string, PersonnelProfile>,
  bcByShift: Map<PersonnelShift, PersonnelProfile>
): { parentId: string; kind: OrgChartEdgeKind } | null {
  const supervisorId = person.supervisor_id;
  if (
    supervisorId &&
    supervisorId !== person.id &&
    byId.has(supervisorId) &&
    !supervisorChainReaches(supervisorId, person.id, byId)
  ) {
    return { parentId: supervisorId, kind: "supervisor" };
  }

  if (person.shift) {
    const bc = bcByShift.get(person.shift);
    if (bc && bc.id !== person.id) {
      return { parentId: bc.id, kind: "battalion_chief" };
    }
  }

  return null;
}

export function buildOrgChartGraph(rows: PersonnelProfile[]): OrgChartGraph {
  const active = rows.filter(isActiveProfile);
  const byId = new Map(active.map((person) => [person.id, person]));

  const bcByShift = new Map<PersonnelShift, PersonnelProfile>();
  for (const person of active) {
    if (!isBattalionChiefRank(person.rank) || !person.shift) continue;
    const existing = bcByShift.get(person.shift);
    if (!existing || comparePersonnelByName(person, existing) < 0) {
      bcByShift.set(person.shift, person);
    }
  }

  const nodes: OrgChartPersonNode[] = active
    .slice()
    .sort(comparePersonnelByName)
    .map((person) => ({
      id: person.id,
      name: personnelDisplayName(person),
      rankLabel: formatPersonnelRankDisplay(person.rank, person.job_title),
      shiftLabel: personnelShiftLabel(person.shift),
      stationLabel: person.primary_location?.name?.trim() || "—",
      isBattalionChief: isBattalionChiefRank(person.rank),
    }));

  const edges: OrgChartEdge[] = [];
  for (const person of active) {
    const parent = resolveParent(person, byId, bcByShift);
    if (!parent) continue;
    edges.push({
      id: `${parent.parentId}->${person.id}:${parent.kind}`,
      parentId: parent.parentId,
      childId: person.id,
      kind: parent.kind,
    });
  }

  return { nodes, edges };
}
