"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { CheckCircle2, ChevronRight, Circle, ExternalLink } from "lucide-react";
import {
  moduleResourcePageHref,
  resourceTypeLabel,
  websiteLinkHref,
} from "@/lib/module-resources";
import type { ModuleResource } from "@/lib/training-lms-types";
import { AddModuleResourceForm } from "@/components/AddModuleResourceForm";
import { MarkResourceCompleteButton } from "@/components/MarkResourceCompleteButton";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";

export function ModuleResourceList({
  programId,
  moduleId,
  resources,
  enrolled,
  completedResourceIds,
  canEdit = false,
  nextSortOrder,
}: {
  programId: string;
  moduleId: string;
  resources: ModuleResource[];
  enrolled: boolean;
  completedResourceIds: string[];
  canEdit?: boolean;
  nextSortOrder?: number;
}) {
  if (resources.length === 0 && !canEdit) {
    return null;
  }

  const completedSet = new Set(completedResourceIds);
  const sortOrder = nextSortOrder ?? resources.length + 1;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-lg">Resources</CardTitle>
        </div>
        {canEdit ? (
          <AddModuleResourceForm
            programId={programId}
            moduleId={moduleId}
            nextSortOrder={sortOrder}
          />
        ) : null}
      </CardHeader>
      <CardContent className="space-y-2">
        {resources.length === 0 ? (
          <p className="text-sm text-muted-foreground">No resources in this module yet.</p>
        ) : (
          resources.map((resource, index) => {
            const isCompleted = enrolled && completedSet.has(resource.id);
            const websiteHref = websiteLinkHref(resource);
            const rowClassName = `flex min-w-0 flex-1 items-center gap-4 p-4`;
            const rowContent = (
              <>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-medium text-primary-foreground">
                  {index + 1}
                </div>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center">
                  {!enrolled ? (
                    <Circle className="h-5 w-5 text-muted-foreground/50" />
                  ) : isCompleted ? (
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  ) : (
                    <Circle className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{resource.title}</span>
                    {isCompleted ? (
                      <Badge className="bg-green-600 text-xs">
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        Complete
                      </Badge>
                    ) : null}
                  </div>
                  {resource.description ? (
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                      {resource.description}
                    </p>
                  ) : null}
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {resourceTypeLabel(resource.resource_type)}
                </span>
                {websiteHref ? (
                  <ExternalLink className="h-5 w-5 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                )}
              </>
            );

            return (
              <motion.div
                key={resource.id}
                whileHover={{ x: 4 }}
                className={`flex items-center rounded-lg border transition-colors ${
                  isCompleted ? "border-green-500 bg-green-950/40" : "border-border hover:bg-muted"
                }`}
              >
                {websiteHref ? (
                  <a
                    href={websiteHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={rowClassName}
                    aria-label={`Open ${resource.title} in a new tab`}
                  >
                    {rowContent}
                  </a>
                ) : (
                  <Link
                    href={moduleResourcePageHref(programId, moduleId, resource.id)}
                    className={rowClassName}
                  >
                    {rowContent}
                  </Link>
                )}
                {websiteHref && enrolled ? (
                  <div className="shrink-0 pr-3">
                    <MarkResourceCompleteButton
                      programId={programId}
                      moduleId={moduleId}
                      resourceId={resource.id}
                      enrolled={enrolled}
                      completed={isCompleted}
                      size="sm"
                    />
                  </div>
                ) : null}
              </motion.div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
