import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ClipboardList } from "lucide-react";
import { requireCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMissingTrainingLmsTables } from "@/lib/supabase/errors";
import { loadQuestionBank, loadQuizConfig } from "@/lib/quiz-data";
import { DatabaseSetup } from "@/components/DatabaseSetup";
import { Button } from "@/components/ui/Button";
import { QuizConfigEditor } from "./ui";

export default async function QuizConfigPage({
  params,
  searchParams,
}: {
  params: Promise<{ resourceId: string }>;
  searchParams: Promise<{ programId?: string }>;
}) {
  await requireCapability("manage_quiz_banks");
  const { resourceId } = await params;
  const { programId: requestedProgramId } = await searchParams;
  const supabase = await createSupabaseServerClient();

  const { data: resource, error } = await supabase
    .from("module_resources")
    .select("id, title, resource_type, module_id, modules(id, title)")
    .eq("id", resourceId)
    .maybeSingle();

  if (isMissingTrainingLmsTables(error)) return <DatabaseSetup />;
  if (error) throw error;
  if (!resource || resource.resource_type !== "quiz") notFound();

  const moduleRow = Array.isArray(resource.modules) ? resource.modules[0] : resource.modules;
  const moduleId = resource.module_id as string;
  const moduleTitle = moduleRow?.title ?? "module";

  const { data: programLinks } = await supabase
    .from("program_modules")
    .select("program_id")
    .eq("module_id", moduleId)
    .order("sort_order");

  const linkedProgramIds = (programLinks ?? []).map((row) => row.program_id as string);
  const programId =
    (requestedProgramId && linkedProgramIds.includes(requestedProgramId)
      ? requestedProgramId
      : null) ?? linkedProgramIds[0] ?? null;

  const backHref = programId
    ? `/programs/${programId}/modules/${moduleId}`
    : null;

  const [bankQuestions, quizConfig] = await Promise.all([
    loadQuestionBank(supabase, resourceId),
    loadQuizConfig(supabase, resourceId),
  ]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8">
      <div className="mb-8">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="mb-2 flex items-center gap-3">
              <ClipboardList className="h-8 w-8 text-primary" />
              <h1 className="text-4xl font-bold">Configure quiz</h1>
            </div>
            <p className="text-lg text-muted-foreground">
              Manage this quiz&apos;s question bank and set attempt rules.
            </p>
          </div>
          {backHref ? (
            <Button variant="outline" asChild>
              <Link href={backHref} className="max-w-[16rem] truncate sm:max-w-xs">
                <ArrowLeft className="mr-2 h-4 w-4 shrink-0" />
                Back to {moduleTitle}
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <QuizConfigEditor
        resourceId={resourceId}
        resourceTitle={resource.title}
        questionsPerAttempt={quizConfig.settings?.questions_per_attempt ?? 5}
        passPercent={quizConfig.settings?.pass_percent ?? 80}
        allowReviewAfterGrade={quizConfig.settings?.allow_review_after_grade ?? false}
        bankQuestions={bankQuestions}
      />
    </div>
  );
}
