"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import Link from "next/link";
import { addModule, linkModuleToProgram, updateProgram } from "@/app/actions";
import type { ProgramTagDefinition } from "@/lib/program-tag-types";
import type { Module, Program, ProgramModuleEntry, ProgramStatus } from "@/lib/training-lms-types";
import { ProgramModuleSortableList } from "@/components/ProgramModuleSortableList";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { FieldLabel } from "@/components/ui/Field";
import { Input, Select, Textarea } from "@/components/ui/Input";

export function EditProgramForm({
  program,
  tagCatalog,
  taskbookTypes = [],
  modules,
  linkableModules,
  editableModuleIds,
}: {
  program: Program;
  tagCatalog: ProgramTagDefinition[];
  taskbookTypes?: { id: string; name: string }[];
  modules: ProgramModuleEntry[];
  linkableModules: Module[];
  editableModuleIds: string[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState(program.title);
  const [description, setDescription] = useState(program.description ?? "");
  const [tags, setTags] = useState<string[]>(() => program.tags.map((tag) => tag.id));
  const [taskbookTypeId, setTaskbookTypeId] = useState(program.taskbook_type_id ?? "");
  const [status, setStatus] = useState<ProgramStatus>(program.status);
  const [pending, startTransition] = useTransition();
  const requiresTags = tagCatalog.length > 0;

  const [newModuleTitle, setNewModuleTitle] = useState("");
  const [linkModuleId, setLinkModuleId] = useState("");

  function toggleTag(tagId: string) {
    setTags((current) =>
      current.includes(tagId) ? current.filter((value) => value !== tagId) : [...current, tagId]
    );
  }

  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>Program details</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (requiresTags && tags.length === 0) return;
              startTransition(() =>
                updateProgram({
                  id: program.id,
                  title,
                  description,
                  tags,
                  status,
                  taskbookTypeId: taskbookTypeId || null,
                })
              );
            }}
          >
            <div className="space-y-2">
              <FieldLabel htmlFor="edit-title">Title</FieldLabel>
              <Input id="edit-title" required value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="space-y-2">
              <FieldLabel htmlFor="edit-description">Description</FieldLabel>
              <Textarea
                id="edit-description"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <fieldset className="space-y-2">
              <legend className="block text-sm font-medium text-foreground">Tags</legend>
              {tagCatalog.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No tags defined yet.{" "}
                  <Link href="/admin/program-tags" className="underline underline-offset-2">
                    Add tags in Admin
                  </Link>
                  .
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {tagCatalog.map((tag) => (
                    <label key={tag.id} className="flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={tags.includes(tag.id)}
                        onChange={() => toggleTag(tag.id)}
                        className="h-4 w-4 rounded border-input"
                      />
                      {tag.name}
                    </label>
                  ))}
                </div>
              )}
              {requiresTags && tags.length === 0 ? (
                <p className="text-sm text-destructive">Select at least one tag.</p>
              ) : null}
            </fieldset>
            <div className="space-y-2">
              <FieldLabel htmlFor="edit-taskbook-type">Requires taskbook</FieldLabel>
              <Select
                id="edit-taskbook-type"
                value={taskbookTypeId}
                onChange={(e) => setTaskbookTypeId(e.target.value)}
              >
                <option value="">None — open to catalog</option>
                {taskbookTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </Select>
              <p className="text-sm text-muted-foreground">
                Locked until that taskbook is issued; issue/approve enrolls the person automatically.
              </p>
            </div>
            <div className="space-y-2">
              <FieldLabel htmlFor="edit-status">Status</FieldLabel>
              <Select id="edit-status" value={status} onChange={(e) => setStatus(e.target.value as ProgramStatus)}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </Select>
            </div>
            <Button type="submit" disabled={pending || (requiresTags && tags.length === 0)}>
              {pending ? "Saving..." : "Save program"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Modules</CardTitle>
          <CardDescription>
            Drag to reorder modules, click a module to edit its content and resources, or remove a
            module from this program.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ProgramModuleSortableList
            programId={program.id}
            modules={modules}
            editableModuleIds={editableModuleIds}
          />

          {linkableModules.length ? (
            <div className="space-y-3 border-t pt-4">
              <h3 className="text-sm font-medium">Link existing module</h3>
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[16rem] flex-1 space-y-2">
                  <FieldLabel htmlFor="link-module">Module</FieldLabel>
                  <Select id="link-module" value={linkModuleId} onChange={(e) => setLinkModuleId(e.target.value)}>
                    <option value="">Select a module</option>
                    {linkableModules.map((moduleItem) => (
                      <option key={moduleItem.id} value={moduleItem.id}>
                        {moduleItem.title}
                      </option>
                    ))}
                  </Select>
                </div>
                <Button
                  disabled={pending || !linkModuleId}
                  onClick={() =>
                    startTransition(async () => {
                      await linkModuleToProgram({
                        programId: program.id,
                        moduleId: linkModuleId,
                        sortOrder: modules.length + 1,
                      });
                      setLinkModuleId("");
                      router.refresh();
                    })
                  }
                >
                  Link module
                </Button>
              </div>
            </div>
          ) : null}

          <form
            className="space-y-3 border-t pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              startTransition(async () => {
                const moduleId = await addModule({
                  programId: program.id,
                  title: newModuleTitle,
                  content: "",
                  sortOrder: modules.length + 1,
                });
                setNewModuleTitle("");
                router.push(`/programs/${program.id}/edit/modules/${moduleId}`);
              });
            }}
          >
            <h3 className="flex items-center gap-2 text-sm font-medium">
              <Plus className="h-4 w-4" />
              Create new module
            </h3>
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[16rem] flex-1 space-y-2">
                <FieldLabel htmlFor="new-module-title">Title</FieldLabel>
                <Input
                  id="new-module-title"
                  placeholder="Module title"
                  required
                  value={newModuleTitle}
                  onChange={(e) => setNewModuleTitle(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={pending || !newModuleTitle.trim()}>
                Create module
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
