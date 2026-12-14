import type { Program } from "@/lib/training-lms-types";
import type { ProgramTagDefinition } from "@/lib/program-tag-types";

export function groupProgramsByTag(
  programs: Program[],
  catalog: readonly ProgramTagDefinition[]
) {
  const grouped = new Map<string, Program[]>();

  for (const tag of catalog) {
    grouped.set(tag.id, []);
  }

  for (const program of programs) {
    for (const tag of program.tags) {
      grouped.get(tag.id)?.push(program);
    }
  }

  return catalog
    .map((tag) => ({
      tag,
      programs: grouped.get(tag.id) ?? [],
    }))
    .filter((section) => section.programs.length > 0);
}

/** @deprecated Prefer groupProgramsByTag */
export function groupProgramsByCategory(
  programs: Program[],
  catalog: readonly ProgramTagDefinition[]
) {
  return groupProgramsByTag(programs, catalog).map((section) => ({
    category: section.tag,
    programs: section.programs,
  }));
}
