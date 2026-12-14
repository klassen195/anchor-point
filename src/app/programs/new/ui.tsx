"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { createProgram } from "@/app/actions";
import type { ProgramTagDefinition } from "@/lib/program-tag-types";
import type { ProgramStatus } from "@/lib/training-lms-types";
import { Button } from "@/components/ui/Button";
import { FieldLabel } from "@/components/ui/Field";
import { Input, Select, Textarea } from "@/components/ui/Input";

export function NewProgramForm({
  tagCatalog,
  taskbookTypes = [],
}: {
  tagCatalog: ProgramTagDefinition[];
  taskbookTypes?: { id: string; name: string }[];
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [taskbookTypeId, setTaskbookTypeId] = useState("");
  const [status, setStatus] = useState<ProgramStatus>("draft");
  const [pending, startTransition] = useTransition();
  const requiresTags = tagCatalog.length > 0;

  function toggleTag(tagId: string) {
    setTags((current) =>
      current.includes(tagId) ? current.filter((value) => value !== tagId) : [...current, tagId]
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (requiresTags && tags.length === 0) return;
        startTransition(() =>
          createProgram({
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
        <FieldLabel htmlFor="title">Title</FieldLabel>
        <Input id="title" required value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="space-y-2">
        <FieldLabel htmlFor="description">Description</FieldLabel>
        <Textarea
          id="description"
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
            </Link>{" "}
            to organize the catalog.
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
        <FieldLabel htmlFor="taskbook-type">Requires taskbook</FieldLabel>
        <Select
          id="taskbook-type"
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
          When set, this program stays locked until that taskbook is issued, then the person is
          enrolled automatically.
        </p>
      </div>
      <div className="space-y-2">
        <FieldLabel htmlFor="status">Status</FieldLabel>
        <Select
          id="status"
          value={status}
          onChange={(e) => setStatus(e.target.value as ProgramStatus)}
        >
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="archived">Archived</option>
        </Select>
      </div>
      <Button
        type="submit"
        variant="primary"
        disabled={pending || (requiresTags && tags.length === 0)}
        className="bg-[#C11B2B] text-white"
      >
        {pending ? "Creating..." : "Create program"}
      </Button>
    </form>
  );
}
