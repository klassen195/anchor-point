import Link from "next/link";
import { ArrowLeft, GraduationCap, Pencil, Plus } from "lucide-react";
import { requireCapability, getProfileCapabilities } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMissingTrainingLmsTables } from "@/lib/supabase/errors";
import { DatabaseSetup } from "@/components/DatabaseSetup";
import { ProgramCard } from "@/components/ProgramCard";
import { ProgramCategoryGrid } from "@/components/ProgramCategoryGrid";
import { TrainingProgressOverview } from "@/components/TrainingProgressOverview";
import { loadBulkProgramProgress } from "@/lib/program-module-progress";
import {
  listProgramTagDefinitions,
  mapProgramRows,
  PROGRAM_WITH_TAGS_SELECT,
  type ProgramQueryRow,
} from "@/lib/program-tags";
import { findProgramTagDefinition } from "@/lib/program-tag-types";
import { userHasActiveTaskbookForType } from "@/lib/taskbook-programs";
import { countProgramsByTag, loadUserHighlightIds } from "@/lib/user-highlights";
import { Button } from "@/components/ui/Button";

export default async function ProgramsPage({
  searchParams,
}: {
  searchParams: Promise<{ tag?: string; category?: string }>;
}) {
  const profile = await requireCapability("access_programs");
  const caps = await getProfileCapabilities(profile);
  const canAuthor = caps.author_training;
  const limitedCatalog = !caps.browse_program_catalog;
  const params = await searchParams;
  const requestedTag = params.tag ?? params.category;
  const supabase = await createSupabaseServerClient();

  const [{ data: programs, error }, { rows: tagCatalog, error: tagCatalogError }] = await Promise.all([
    supabase
      .from("programs")
      .select(PROGRAM_WITH_TAGS_SELECT)
      .eq("status", "published")
      .order("title"),
    listProgramTagDefinitions(supabase, { activeOnly: true }),
  ]);

  if (isMissingTrainingLmsTables(error)) return <DatabaseSetup />;
  if (error) throw error;
  if (tagCatalogError) throw new Error(tagCatalogError.message);

  const activeTagDef = findProgramTagDefinition(tagCatalog, requestedTag);
  const activeTag = activeTagDef?.slug;
  const programList = mapProgramRows(programs as ProgramQueryRow[]);
  const tagCounts = countProgramsByTag(programList);

  const authorActions = canAuthor ? (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" asChild>
        <Link href="/programs/manage">
          <Pencil className="mr-2 h-4 w-4" />
          Manage
        </Link>
      </Button>
      <Button asChild>
        <Link href="/programs/new">
          <Plus className="mr-2 h-4 w-4" />
          New program
        </Link>
      </Button>
    </div>
  ) : null;

  if (!activeTag) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-3">
              <GraduationCap className="h-8 w-8 text-primary" />
              <h1 className="text-4xl font-bold">{limitedCatalog ? "Assigned training" : "Programs"}</h1>
            </div>
            <p className="text-lg text-muted-foreground">
              {limitedCatalog
                ? "Programs you have been enrolled in by an instructor or admin."
                : "Your training progress and the published program catalog."}
            </p>
          </div>
          {authorActions}
        </div>
        <TrainingProgressOverview supabase={supabase} profileId={profile.id} programs={programList} />
        {programList.length === 0 && limitedCatalog ? (
          <div className="rounded-lg border py-12 text-center">
            <GraduationCap className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
            <p className="text-muted-foreground">No assigned programs yet.</p>
          </div>
        ) : (
          <section>
            <h2 className="mb-6 text-2xl font-bold">Catalog</h2>
            <ProgramCategoryGrid catalog={tagCatalog} programCounts={tagCounts} />
          </section>
        )}
      </div>
    );
  }

  const filteredPrograms = programList.filter((program) =>
    program.tags.some((tag) => tag.slug === activeTag || tag.id === activeTagDef?.id)
  );
  const withProgress = await loadBulkProgramProgress(supabase, profile.id, filteredPrograms);
  const progressByProgramId = new Map(withProgress.map((item) => [item.program.id, item]));
  const { programIds: highlightedProgramIds } = await loadUserHighlightIds(supabase, profile.id);

  const lockedProgramIds = new Set<string>();
  const taskbookTypeIds = [
    ...new Set(
      filteredPrograms
        .map((program) => program.taskbook_type_id)
        .filter((id): id is string => Boolean(id))
    ),
  ];
  if (taskbookTypeIds.length > 0) {
    const unlockChecks = await Promise.all(
      taskbookTypeIds.map(async (typeId) => ({
        typeId,
        unlocked: await userHasActiveTaskbookForType(supabase, profile.id, typeId),
      }))
    );
    const unlockedTypes = new Set(
      unlockChecks.filter((check) => check.unlocked).map((check) => check.typeId)
    );
    for (const program of filteredPrograms) {
      if (program.taskbook_type_id && !unlockedTypes.has(program.taskbook_type_id)) {
        lockedProgramIds.add(program.id);
      }
    }
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <Button variant="ghost" size="sm" className="mb-4 -ml-2" asChild>
          <Link href="/programs">
            <ArrowLeft className="mr-2 h-4 w-4" />
            All divisions
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-3">
              <GraduationCap className="h-8 w-8 text-primary" />
              <h1 className="text-4xl font-bold">{activeTagDef?.name ?? activeTag}</h1>
            </div>
            <p className="text-lg text-muted-foreground">
              {filteredPrograms.length} published program{filteredPrograms.length === 1 ? "" : "s"} in
              this division.
            </p>
          </div>
          {authorActions}
        </div>
      </div>

      {filteredPrograms.length === 0 ? (
        <div className="rounded-lg border py-12 text-center">
          <GraduationCap className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
          <p className="text-muted-foreground">
            {limitedCatalog
              ? "No assigned programs with this tag yet."
              : "No programs with this tag yet."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredPrograms.map((program) => {
            const progress = progressByProgramId.get(program.id);
            return (
              <ProgramCard
                key={program.id}
                program={program}
                progressPercent={progress?.pct ?? undefined}
                enrolledCount={progress?.enrolledCount ?? 0}
                moduleCount={progress?.moduleCount ?? 0}
                highlighted={highlightedProgramIds.has(program.id)}
                showStar
                locked={lockedProgramIds.has(program.id)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
