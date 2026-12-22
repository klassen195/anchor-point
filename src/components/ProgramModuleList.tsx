"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, Circle, Pencil } from "lucide-react";
import type { ExpandedProgramModule } from "@/lib/program-expanded-modules";
import { HighlightStarButton } from "@/components/HighlightStarButton";
import { MarkModuleCompleteButton } from "@/components/MarkModuleCompleteButton";
import { ModuleChecklistsSection } from "@/components/ModuleChecklistsSection";
import { ModuleResourceList } from "@/components/ModuleResourceList";
import { RemoveProgramModuleButton } from "@/components/RemoveProgramModuleButton";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { cn } from "@/lib/cn";

export function ProgramModuleList({
  programId,
  modules,
  highlightedModuleIds,
  defaultOpenModuleId,
  canOpen,
  canEdit = false,
}: {
  programId: string;
  modules: ExpandedProgramModule[];
  highlightedModuleIds?: string[];
  defaultOpenModuleId?: string | null;
  canOpen: boolean;
  canEdit?: boolean;
}) {
  const highlightedSet = new Set(highlightedModuleIds ?? []);
  const [openModuleIds, setOpenModuleIds] = useState<string[]>(() =>
    defaultOpenModuleId && modules.some((moduleItem) => moduleItem.id === defaultOpenModuleId)
      ? [defaultOpenModuleId]
      : []
  );

  useEffect(() => {
    if (!defaultOpenModuleId) return;
    if (!modules.some((moduleItem) => moduleItem.id === defaultOpenModuleId)) return;
    setOpenModuleIds((current) =>
      current.includes(defaultOpenModuleId) ? current : [...current, defaultOpenModuleId]
    );
    const node = document.getElementById(`program-module-${defaultOpenModuleId}`);
    node?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [defaultOpenModuleId, modules]);

  if (modules.length === 0) {
    return <p className="text-sm text-muted-foreground">No modules in this program yet.</p>;
  }

  function toggleModule(moduleId: string) {
    if (!canOpen) return;
    setOpenModuleIds((current) =>
      current.includes(moduleId)
        ? current.filter((id) => id !== moduleId)
        : [...current, moduleId]
    );
  }

  return (
    <Card>
      <CardContent className="space-y-2 pt-6">
        {modules.map((moduleItem, index) => {
          const isOpen = canOpen && openModuleIds.includes(moduleItem.id);
          const isHighlighted = highlightedSet.has(moduleItem.id);

          return (
            <div
              key={moduleItem.id}
              id={`program-module-${moduleItem.id}`}
              className={cn(
                "scroll-mt-24 rounded-lg border transition-colors",
                moduleItem.completed
                  ? "border-green-500 bg-green-950/40"
                  : "border-border",
                isOpen && !moduleItem.completed ? "bg-muted/30" : null
              )}
            >
              <div className="flex flex-wrap items-center gap-2 p-4">
                <button
                  type="button"
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-4 text-left",
                    canOpen ? "cursor-pointer" : "cursor-default"
                  )}
                  aria-expanded={isOpen}
                  aria-controls={`program-module-panel-${moduleItem.id}`}
                  disabled={!canOpen}
                  onClick={() => toggleModule(moduleItem.id)}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-medium text-primary-foreground">
                    {index + 1}
                  </div>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center">
                    {!moduleItem.enrolled ? (
                      <Circle className="h-5 w-5 text-muted-foreground/50" />
                    ) : moduleItem.completed ? (
                      <CheckCircle2 className="h-5 w-5 text-green-500" />
                    ) : (
                      <Circle className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{moduleItem.title}</span>
                      {moduleItem.completed ? (
                        <Badge className="bg-green-600 text-xs">
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                          Complete
                        </Badge>
                      ) : null}
                    </div>
                    {moduleItem.content && !isOpen ? (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {moduleItem.content}
                      </p>
                    ) : null}
                  </div>
                  {canOpen ? (
                    <ChevronDown
                      className={cn(
                        "h-5 w-5 shrink-0 text-muted-foreground transition-transform",
                        isOpen && "rotate-180"
                      )}
                    />
                  ) : null}
                </button>
                <HighlightStarButton
                  target="module"
                  moduleId={moduleItem.id}
                  programId={programId}
                  highlighted={isHighlighted}
                  label={moduleItem.title}
                />
                {canEdit ? (
                  <>
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/programs/${programId}/edit/modules/${moduleItem.id}`}>
                        <Pencil className="h-4 w-4" />
                        Edit
                      </Link>
                    </Button>
                    <RemoveProgramModuleButton
                      programId={programId}
                      moduleId={moduleItem.id}
                      moduleTitle={moduleItem.title}
                      variant="ghost"
                      size="sm"
                      showLabel
                      label="Remove"
                    />
                  </>
                ) : null}
              </div>

              {isOpen ? (
                <div
                  id={`program-module-panel-${moduleItem.id}`}
                  className="space-y-6 border-t px-4 py-5"
                >
                  {moduleItem.content ? (
                    <article className="whitespace-pre-wrap rounded-lg bg-muted p-6 text-sm leading-relaxed">
                      {moduleItem.content}
                    </article>
                  ) : null}

                  {moduleItem.linkedResources.length > 0 || canEdit ? (
                    <ModuleResourceList
                      programId={programId}
                      moduleId={moduleItem.id}
                      resources={moduleItem.linkedResources}
                      enrolled={moduleItem.enrolled}
                      completedResourceIds={moduleItem.completedResourceIds}
                      canEdit={canEdit}
                      nextSortOrder={moduleItem.resources.length + 1}
                    />
                  ) : null}

                  <ModuleChecklistsSection
                    programId={programId}
                    moduleId={moduleItem.id}
                    checklists={moduleItem.checklists}
                    enrolled={moduleItem.enrolled}
                    embedded
                  />

                  {moduleItem.resources.length === 0 ? (
                    <MarkModuleCompleteButton
                      programId={programId}
                      moduleId={moduleItem.id}
                      enrolled={moduleItem.enrolled}
                      completed={moduleItem.completed}
                    />
                  ) : moduleItem.enrolled && moduleItem.completed ? (
                    <p className="text-sm font-medium text-green-500">All module items completed</p>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
