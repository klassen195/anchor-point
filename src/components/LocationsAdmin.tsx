"use client";

import { useEffect, useRef, useState, useTransition } from "react";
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
  createLocation,
  deleteLocation,
  prepareLocationLogoUpload,
  removeLocationLogo,
  reorderLocations,
  updateLocation,
} from "@/app/admin/locations/actions";
import {
  STATION_LOGO_ACCEPT,
  STATION_LOGOS_BUCKET,
  isStationLogoMimeType,
  type Location,
} from "@/lib/locations-types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldLabel } from "@/components/ui/Field";
import { Input, Select, Textarea } from "@/components/ui/Input";

export function CreateLocationForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [includeInShiftPlan, setIncludeInShiftPlan] = useState(true);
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
            await createLocation({ name, notes, include_in_shift_plan: includeInShiftPlan });
            setName("");
            setNotes("");
            setIncludeInShiftPlan(true);
            router.refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to create location");
          }
        });
      }}
    >
      <p className="text-sm font-medium">New location</p>
      <div className="space-y-2">
        <FieldLabel htmlFor="new-location-name">Name</FieldLabel>
        <Input
          id="new-location-name"
          required
          value={name}
          disabled={pending}
          placeholder="e.g. Station 6"
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <FieldLabel htmlFor="new-location-shift-plan">Shift Plan</FieldLabel>
        <Select
          id="new-location-shift-plan"
          value={includeInShiftPlan ? "yes" : "no"}
          disabled={pending}
          onChange={(e) => setIncludeInShiftPlan(e.target.value === "yes")}
        >
          <option value="yes">Include</option>
          <option value="no">Do not include</option>
        </Select>
      </div>
      <div className="space-y-2">
        <FieldLabel htmlFor="new-location-notes">Notes</FieldLabel>
        <Textarea
          id="new-location-notes"
          value={notes}
          disabled={pending}
          rows={2}
          placeholder="Optional"
          className="min-h-0"
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
      <Button type="submit" size="sm" disabled={pending || !name.trim()}>
        {pending ? "Adding…" : "Add location"}
      </Button>
    </form>
  );
}

