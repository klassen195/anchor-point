import type { SupabaseClient } from "@supabase/supabase-js";
import {
  INCIDENT_TYPE_LABELS,
  INCIDENT_TYPES,
  INCIDENT_UNIT_KIND_LABELS,
  INCIDENT_UNIT_KIND_MARKER_COLORS,
  INCIDENT_UNIT_KINDS,
} from "@/lib/incident-types";

export type IncidentTypeCatalogRow = {
  id: string;
  key: string;
  label: string;
  sort_order: number;
  is_active: boolean;
};

export type IncidentUnitKindCatalogRow = IncidentTypeCatalogRow & {
  marker_bg: string;
  marker_border: string;
};

export const INCIDENT_TYPE_CATALOG_SELECT = "id, key, label, sort_order, is_active";
export const INCIDENT_UNIT_KIND_CATALOG_SELECT =
  "id, key, label, sort_order, is_active, marker_bg, marker_border";

/** Values allowed by `incidents.mission_kind` (SAR missions). */
export const MISSION_KINDS = [
  "missing_person",
  "overdue_hiker",
  "evidence_search",
  "recovery",
  "welfare_check",
  "training",
  "other",
] as const;

export type MissionKind = (typeof MISSION_KINDS)[number];

export const MISSION_KIND_LABELS: Record<MissionKind, string> = {
  missing_person: "Missing person",
  overdue_hiker: "Overdue hiker",
  evidence_search: "Evidence search",
  recovery: "Recovery",
  welfare_check: "Welfare check",
  training: "Training",
  other: "Other",
};

export function isMissionKind(value: string | null | undefined): value is MissionKind {
  return Boolean(value && (MISSION_KINDS as readonly string[]).includes(value));
}

function fallbackIncidentTypes(): IncidentTypeCatalogRow[] {
  return INCIDENT_TYPES.map((key, index) => ({
    id: key,
    key,
    label: INCIDENT_TYPE_LABELS[key],
    sort_order: index + 1,
    is_active: true,
  }));
}

function fallbackUnitKinds(): IncidentUnitKindCatalogRow[] {
  return INCIDENT_UNIT_KINDS.map((key, index) => ({
    id: key,
    key,
    label: INCIDENT_UNIT_KIND_LABELS[key],
    sort_order: index + 1,
    is_active: true,
    marker_bg: INCIDENT_UNIT_KIND_MARKER_COLORS[key].bg,
    marker_border: INCIDENT_UNIT_KIND_MARKER_COLORS[key].border,
  }));
}

/** Tenant incident types; hardcoded fire types when the catalog is empty or missing. */
export async function listIncidentTypeCatalog(
  supabase: SupabaseClient,
  options?: { activeOnly?: boolean }
): Promise<IncidentTypeCatalogRow[]> {
  let query = supabase
    .from("incident_type_catalog")
    .select(INCIDENT_TYPE_CATALOG_SELECT)
    .order("sort_order", { ascending: true })
    .order("label", { ascending: true });
  if (options?.activeOnly !== false) query = query.eq("is_active", true);
  const { data, error } = await query;
  if (error || !data?.length) return fallbackIncidentTypes();
  return data as IncidentTypeCatalogRow[];
}

/** Tenant unit kinds; hardcoded fire kinds when the catalog is empty or missing. */
export async function listIncidentUnitKindCatalog(
  supabase: SupabaseClient,
  options?: { activeOnly?: boolean }
): Promise<IncidentUnitKindCatalogRow[]> {
  let query = supabase
    .from("incident_unit_kind_catalog")
    .select(INCIDENT_UNIT_KIND_CATALOG_SELECT)
    .order("sort_order", { ascending: true })
    .order("label", { ascending: true });
  if (options?.activeOnly !== false) query = query.eq("is_active", true);
  const { data, error } = await query;
  if (error || !data?.length) return fallbackUnitKinds();
  return data as IncidentUnitKindCatalogRow[];
}
