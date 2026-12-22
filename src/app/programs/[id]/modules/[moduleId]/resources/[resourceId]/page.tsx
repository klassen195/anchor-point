import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Pencil } from "lucide-react";
import { requireUserProfile } from "@/lib/auth";
import { getProfileCapabilities } from "@/lib/capability-access";
import { getModulePageContext } from "@/lib/module-page-data";
import { programModuleHref } from "@/lib/program-module-href";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  loadActiveQuizAttempt,
  loadLatestQuizAttempt,
  loadQuizAttemptQuestions,
  loadQuizAttemptReview,
  loadQuizSettingsSummary,
} from "@/lib/quiz-data";
import { ModulePageNav } from "@/components/ModulePageNav";
import { ModuleResourceDisplay } from "@/components/ModuleResourceDisplay";
import { MarkResourceCompleteButton } from "@/components/MarkResourceCompleteButton";
import { QuizTaker } from "@/components/QuizTaker";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";

export default async function ModuleResourcePage({
  params,
}: {
  params: Promise<{ id: string; moduleId: string; resourceId: string }>;
}) {
  const profile = await requireUserProfile();
  const caps = await getProfileCapabilities(profile);
  const { id, moduleId, resourceId } = await params;
  const ctx = await getModulePageContext(id, moduleId, profile);

  const resource = ctx.resourcesWithUrls.find((item) => item.id === resourceId);
  if (!resource) notFound();
  if (resource.resource_type === "checklist") {
    redirect(programModuleHref(id, moduleId));
  }

  const isQuiz = resource.resource_type === "quiz";
  const supabase = await createSupabaseServerClient();

  const [settings, activeAttempt, latestAttempt] = isQuiz
    ? await Promise.all([
        loadQuizSettingsSummary(supabase, resourceId),
        loadActiveQuizAttempt(supabase, resourceId, profile.id),
        loadLatestQuizAttempt(supabase, resourceId, profile.id),
      ])
    : [null, null, null];

  const quizQuestions =
    isQuiz && activeAttempt
      ? await loadQuizAttemptQuestions(supabase, activeAttempt.id)
      : [];

  const latestReview =
    isQuiz && settings?.allowReviewAfterGrade && latestAttempt
      ? await loadQuizAttemptReview(supabase, latestAttempt.id)
      : null;

  return (
    <>
      <ModulePageNav
        programId={id}
        programTitle={ctx.program.title}
        moduleId={moduleId}
        prevModuleId={ctx.prevModuleId}
        nextModuleId={ctx.nextModuleId}
        className="mb-6"
      />

      <Card>
        <CardContent className="space-y-6 pt-6">
          {ctx.canEdit ? (
            <div className="flex justify-end gap-2">
              {isQuiz && caps.manage_quiz_banks ? (
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/admin/quizzes/${resourceId}/edit?programId=${id}`}>
                    Configure quiz
                  </Link>
                </Button>
              ) : null}
              <Button variant="outline" size="sm" asChild>
                <Link href={`/programs/${id}/edit/modules/${moduleId}`}>
                  <Pencil className="mr-2 h-4 w-4" />
                  Edit module
                </Link>
              </Button>
            </div>
          ) : null}

          {isQuiz && settings ? (
            <QuizTaker
              programId={id}
              moduleId={moduleId}
              resourceId={resourceId}
              resourceTitle={resource.title}
              enrolled={ctx.enrolled}
              settings={settings}
              activeAttempt={activeAttempt}
              latestAttempt={latestAttempt}
              questions={quizQuestions}
              latestReview={latestReview}
            />
          ) : (
            <>
              <ModuleResourceDisplay resource={resource} />
              <MarkResourceCompleteButton
                programId={id}
                moduleId={moduleId}
                resourceId={resourceId}
                enrolled={ctx.enrolled}
                completed={ctx.completedResourceIds.includes(resourceId)}
              />
            </>
          )}
        </CardContent>
      </Card>

      <ModulePageNav
        programId={id}
        programTitle={ctx.program.title}
        moduleId={moduleId}
        prevModuleId={ctx.prevModuleId}
        nextModuleId={ctx.nextModuleId}
        className="mt-6"
      />
    </>
  );
}
