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
import { GripVertical, Pin } from "lucide-react";
import { saveUserNavPreferences } from "@/app/account/nav-preferences-actions";
import type { ClientModuleKey } from "@/lib/client-modules";
import { MAX_PINNED_NAV_MODULES } from "@/lib/nav-preferences";
import { cn } from "@/lib/cn";
import { MODULE_NAV } from "@/components/nav-module-defs";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { FieldError, FieldHint, FieldSuccess } from "@/components/ui/Field";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/Sheet";

type CustomizeNavModulesFormProps = {
  availableKeys: ClientModuleKey[];
  initialPinnedKeys: ClientModuleKey[];
  onSaved?: () => void;
  className?: string;
};

function SortablePinnedRow({
  moduleKey,
  onUnpin,
  disabled,
}: {
  moduleKey: ClientModuleKey;
  onUnpin: () => void;
  disabled?: boolean;
}) {
  const def = MODULE_NAV[moduleKey];
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: moduleKey,
  });

  if (!def) return null;
  const Icon = def.icon;

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        "flex items-center gap-2 border-b bg-background px-3 py-2 last:border-b-0",
        isDragging && "z-10 opacity-90 shadow-md"
      )}
    >
      <button
        type="button"
        className="cursor-grab touch-none text-muted-foreground hover:text-foreground"
        aria-label={`Reorder ${def.label}`}
        disabled={disabled}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <span className="flex h-8 w-8 items-center justify-center rounded-md border">
        <Icon className="h-4 w-4" />
      </span>
      <span className="flex-1 text-sm font-medium">{def.label}</span>
      <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onUnpin}>
        Unpin
      </Button>
    </li>
  );
}

export function CustomizeNavModulesForm({
  availableKeys,
  initialPinnedKeys,
  onSaved,
  className,
}: CustomizeNavModulesFormProps) {
  const router = useRouter();
  const [pinned, setPinned] = useState(initialPinnedKeys);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setPinned(initialPinnedKeys);
  }, [initialPinnedKeys]);

  const pinnedSet = new Set(pinned);
  const unpinned = availableKeys.filter((key) => !pinnedSet.has(key) && MODULE_NAV[key]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = pinned.findIndex((key) => key === active.id);
    const newIndex = pinned.findIndex((key) => key === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    setPinned(arrayMove(pinned, oldIndex, newIndex));
    setSaved(false);
  }

  function pinKey(key: ClientModuleKey) {
    if (pinned.includes(key) || pinned.length >= MAX_PINNED_NAV_MODULES) return;
    setPinned([...pinned, key]);
    setSaved(false);
    setError(null);
  }

  function unpinKey(key: ClientModuleKey) {
    setPinned(pinned.filter((k) => k !== key));
    setSaved(false);
    setError(null);
  }

  function onSave() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      try {
        await saveUserNavPreferences(pinned);
        setSaved(true);
        router.refresh();
        onSaved?.();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save navigation preferences");
      }
    });
  }

  return (
    <div className={cn("space-y-5", className)}>
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-medium">Pinned to top bar</p>
          <p className="text-xs text-muted-foreground">
            {pinned.length}/{MAX_PINNED_NAV_MODULES}
          </p>
        </div>
        <FieldHint>Drag to reorder. Dashboard and Admin stay fixed.</FieldHint>
        {pinned.length === 0 ? (
          <p className="rounded-md border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
            No modules pinned. Everything available will appear under More.
          </p>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={pinned} strategy={verticalListSortingStrategy}>
              <ul className="overflow-hidden rounded-md border">
                {pinned.map((key) => (
                  <SortablePinnedRow
                    key={key}
                    moduleKey={key}
                    disabled={pending}
                    onUnpin={() => unpinKey(key)}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Available modules</p>
        {unpinned.length === 0 ? (
          <p className="text-sm text-muted-foreground">All available modules are pinned.</p>
        ) : (
          <ul className="overflow-hidden rounded-md border">
            {unpinned.map((key) => {
              const def = MODULE_NAV[key];
              if (!def) return null;
              const Icon = def.icon;
              const atCap = pinned.length >= MAX_PINNED_NAV_MODULES;
              return (
                <li
                  key={key}
                  className="flex items-center gap-2 border-b px-3 py-2 last:border-b-0"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-md border">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="flex-1 text-sm font-medium">{def.label}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending || atCap}
                    onClick={() => pinKey(key)}
                  >
                    <Pin className="mr-1 h-3.5 w-3.5" />
                    Pin
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {pinned.length >= MAX_PINNED_NAV_MODULES && unpinned.length > 0 ? (
          <FieldHint>Unpin a module before pinning another (max {MAX_PINNED_NAV_MODULES}).</FieldHint>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" disabled={pending} onClick={onSave}>
          {pending ? "Saving..." : "Save navigation"}
        </Button>
        {saved ? <FieldSuccess>Navigation saved.</FieldSuccess> : null}
        {error ? <FieldError>{error}</FieldError> : null}
      </div>
    </div>
  );
}

export function CustomizeNavModulesSheet({
  open,
  onOpenChange,
  availableKeys,
  initialPinnedKeys,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  availableKeys: ClientModuleKey[];
  initialPinnedKeys: ClientModuleKey[];
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Customize modules</SheetTitle>
          <SheetDescription>
            Choose up to {MAX_PINNED_NAV_MODULES} modules for the top bar. The rest stay under More.
          </SheetDescription>
        </SheetHeader>
        <div className="mt-6">
          <CustomizeNavModulesForm
            availableKeys={availableKeys}
            initialPinnedKeys={initialPinnedKeys}
            onSaved={() => onOpenChange(false)}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function CustomizeNavModulesCard({
  availableKeys,
  initialPinnedKeys,
}: {
  availableKeys: ClientModuleKey[];
  initialPinnedKeys: ClientModuleKey[];
}) {
  return (
    <Card className="max-w-lg">
      <CardHeader>
        <CardTitle>Top bar modules</CardTitle>
        <CardDescription>
          Pin up to {MAX_PINNED_NAV_MODULES} favorites to the top navigation. Unpinned modules
          appear under More.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <CustomizeNavModulesForm
          availableKeys={availableKeys}
          initialPinnedKeys={initialPinnedKeys}
        />
      </CardContent>
    </Card>
  );
}
