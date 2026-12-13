"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import {
  createRecognitionAward,
  deleteRecognitionAward,
  reorderRecognitionAwards,
  updateRecognitionAward,
} from "@/app/admin/awards/actions";
import {
  recognitionAwardSections,
  recognitionSectionLabels,
  type RecognitionAward,
  type RecognitionAwardSection,
} from "@/lib/recognition-awards-types";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldLabel } from "@/components/ui/Field";
import { Input, Select } from "@/components/ui/Input";

function RibbonPreview({ src, label }: { src: string | null; label: string }) {
  if (!src) {
    return (
      <span
        className="inline-block h-3.5 w-12 shrink-0 rounded-sm border bg-muted"
        aria-hidden
        title={label}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      title={label}
      width={48}
      height={14}
      className="h-3.5 w-12 shrink-0 rounded-sm border border-black/20 object-cover shadow-sm"
    />
  );
}

export function CreateAwardForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [section, setSection] = useState<RecognitionAwardSection>("service");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-3 rounded-lg border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        startTransition(async () => {
          try {
            await createRecognitionAward({ name, section });
            setName("");
            setSection("service");
            router.refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to create award");
          }
        });
      }}
    >
      <p className="text-sm font-medium">New award</p>
      <div className="space-y-2">
        <FieldLabel htmlFor="new-award-name">Name</FieldLabel>
        <Input
          id="new-award-name"
          required
          value={name}
          disabled={pending}
          placeholder="e.g. Meritorious Service Ribbon"
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <FieldLabel htmlFor="new-award-section">Section</FieldLabel>
        <Select
          id="new-award-section"
          value={section}
          disabled={pending}
          onChange={(e) => setSection(e.target.value as RecognitionAwardSection)}
        >
          {recognitionAwardSections.map((value) => (
            <option key={value} value={value}>
              {recognitionSectionLabels[value]}
            </option>
          ))}
        </Select>
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
      <Button type="submit" size="sm" disabled={pending || !name.trim()}>
        {pending ? "Adding…" : "Add award"}
      </Button>
    </form>
  );
}

function SortableAwardRow({ award }: { award: RecognitionAward }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(award.name);
  const [section, setSection] = useState(award.section);
  const [isActive, setIsActive] = useState(award.is_active);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: award.id,
    disabled: editing,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  function reset() {
    setName(award.name);
    setSection(award.section);
    setIsActive(award.is_active);
    setError(null);
    setEditing(false);
  }

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cn(
        "border-b border-border last:border-0",
        isDragging && "z-10 bg-background opacity-90 shadow-md"
      )}
    >
      {!editing ? (
        <div className="flex items-center gap-2 px-2 py-1.5">
          <button
            type="button"
            className="flex shrink-0 cursor-grab touch-none items-center rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing"
            aria-label={`Reorder ${award.name}`}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <RibbonPreview src={award.ribbon_src} label={award.name} />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="truncate text-sm font-medium">{award.name}</span>
              <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-[10px]">
                {recognitionSectionLabels[award.section]}
              </Badge>
              {!award.is_active ? (
                <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-[10px]">
                  Inactive
                </Badge>
              ) : null}
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 shrink-0 px-2"
            onClick={() => {
              setName(award.name);
              setSection(award.section);
              setIsActive(award.is_active);
              setError(null);
              setEditing(true);
            }}
          >
            Edit
          </Button>
        </div>
      ) : (
        <form
          className="space-y-2 px-2 py-2"
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            startTransition(async () => {
              try {
                await updateRecognitionAward(award.id, {
                  name,
                  section,
                  sort_order: award.sort_order,
                  ribbon_src: award.ribbon_src,
                  is_active: isActive,
                });
                setEditing(false);
                router.refresh();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to update award");
              }
            });
          }}
        >
          <div className="grid gap-2 sm:grid-cols-2 sm:items-end">
            <div className="space-y-1">
              <FieldLabel htmlFor={`award-name-${award.id}`}>Name</FieldLabel>
              <Input
                id={`award-name-${award.id}`}
                required
                value={name}
                disabled={pending}
                className="h-8"
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor={`award-section-${award.id}`}>Section</FieldLabel>
              <Select
                id={`award-section-${award.id}`}
                value={section}
                disabled={pending}
                className="h-8"
                onChange={(e) => setSection(e.target.value as RecognitionAwardSection)}
              >
                {recognitionAwardSections.map((value) => (
                  <option key={value} value={value}>
                    {recognitionSectionLabels[value]}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <label className="flex h-8 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isActive}
              disabled={pending}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Active
          </label>
          {error ? <FieldError>{error}</FieldError> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={pending || !name.trim()}>
              {pending ? "Saving…" : "Save"}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={reset}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={pending}
              onClick={() => {
                if (
                  !window.confirm(
                    `Delete "${award.name}"? This cannot be undone if it is still granted on personnel files.`
                  )
                ) {
                  return;
                }
                setError(null);
                startTransition(async () => {
                  try {
                    await deleteRecognitionAward(award.id);
                    router.refresh();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Failed to delete award");
                  }
                });
              }}
            >
              Delete
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}

export function AwardsAdmin({ awards }: { awards: RecognitionAward[] }) {
  const [ordered, setOrdered] = useState(awards);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setOrdered(awards);
  }, [awards]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = ordered.findIndex((row) => row.id === active.id);
    const newIndex = ordered.findIndex((row) => row.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const next = arrayMove(ordered, oldIndex, newIndex);
    setOrdered(next);
    setError(null);

    startTransition(async () => {
      try {
        await reorderRecognitionAwards({
          awardIds: next.map((row) => row.id),
        });
      } catch (err) {
        setOrdered(awards);
        setError(err instanceof Error ? err.message : "Failed to reorder awards");
      }
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="space-y-2">
        {ordered.length === 0 ? (
          <p className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            No awards yet. Add one on the right — new organizations start with an empty list.
          </p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              {pending ? "Saving order..." : "Drag to set precedence (top = highest)."}
            </p>
            {error ? <FieldError>{error}</FieldError> : null}
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={ordered.map((row) => row.id)}
                strategy={verticalListSortingStrategy}
              >
                <ul className="overflow-hidden rounded-md border">
                  {ordered.map((row) => (
                    <SortableAwardRow key={row.id} award={row} />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          </>
        )}
      </div>
      <CreateAwardForm />
    </div>
  );
}