function SortableLocationRow({
  location,
  logoPreviewUrl,
}: {
  location: Location;
  logoPreviewUrl: string | null;
}) {
  const router = useRouter();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(location.name);
  const [notes, setNotes] = useState(location.notes);
  const [isActive, setIsActive] = useState(location.is_active);
  const [includeInShiftPlan, setIncludeInShiftPlan] = useState(location.include_in_shift_plan);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: location.id,
    disabled: editing,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  function reset() {
    setName(location.name);
    setNotes(location.notes);
    setIsActive(location.is_active);
    setIncludeInShiftPlan(location.include_in_shift_plan);
    setError(null);
    setEditing(false);
  }

  function onLogoSelected(file: File | null) {
    if (!file) return;
    setError(null);
    if (!isStationLogoMimeType(file.type)) {
      setError("Logo must be a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Logo must be 5 MB or smaller.");
      return;
    }

    startTransition(async () => {
      try {
        const { storagePath } = await prepareLocationLogoUpload({
          locationId: location.id,
          fileName: file.name,
          mimeType: file.type,
        });
        const supabase = createSupabaseBrowserClient();
        const { error: uploadError } = await supabase.storage
          .from(STATION_LOGOS_BUCKET)
          .upload(storagePath, file, {
            upsert: true,
            contentType: file.type,
          });
        if (uploadError) throw uploadError;
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Logo upload failed.");
      } finally {
        if (logoInputRef.current) logoInputRef.current.value = "";
      }
    });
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
            aria-label={`Reorder ${location.name}`}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted/40">
            {logoPreviewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoPreviewUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-[9px] text-muted-foreground">Logo</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-sm font-medium">{location.name}</span>
              {!location.is_active ? (
                <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-[10px]">
                  Inactive
                </Badge>
              ) : null}
              {location.include_in_shift_plan ? (
                <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-[10px]">
                  Shift Plan
                </Badge>
              ) : null}
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 shrink-0 px-2"
            onClick={() => {
              setName(location.name);
              setNotes(location.notes);
              setIsActive(location.is_active);
              setIncludeInShiftPlan(location.include_in_shift_plan);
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
                await updateLocation(location.id, {
                  name,
                  sort_order: location.sort_order,
                  is_active: isActive,
                  include_in_shift_plan: includeInShiftPlan,
                  notes,
                });
                setEditing(false);
                router.refresh();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to update location");
              }
            });
          }}
        >
          <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="space-y-1">
              <FieldLabel htmlFor={`location-name-${location.id}`}>Name</FieldLabel>
              <Input
                id={`location-name-${location.id}`}
                required
                value={name}
                disabled={pending}
                className="h-8"
                onChange={(e) => setName(e.target.value)}
              />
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
          </div>
          <div className="space-y-1">
            <FieldLabel htmlFor={`location-shift-plan-${location.id}`}>Shift Plan</FieldLabel>
            <Select
              id={`location-shift-plan-${location.id}`}
              value={includeInShiftPlan ? "yes" : "no"}
              disabled={pending}
              onChange={(e) => setIncludeInShiftPlan(e.target.value === "yes")}
            >
              <option value="yes">Include</option>
              <option value="no">Do not include</option>
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel htmlFor={`location-notes-${location.id}`}>Notes</FieldLabel>
            <Textarea
              id={`location-notes-${location.id}`}
              value={notes}
              disabled={pending}
              rows={2}
              className="min-h-0"
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="space-y-2 rounded-md border bg-muted/20 p-3">
            <FieldLabel htmlFor={`location-logo-${location.id}`}>Station logo</FieldLabel>
            <p className="text-xs text-muted-foreground">
              Shown on the station supplies kiosk. JPEG, PNG, or WebP up to 5 MB.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded border bg-background">
                {logoPreviewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoPreviewUrl}
                    alt={`${location.name} logo`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="px-1 text-center text-[10px] text-muted-foreground">No logo</span>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <input
                  ref={logoInputRef}
                  id={`location-logo-${location.id}`}
                  type="file"
                  accept={STATION_LOGO_ACCEPT}
                  disabled={pending}
                  className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-foreground"
                  onChange={(event) => onLogoSelected(event.target.files?.[0] ?? null)}
                />
                {location.logo_file_name ? (
                  <p className="text-xs text-muted-foreground">Current: {location.logo_file_name}</p>
                ) : null}
                {location.logo_storage_path ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() => {
                      setError(null);
                      startTransition(async () => {
                        try {
                          await removeLocationLogo(location.id);
                          router.refresh();
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : "Could not remove logo."
                          );
                        }
                      });
                    }}
                  >
                    Remove logo
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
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
                    `Delete "${location.name}"? This cannot be undone if no assets use it.`
                  )
                ) {
                  return;
                }
                setError(null);
                startTransition(async () => {
                  try {
                    await deleteLocation(location.id);
                    router.refresh();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Failed to delete location");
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

export function LocationsAdmin({
  locations,
  logoPreviewUrls,
}: {
  locations: Location[];
  logoPreviewUrls: Record<string, string | null>;
}) {
  const [orderedLocations, setOrderedLocations] = useState(locations);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setOrderedLocations(locations);
  }, [locations]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = orderedLocations.findIndex((location) => location.id === active.id);
    const newIndex = orderedLocations.findIndex((location) => location.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const next = arrayMove(orderedLocations, oldIndex, newIndex);
    setOrderedLocations(next);
    setError(null);

    startTransition(async () => {
      try {
        await reorderLocations({
          locationIds: next.map((location) => location.id),
        });
      } catch (err) {
        setOrderedLocations(locations);
        setError(err instanceof Error ? err.message : "Failed to reorder locations");
      }
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="space-y-2">
        {orderedLocations.length === 0 ? (
          <p className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            No locations yet. Add one on the right.
          </p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              {pending ? "Saving order..." : "Drag to reorder."}
            </p>
            {error ? <FieldError>{error}</FieldError> : null}
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={orderedLocations.map((location) => location.id)}
                strategy={verticalListSortingStrategy}
              >
                <ul className="overflow-hidden rounded-md border">
                  {orderedLocations.map((location) => (
                    <SortableLocationRow
                      key={location.id}
                      location={location}
                      logoPreviewUrl={logoPreviewUrls[location.id] ?? null}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          </>
        )}
      </div>
      <CreateLocationForm />
    </div>
  );
}
