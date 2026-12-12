export type PersonnelRank = {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  notes: string;
  has_title: boolean;
  title_only: boolean;
  no_probation: boolean;
  swing_up_eligible: boolean;
  is_shift_supervisor: boolean;
  is_entry_rank: boolean;
};

export const PERSONNEL_RANK_SELECT =
  "id, created_at, updated_at, name, sort_order, is_active, notes, has_title, title_only, no_probation, swing_up_eligible, is_shift_supervisor, is_entry_rank";

/** Fallback flags when the catalog row is missing (legacy / renamed ranks). */
export type RankBehavior = {
  has_title: boolean;
  title_only: boolean;
  no_probation: boolean;
  swing_up_eligible: boolean;
  is_shift_supervisor: boolean;
  is_entry_rank: boolean;
};

const DEFAULT_RANK_BEHAVIOR: RankBehavior = {
  has_title: false,
  title_only: false,
  no_probation: false,
  swing_up_eligible: false,
  is_shift_supervisor: false,
  is_entry_rank: false,
};

const FALLBACK_RANK_BEHAVIOR: Record<string, RankBehavior> = {
  Firefighter: { ...DEFAULT_RANK_BEHAVIOR, is_entry_rank: true },
  Engineer: { ...DEFAULT_RANK_BEHAVIOR, swing_up_eligible: true },
  Captain: { ...DEFAULT_RANK_BEHAVIOR, swing_up_eligible: true },
  "Battalion Chief": {
    ...DEFAULT_RANK_BEHAVIOR,
    swing_up_eligible: true,
    is_shift_supervisor: true,
  },
  "Assistant Chief": { ...DEFAULT_RANK_BEHAVIOR, has_title: true, no_probation: true },
  "Division Chief": { ...DEFAULT_RANK_BEHAVIOR, has_title: true, no_probation: true },
  "Fire Chief": { ...DEFAULT_RANK_BEHAVIOR, no_probation: true },
  Administration: {
    ...DEFAULT_RANK_BEHAVIOR,
    has_title: true,
    title_only: true,
    no_probation: true,
  },
};

export function findPersonnelRank(
  catalog: readonly PersonnelRank[] | null | undefined,
  name: string | null | undefined
) {
  if (!name || !catalog?.length) return null;
  return catalog.find((row) => row.name === name) ?? null;
}

export function rankBehavior(
  name: string | null | undefined,
  catalog?: readonly PersonnelRank[] | null
): RankBehavior {
  const fromCatalog = findPersonnelRank(catalog, name);
  if (fromCatalog) {
    return {
      has_title: fromCatalog.has_title,
      title_only: fromCatalog.title_only,
      no_probation: fromCatalog.no_probation,
      swing_up_eligible: fromCatalog.swing_up_eligible,
      is_shift_supervisor: Boolean(fromCatalog.is_shift_supervisor),
      is_entry_rank: Boolean(fromCatalog.is_entry_rank),
    };
  }
  if (name && FALLBACK_RANK_BEHAVIOR[name]) {
    return FALLBACK_RANK_BEHAVIOR[name];
  }
  return DEFAULT_RANK_BEHAVIOR;
}

export function swingUpRanksFromCatalog(catalog: readonly PersonnelRank[]) {
  return catalog
    .filter((row) => row.is_active && row.swing_up_eligible)
    .map((row) => row.name);
}

export function activeRankNames(catalog: readonly PersonnelRank[]) {
  return catalog.filter((row) => row.is_active).map((row) => row.name);
}

export function shiftSupervisorRankNames(catalog: readonly PersonnelRank[]) {
  return catalog
    .filter((row) => row.is_active && row.is_shift_supervisor)
    .map((row) => row.name);
}
