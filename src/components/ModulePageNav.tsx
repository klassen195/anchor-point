import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { programModuleHref } from "@/lib/program-module-href";
import { Button } from "@/components/ui/Button";

export function ModulePageNav({
  programId,
  programTitle,
  moduleId,
  prevModuleId,
  nextModuleId,
  className,
}: {
  programId: string;
  programTitle: string;
  moduleId?: string;
  prevModuleId: string | null;
  nextModuleId: string | null;
  className?: string;
}) {
  const backHref = moduleId ? programModuleHref(programId, moduleId) : `/programs/${programId}`;
  return (
    <div className={cn("flex items-center justify-between gap-4", className)}>
      {prevModuleId ? (
        <Button variant="outline" asChild>
          <Link href={programModuleHref(programId, prevModuleId)}>
            <ChevronLeft className="mr-2 h-4 w-4" />
            Previous
          </Link>
        </Button>
      ) : (
        <div />
      )}
      <Button variant="outline" asChild>
        <Link href={backHref} className="max-w-[16rem] truncate sm:max-w-xs">
          Back to {programTitle}
        </Link>
      </Button>
      {nextModuleId ? (
        <Button asChild>
          <Link href={programModuleHref(programId, nextModuleId)}>
            Next
            <ChevronRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      ) : (
        <div />
      )}
    </div>
  );
}
