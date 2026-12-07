"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import {
  addModuleResourceChecklist,
  addModuleResourceLink,
  addModuleResourceQuiz,
  addModuleResourceYoutube,
  deleteModuleResource,
  prepareModuleResourceUpload,
} from "@/app/actions";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { detectResourceType, MODULE_RESOURCE_ACCEPT } from "@/lib/module-resources";
import { Button } from "@/components/ui/Button";
import { FieldLabel } from "@/components/ui/Field";
import { Input, Select, Textarea } from "@/components/ui/Input";

type ResourceKind = "file" | "youtube" | "link" | "quiz" | "checklist";

export function AddModuleResourceForm({
  programId,
  moduleId,
  nextSortOrder,
}: {
  programId: string;
  moduleId: string;
  nextSortOrder: number;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ResourceKind>("file");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [checklistItems, setChecklistItems] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function reset() {
    setTitle("");
    setUrl("");
    setChecklistItems("");
    setError(null);
    setKind("file");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function close() {
    reset();
    setOpen(false);
  }

  function goToResource(resourceId: string) {
    close();
    router.push(`/programs/${programId}/modules/${moduleId}/resources/${resourceId}`);
    router.refresh();
  }

  if (!open) {
    return (
      <Button type="button" size="sm" onClick={() => setOpen(true)}>
        <Plus className="mr-2 h-4 w-4" />
        Add resource
      </Button>
    );
  }

  const canSubmit =
    title.trim().length > 0 &&
    (kind === "file" ||
      kind === "quiz" ||
      ((kind === "youtube" || kind === "link") && url.trim().length > 0) ||
      (kind === "checklist" && checklistItems.trim().length > 0));

  return (
    <form
      className="w-full max-w-xl space-y-3 rounded-lg border bg-card p-3 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSubmit) return;
        startTransition(async () => {
          setError(null);
          try {
            if (kind === "file") {
              const file = fileInputRef.current?.files?.[0];
              if (!file) {
                setError("Choose a file to upload.");
                return;
              }
              const resourceType = detectResourceType(file);
              if (!resourceType) {
                setError("Unsupported file type. Use video, PDF, or PowerPoint.");
                return;
              }
              const uploadInfo = await prepareModuleResourceUpload({
                programId,
                moduleId,
                title: title.trim(),
                resourceType,
                fileName: file.name,
                sortOrder: nextSortOrder,
              });
              const supabase = createSupabaseBrowserClient();
              const { error: uploadError } = await supabase.storage
                .from("module-resources")
                .upload(uploadInfo.storagePath, file, { upsert: false });
              if (uploadError) {
                await deleteModuleResource({
                  programId,
                  moduleId,
                  resourceId: uploadInfo.resourceId,
                  storagePath: uploadInfo.storagePath,
                });
                throw uploadError;
              }
              goToResource(uploadInfo.resourceId);
              return;
            }

            if (kind === "youtube") {
              const resourceId = await addModuleResourceYoutube({
                programId,
                moduleId,
                title: title.trim(),
                youtubeUrl: url.trim(),
                sortOrder: nextSortOrder,
              });
              goToResource(resourceId);
              return;
            }

            if (kind === "link") {
              const resourceId = await addModuleResourceLink({
                programId,
                moduleId,
                title: title.trim(),
                url: url.trim(),
                sortOrder: nextSortOrder,
              });
              goToResource(resourceId);
              return;
            }

            if (kind === "quiz") {
              const resourceId = await addModuleResourceQuiz({
                programId,
                moduleId,
                title: title.trim(),
                sortOrder: nextSortOrder,
              });
              goToResource(resourceId);
              return;
            }

            await addModuleResourceChecklist({
              programId,
              moduleId,
              title: title.trim(),
              items: checklistItems.split("\n"),
              sortOrder: nextSortOrder,
            });
            close();
            router.refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to add resource");
          }
        });
      }}
    >
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[8rem] space-y-1">
          <FieldLabel htmlFor={`add-resource-kind-${moduleId}`} className="sr-only">
            Resource type
          </FieldLabel>
          <Select
            id={`add-resource-kind-${moduleId}`}
            value={kind}
            onChange={(e) => setKind(e.target.value as ResourceKind)}
          >
            <option value="file">File</option>
            <option value="youtube">YouTube</option>
            <option value="link">Website link</option>
            <option value="quiz">Quiz</option>
            <option value="checklist">Checklist</option>
          </Select>
        </div>
        <div className="min-w-[12rem] flex-1 space-y-1">
          <FieldLabel htmlFor={`add-resource-title-${moduleId}`} className="sr-only">
            Title
          </FieldLabel>
          <Input
            id={`add-resource-title-${moduleId}`}
            placeholder="Resource title"
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
      </div>

      {kind === "file" ? (
        <div className="space-y-1">
          <FieldLabel htmlFor={`add-resource-file-${moduleId}`} className="sr-only">
            File
          </FieldLabel>
          <input
            ref={fileInputRef}
            id={`add-resource-file-${moduleId}`}
            type="file"
            accept={MODULE_RESOURCE_ACCEPT}
            className="block w-full text-sm text-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary-foreground hover:file:bg-primary/90"
          />
        </div>
      ) : null}

      {kind === "youtube" || kind === "link" ? (
        <div className="space-y-1">
          <FieldLabel htmlFor={`add-resource-url-${moduleId}`} className="sr-only">
            URL
          </FieldLabel>
          <Input
            id={`add-resource-url-${moduleId}`}
            type="url"
            placeholder={kind === "youtube" ? "https://www.youtube.com/watch?v=..." : "https://example.com"}
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </div>
      ) : null}

      {kind === "checklist" ? (
        <div className="space-y-1">
          <FieldLabel htmlFor={`add-resource-items-${moduleId}`} className="sr-only">
            Checklist items
          </FieldLabel>
          <Textarea
            id={`add-resource-items-${moduleId}`}
            rows={3}
            placeholder={"One item per line\nInspect hose\nCheck SCBA"}
            required
            value={checklistItems}
            onChange={(e) => setChecklistItems(e.target.value)}
          />
        </div>
      ) : null}

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending || !canSubmit}>
          {pending ? "Adding..." : "Add"}
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={close}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
