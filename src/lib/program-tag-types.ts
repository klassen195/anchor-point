export type ProgramTagDefinition = {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  slug: string;
  sort_order: number;
  is_active: boolean;
  notes: string;
};

export const PROGRAM_TAG_DEFINITION_SELECT =
  "id, created_at, updated_at, name, slug, sort_order, is_active, notes";

/** Tag attachment returned with a program row. */
export type ProgramTag = {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
};

/** @deprecated Prefer ProgramTag */
export type ProgramCategory = ProgramTag;

export function findProgramTagDefinition(
  catalog: readonly ProgramTagDefinition[] | null | undefined,
  idOrSlug: string | null | undefined
) {
  if (!idOrSlug || !catalog?.length) return null;
  return (
    catalog.find((row) => row.id === idOrSlug) ??
    catalog.find((row) => row.slug === idOrSlug) ??
    null
  );
}

export function slugifyProgramTagName(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
}
