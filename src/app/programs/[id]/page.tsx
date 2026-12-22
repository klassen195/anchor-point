import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, Lock, Pencil, PlayCircle } from "lucide-react";
import { isAdmin, requireUserProfile } from "@/lib/auth";
import { getProfileCapabilities } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMissingTrainingLmsTables } from "@/lib/supabase/errors";
import { loadExpandedProgramModules } from "@/lib/program-expanded-modules";
import { programModuleHref } from "@/lib/program-module-href";
import { programModulesFromRows } from "@/lib/program-modules";
import { loadProgramModuleProgress } from "@/lib/program-module-progress";
import { loadUserHighlightIds } from "@/lib/user-highlights";
import { DatabaseSetup } from "@/components/DatabaseSetup";
import { ProgramBreadcrumb } from "@/components/ProgramBreadcrumb";
import { ProgramEnrollmentPanel } from "@/components/ProgramEnrollmentPanel";
import { ProgramUnenrollmentPanel } from "@/components/ProgramUnenrollmentPanel";
import { AddProgramModuleForm } from "@/components/AddProgramModuleForm";
import { ProgramModuleList } from "@/components/ProgramModuleList";
import { HighlightStarButton } from "@/components/HighlightStarButton";
import { ProgressBar } from "@/components/ProgressBar";
import { programEnrollmentLabel, programEnrollmentSummary } from "@/lib/program-enrollment-status";
import {
  mapProgramRow,
  PROGRAM_WITH_TAGS_SELECT,
  type ProgramQueryRow,
} from "@/lib/program-tags";
import { userHasActiveTaskbookForType } from "@/lib/taskbook-programs";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export default async function ProgramDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ module?: string }>;
}) {
  const profile = await requireUserProfile();
  const caps = await getProfileCapabilities(profile);
  const { id } = await params;
  const { module: requestedModuleId } = await searchParams;
  const supabase = await createSupabaseServerClient();

  const { data: program, error } = await supabase
    .from("programs")
    .select(PROGRAM_WITH_TAGS_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (isMissingTrainingLmsTables(error)) return <DatabaseSetup />;
  if (error) throw error;
  if (!program) notFound();

  const { data: programModuleRows } = await supabase
    .from("program_modules")
    .select("sort_order, modules(*)")
    .eq("program_id", id)
    .order("sort_order");

  const modules = programModulesFromRows(programModuleRows);
  const typedProgram = mapProgramRow(program as ProgramQueryRow);
  const isAuthorOrAdmin =
    typedProgram.created_by === profile.id || isAdmin(profile);
  const taskbookLocked =
    Boolean(typedProgram.taskbook_type_id) &&
    !isAuthorOrAdmin &&
    !(await userHasActiveTaskbookForType(
      supabase,
      profile.id,
      typedProgram.taskbook_type_id as string
    ));
  const canOpenModules =
    !taskbookLocked &&
    (typedProgram.status === "published" || isAuthorOrAdmin);
  const canEdit =
    isAdmin(profile) ||
    (caps.author_training && typedProgram.created_by === profile.id);
  const showSelfEnroll = canOpenModules && caps.self_enroll && !taskbookLocked;

  const moduleIds = modules.map((m) => m.id);
  const moduleProgress = await loadProgramModuleProgress(supabase, profile.id, moduleIds);
  const { programIds: highlightedProgramIds, moduleIds: highlightedModuleIds } =
    await loadUserHighlightIds(supabase, profile.id);
  const overallProgress = moduleProgress.progressPercent;
  const enrollmentStatus = programEnrollmentLabel(moduleProgress.enrolledCount, modules.length);
  const expandedModules = canOpenModules
    ? await loadExpandedProgramModules(
        supabase,
        profile.id,
        modules,
        moduleProgress.enrolledModuleIds,
        moduleProgress.completedModuleIds
      )
    : modules.map((moduleItem) => ({
        ...moduleItem,
        resources: [],
        linkedResources: [],
        checklists: [],
        completedResourceIds: [],
        enrolled: moduleProgress.enrolledModuleIds.has(moduleItem.id),
        completed:
          moduleProgress.enrolledModuleIds.has(moduleItem.id) &&
          moduleProgress.completedModuleIds.has(moduleItem.id),
      }));
  const defaultOpenModuleId =
    requestedModuleId && modules.some((moduleItem) => moduleItem.id === requestedModuleId)
      ? requestedModuleId
      : null;
  const startModule =
    modules.find(
      (moduleItem) =>
        !moduleProgress.enrolledModuleIds.has(moduleItem.id) ||
        !moduleProgress.completedModuleIds.has(moduleItem.id)
    ) ?? modules[0];

  return (
    <>
      <ProgramBreadcrumb programId={id} programTitle={typedProgram.title} />
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {typedProgram.tags.map((tag) => (
                <Badge key={tag.id} variant="outline">
                  {tag.name}
                </Badge>
              ))}
              {typedProgram.taskbook_type ? (
                <Badge variant="outline">Requires {typedProgram.taskbook_type.name}</Badge>
              ) : null}
              {taskbookLocked ? (
                <Badge variant="secondary" className="gap-1">
                  <Lock className="h-3 w-3" />
                  Locked
                </Badge>
              ) : null}
              <Badge variant="secondary" className="capitalize">
                {typedProgram.status}
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              <HighlightStarButton
                target="program"
                programId={id}
                highlighted={highlightedProgramIds.has(id)}
                label={typedProgram.title}
              />
              {canEdit ? (
                <Button variant="outline" asChild>
                  <Link href={`/programs/${id}/edit`}>
                    <Pencil className="mr-2 h-4 w-4" />
                    Edit program
                  </Link>
                </Button>
              ) : null}
            </div>
          </div>
          <h1 className="mb-4 text-4xl font-bold">{typedProgram.title}</h1>
          {typedProgram.description ? (
            <p className="text-lg text-muted-foreground">{typedProgram.description}</p>
          ) : null}
        </div>

        <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="flex items-center gap-3 rounded-lg border p-4">
            <BookOpen className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-sm text-muted-foreground">Modules</p>
              <p className="font-medium">{modules.length}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-lg border p-4">
            <PlayCircle className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-sm text-muted-foreground">Your progress</p>
              {enrollmentStatus === "not_enrolled" ? (
                <p className="font-medium">{programEnrollmentSummary(0, modules.length)}</p>
              ) : (
                <>
                  <p className="font-medium">{overallProgress}%</p>
                  {enrollmentStatus === "partially_enrolled" ? (
                    <p className="text-xs text-muted-foreground">
                      {programEnrollmentSummary(moduleProgress.enrolledCount, modules.length)}
                    </p>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </div>

        {overallProgress !== null && overallProgress > 0 ? (
          <div className="mb-8">
            <ProgressBar value={overallProgress} showLabel />
          </div>
        ) : null}

        {taskbookLocked ? (
          <div className="mb-8 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-medium">This program is locked</p>
            <p className="mt-1 text-amber-900/80">
              It unlocks when your{" "}
              {typedProgram.taskbook_type?.name ?? "linked"} taskbook is issued. A supervisor or
              admin can issue it from your personnel file; you are enrolled automatically after
              that.
            </p>
          </div>
        ) : showSelfEnroll ? (
          <>
            <ProgramEnrollmentPanel
              programId={id}
              moduleCount={modules.length}
              enrolledCount={moduleProgress.enrolledCount}
            />
            <ProgramUnenrollmentPanel
              programId={id}
              moduleCount={modules.length}
              enrolledCount={moduleProgress.enrolledCount}
            />
          </>
        ) : !caps.self_enroll && moduleProgress.enrolledCount === 0 ? (
          <div className="mb-8 rounded-lg border p-4 text-sm text-muted-foreground">
            Your permission level cannot self-enroll. Contact an instructor or admin if you need to be enrolled.
          </div>
        ) : null}

        {startModule && canOpenModules && overallProgress === 0 ? (
          <div className="mb-8">
            <Button size="lg" asChild>
              <Link href={programModuleHref(id, startModule.id)}>
                <PlayCircle className="mr-2 h-5 w-5" />
                Start module
              </Link>
            </Button>
          </div>
        ) : null}

        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold">Modules</h2>
            {canEdit ? (
              <AddProgramModuleForm programId={id} nextSortOrder={modules.length + 1} />
            ) : null}
          </div>
          <ProgramModuleList
            programId={id}
            modules={expandedModules}
            highlightedModuleIds={[...highlightedModuleIds]}
            defaultOpenModuleId={defaultOpenModuleId}
            canOpen={canOpenModules}
            canEdit={canEdit}
          />
        </section>
      </div>
    </>
  );
}
