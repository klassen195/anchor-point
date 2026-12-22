import { loadChecklistItemsByResourceIds } from "@/lib/checklist-data";
import type { ModuleChecklistWithProgress } from "@/lib/checklist-data";
import { partitionModuleResources } from "@/lib/module-resources";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  ChecklistItem,
  ChecklistItemWithProgress,
  ModuleResource,
  ProgramModuleEntry,
} from "@/lib/training-lms-types";

type SupabaseServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type ExpandedProgramModule = ProgramModuleEntry & {
  resources: ModuleResource[];
  linkedResources: ModuleResource[];
  checklists: ModuleChecklistWithProgress[];
  completedResourceIds: string[];
  enrolled: boolean;
  completed: boolean;
};

export async function loadExpandedProgramModules(
  supabase: SupabaseServerClient,
  userId: string,
  modules: ProgramModuleEntry[],
  enrolledModuleIds: Set<string>,
  completedModuleIds: Set<string>
): Promise<ExpandedProgramModule[]> {
  if (modules.length === 0) return [];

  const moduleIds = modules.map((moduleItem) => moduleItem.id);
  const { data: resourceRows, error: resourceError } = await supabase
    .from("module_resources")
    .select("*")
    .in("module_id", moduleIds)
    .order("sort_order");
  if (resourceError) throw resourceError;

  const resources = (resourceRows ?? []) as ModuleResource[];
  const resourcesByModuleId = new Map<string, ModuleResource[]>();
  for (const resource of resources) {
    const list = resourcesByModuleId.get(resource.module_id) ?? [];
    list.push(resource);
    resourcesByModuleId.set(resource.module_id, list);
  }

  const enrolledResourceIds = resources
    .filter((resource) => enrolledModuleIds.has(resource.module_id))
    .map((resource) => resource.id);
  const completedResourceIds = new Set<string>();
  if (enrolledResourceIds.length > 0) {
    const { data: progressRows, error: progressError } = await supabase
      .from("resource_progress")
      .select("resource_id")
      .eq("user_id", userId)
      .in("resource_id", enrolledResourceIds);
    if (progressError) throw progressError;
    for (const row of progressRows ?? []) {
      completedResourceIds.add(row.resource_id as string);
    }
  }

  const checklistResourceIds = resources
    .filter((resource) => resource.resource_type === "checklist")
    .map((resource) => resource.id);
  const checklistItemsByResourceId = await loadChecklistItemsByResourceIds(
    supabase,
    checklistResourceIds
  );
  const checklistItemIds = Object.values(checklistItemsByResourceId)
    .flat()
    .map((item) => item.id);
  const completedAtByItemId = new Map<string, string>();
  if (checklistItemIds.length > 0) {
    const { data: itemProgressRows, error: itemProgressError } = await supabase
      .from("checklist_item_progress")
      .select("item_id, completed_at")
      .eq("user_id", userId)
      .in("item_id", checklistItemIds);
    if (itemProgressError) throw itemProgressError;
    for (const row of itemProgressRows ?? []) {
      completedAtByItemId.set(row.item_id as string, row.completed_at as string);
    }
  }

  return modules.map((moduleItem) => {
    const moduleResources = resourcesByModuleId.get(moduleItem.id) ?? [];
    const { linkedResources, checklists: checklistResources } =
      partitionModuleResources(moduleResources);
    const moduleCompletedResourceIds = moduleResources
      .filter((resource) => completedResourceIds.has(resource.id))
      .map((resource) => resource.id);
    const enrolled = enrolledModuleIds.has(moduleItem.id);

    return {
      ...moduleItem,
      resources: moduleResources,
      linkedResources,
      checklists: checklistResources.map((resource) => ({
        resourceId: resource.id,
        title: resource.title,
        items: withChecklistProgress(
          checklistItemsByResourceId[resource.id] ?? [],
          enrolled ? completedAtByItemId : new Map()
        ),
        resourceCompleted: enrolled && completedResourceIds.has(resource.id),
      })),
      completedResourceIds: moduleCompletedResourceIds,
      enrolled,
      completed: enrolled && completedModuleIds.has(moduleItem.id),
    };
  });
}

function withChecklistProgress(
  items: ChecklistItem[],
  completedAtByItemId: Map<string, string>
): ChecklistItemWithProgress[] {
  return items.map((item) => ({
    ...item,
    completed_at: completedAtByItemId.get(item.id) ?? null,
  }));
}
