import type { SupabaseClient } from "@supabase/supabase-js";
import type { Program, ProgramStatus } from "@/lib/training-lms-types";
import {
  PROGRAM_TAG_DEFINITION_SELECT,
  type ProgramTag,
  type ProgramTagDefinition,
} from "@/lib/program-tag-types";
import { isMissingProgramTagDefinitionsTable } from "@/lib/supabase/errors";

export const PROGRAM_WITH_TAGS_SELECT =
  "*, taskbook_type:taskbook_types(id, name), program_tags(tag_id, tag:program_tag_definitions(id, name, slug, sort_order))";

type ProgramTagJoinRow = {
  tag_id?: string;
  tag?: ProgramTag | ProgramTag[] | null;
};

type ProgramTaskbookTypeJoin = {
  id: string;
  name: string;
};

export type ProgramQueryRow = {
  id: string;
  title: string;
  description: string | null;
  status: ProgramStatus;
  taskbook_type_id?: string | null;
  taskbook_type?: ProgramTaskbookTypeJoin | ProgramTaskbookTypeJoin[] | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  program_tags?: ProgramTagJoinRow[] | null;
};

function asSingleTag(value: ProgramTag | ProgramTag[] | null | undefined): ProgramTag | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function sortProgramTags(tags: ProgramTag[]): ProgramTag[] {
  return [...tags].sort((a, b) => {
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return a.name.localeCompare(b.name);
  });
}

function asSingleTaskbookType(
  value: ProgramTaskbookTypeJoin | ProgramTaskbookTypeJoin[] | null | undefined
): ProgramTaskbookTypeJoin | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export function mapProgramRow(row: ProgramQueryRow): Program {
  const tags = sortProgramTags(
    (row.program_tags ?? [])
      .map((entry) => asSingleTag(entry.tag))
      .filter((tag): tag is ProgramTag => Boolean(tag))
  );
  const taskbookType = asSingleTaskbookType(row.taskbook_type);
  const taskbookTypeId = row.taskbook_type_id ?? taskbookType?.id ?? null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    tags,
    status: row.status,
    taskbook_type_id: taskbookTypeId,
    taskbook_type: taskbookType,
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function mapProgramRows(rows: ProgramQueryRow[] | null | undefined): Program[] {
  return (rows ?? []).map(mapProgramRow);
}

export async function listProgramTagDefinitions(
  supabase: SupabaseClient,
  options?: { activeOnly?: boolean }
): Promise<{
  rows: ProgramTagDefinition[];
  error: { code?: string; message: string } | null;
}> {
  let query = supabase
    .from("program_tag_definitions")
    .select(PROGRAM_TAG_DEFINITION_SELECT)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (options?.activeOnly) {
    query = query.eq("is_active", true);
  }

  const { data, error } = await query;
  if (isMissingProgramTagDefinitionsTable(error)) {
    return { rows: [], error: null };
  }
  if (error) return { rows: [], error };
  return { rows: (data ?? []) as ProgramTagDefinition[], error: null };
}
