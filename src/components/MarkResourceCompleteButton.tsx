"use client";

import { useTransition } from "react";
import { setResourceComplete } from "@/app/actions";
import { Button } from "@/components/ui/Button";

export function MarkResourceCompleteButton({
  programId,
  moduleId,
  resourceId,
  enrolled,
  completed,
  size = "default",
}: {
  programId: string;
  moduleId: string;
  resourceId: string;
  enrolled: boolean;
  completed: boolean;
  size?: "default" | "sm";
}) {
  const [pending, startTransition] = useTransition();

  if (!enrolled) {
    return null;
  }

  return (
    <Button
      variant={completed ? "outline" : "primary"}
      size={size}
      disabled={pending}
      onClick={() =>
        startTransition(() =>
          setResourceComplete({
            programId,
            moduleId,
            resourceId,
            completed: !completed,
          })
        )
      }
    >
      {pending ? "Saving..." : completed ? "Mark incomplete" : "Mark complete"}
    </Button>
  );
}
