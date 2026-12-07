"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startQuizAttempt, submitQuizAttempt } from "@/app/actions";
import type { QuizAttempt, QuizQuestionForAttempt, QuizReviewItem } from "@/lib/training-lms-types";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";

function QuizReviewList({ items }: { items: QuizReviewItem[] }) {
  return (
    <div className="space-y-4">
      <h2 className="text-base font-semibold">Answer review</h2>
      {items.map((question, index) => (
        <Card key={question.id}>
          <CardHeader>
            <CardTitle className="text-base font-medium">
              {index + 1}. {question.prompt}{" "}
              <span className={question.is_correct ? "text-green-600" : "text-destructive"}>
                ({question.is_correct ? "Correct" : "Incorrect"})
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {question.options.map((option) => {
              const selected = option.id === question.selected_option_id;
              const highlight = option.is_correct
                ? "border-green-600/50 bg-green-500/10"
                : selected
                  ? "border-destructive/50 bg-destructive/10"
                  : "";
              return (
                <div
                  key={option.id}
                  className={`rounded-md border p-3 text-sm ${highlight}`}
                >
                  <span>{option.option_text}</span>
                  {option.is_correct ? (
                    <span className="ml-2 text-xs font-medium text-green-700 dark:text-green-400">
                      Correct answer
                    </span>
                  ) : null}
                  {selected && !option.is_correct ? (
                    <span className="ml-2 text-xs font-medium text-destructive">Your answer</span>
                  ) : null}
                  {selected && option.is_correct ? (
                    <span className="ml-2 text-xs font-medium text-green-700 dark:text-green-400">
                      Your answer
                    </span>
                  ) : null}
                </div>
              );
            })}
            {question.explanation ? (
              <p className="text-sm text-muted-foreground">{question.explanation}</p>
            ) : null}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function QuizTaker({
  programId,
  moduleId,
  resourceId,
  resourceTitle,
  enrolled,
  settings,
  activeAttempt,
  latestAttempt,
  questions,
  latestReview,
}: {
  programId: string;
  moduleId: string;
  resourceId: string;
  resourceTitle: string;
  enrolled: boolean;
  settings: {
    questionsPerAttempt: number;
    passPercent: number;
    allowReviewAfterGrade: boolean;
    poolSize: number;
  };
  activeAttempt: QuizAttempt | null;
  latestAttempt: QuizAttempt | null;
  questions: QuizQuestionForAttempt[];
  latestReview: QuizReviewItem[] | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [showLatestReview, setShowLatestReview] = useState(false);
  const [result, setResult] = useState<{
    scorePercent: number;
    passed: boolean;
    correctCount: number;
    total: number;
    review: QuizReviewItem[] | null;
  } | null>(null);

  const attemptId = activeAttempt?.id ?? null;
  const inProgress = Boolean(attemptId && questions.length > 0 && !result);
  const reviewItems = result?.review ?? (showLatestReview ? latestReview : null);

  function selectAnswer(questionId: string, optionId: string) {
    setAnswers((current) => ({ ...current, [questionId]: optionId }));
  }

  if (!enrolled) {
    return <p className="text-sm text-muted-foreground">Enroll in this module to take the quiz.</p>;
  }

  if (settings.poolSize === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        This quiz has not been configured yet. An admin needs to add questions to the pool.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{resourceTitle}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {settings.questionsPerAttempt} random question(s) per attempt · {settings.passPercent}% required to
          pass
          {settings.allowReviewAfterGrade ? " · Review available after grading" : ""}
        </p>
      </div>

      {latestAttempt && !inProgress && !result ? (
        <Card>
          <CardContent className="space-y-3 pt-6">
            <p className="text-sm">
              Last attempt: <strong>{latestAttempt.score_percent}%</strong>{" "}
              {latestAttempt.passed ? (
                <span className="text-green-500">Passed</span>
              ) : (
                <span className="text-muted-foreground">Not passed</span>
              )}
            </p>
            {settings.allowReviewAfterGrade && latestReview && latestReview.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowLatestReview((current) => !current)}
              >
                {showLatestReview ? "Hide review" : "Review answers"}
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {result ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{result.passed ? "Quiz passed" : "Quiz not passed"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-2xl font-bold">{result.scorePercent}%</p>
            <p className="text-sm text-muted-foreground">
              {result.correctCount} of {result.total} correct
            </p>
            {result.passed ? (
              <p className="text-sm text-green-500">This resource has been marked complete.</p>
            ) : (
              <Button
                disabled={pending}
                onClick={() => {
                  setResult(null);
                  setAnswers({});
                  setShowLatestReview(false);
                  startTransition(async () => {
                    setError(null);
                    try {
                      await startQuizAttempt({ programId, moduleId, resourceId });
                      router.refresh();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Failed to start quiz");
                    }
                  });
                }}
              >
                Try again
              </Button>
            )}
          </CardContent>
        </Card>
      ) : inProgress ? (
        <div className="space-y-4">
          {questions.map((question, index) => (
            <Card key={question.id}>
              <CardHeader>
                <CardTitle className="text-base font-medium">
                  {index + 1}. {question.prompt}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {question.options.map((option) => (
                  <label
                    key={option.id}
                    className="flex cursor-pointer items-center gap-3 rounded-md border p-3 hover:bg-muted/50"
                  >
                    <input
                      type="radio"
                      name={`question-${question.id}`}
                      checked={answers[question.id] === option.id}
                      onChange={() => selectAnswer(question.id, option.id)}
                    />
                    <span className="text-sm">{option.option_text}</span>
                  </label>
                ))}
              </CardContent>
            </Card>
          ))}
          <Button
            disabled={pending || questions.some((q) => !answers[q.id])}
            onClick={() =>
              startTransition(async () => {
                setError(null);
                try {
                  const submission = await submitQuizAttempt({
                    programId,
                    moduleId,
                    resourceId,
                    attemptId: attemptId!,
                    answers: questions.map((q) => ({
                      questionId: q.id,
                      selectedOptionId: answers[q.id],
                    })),
                  });
                  setResult(submission);
                  setShowLatestReview(false);
                  router.refresh();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Failed to submit quiz");
                }
              })
            }
          >
            {pending ? "Submitting..." : "Submit quiz"}
          </Button>
        </div>
      ) : (
        <Button
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              setShowLatestReview(false);
              try {
                await startQuizAttempt({ programId, moduleId, resourceId });
                router.refresh();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to start quiz");
              }
            })
          }
        >
          {pending ? "Starting..." : latestAttempt?.passed ? "Retake quiz" : "Start quiz"}
        </Button>
      )}

      {reviewItems && reviewItems.length > 0 ? <QuizReviewList items={reviewItems} /> : null}

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
