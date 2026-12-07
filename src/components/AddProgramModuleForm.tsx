"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { addModule } from "@/app/actions";
import { Button } from "@/components/ui/Button";
import { FieldLabel } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";

export function AddProgramModuleForm({
  programId,
  nextSortOrder,
}: {
  programId: string;
  nextSortOrder: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <Button type="button" onClick={() => setOpen(true)}>
        <Plus className="mr-2 h-4 w-4" />
        Add module
      </Button>
    );
  }

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const trimmed = title.trim();
        if (!trimmed) return;
        startTransition(async () => {
          const moduleId = await addModule({
            programId,
            title: trimmed,
            content: "",
            sortOrder: nextSortOrder,
          });
          setTitle("");
          setOpen(false);
          router.push(`/programs/${programId}/edit/modules/${moduleId}`);
          router.refresh();
        });
      }}
    >
      <div className="min-w-[12rem] space-y-1">
        <FieldLabel htmlFor={`add-module-title-${programId}`} className="sr-only">
          Module title
        </FieldLabel>
        <Input
          id={`add-module-title-${programId}`}
          placeholder="Module title"
          required
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      <Button type="submit" disabled={pending || !title.trim()}>
        {pending ? "Creating..." : "Add"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        disabled={pending}
        onClick={() => {
          setTitle("");
          setOpen(false);
        }}
      >
        Cancel
      </Button>
    </form>
  );
}
