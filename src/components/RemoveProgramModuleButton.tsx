"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { unlinkModuleFromProgram } from "@/app/actions";
import { Button } from "@/components/ui/Button";

export function RemoveProgramModuleButton({
  programId,
  moduleId,
  moduleTitle,
  redirectTo,
  variant = "ghost",
  size = "sm",
  showLabel = false,
  label = "Remove from program",
}: {
  programId: string;
  moduleId: string;
  moduleTitle: string;
  redirectTo?: string;
  variant?: "ghost" | "secondary" | "outline";
  size?: "sm" | "default" | "icon";
  showLabel?: boolean;
  label?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={pending}
      aria-label={`Remove ${moduleTitle} from this program`}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (
          !window.confirm(
            `Remove “${moduleTitle}” from this program? The module is kept and can be linked again later.`
          )
        ) {
          return;
        }
        startTransition(async () => {
          try {
            await unlinkModuleFromProgram({ programId, moduleId });
            if (redirectTo) {
              router.push(redirectTo);
            }
            router.refresh();
          } catch (err) {
            window.alert(err instanceof Error ? err.message : "Failed to remove module from this program.");
          }
        });
      }}
    >
      <Trash2 className="h-4 w-4" />
      {showLabel ? (pending ? "Removing..." : label) : null}
    </Button>
  );
}
