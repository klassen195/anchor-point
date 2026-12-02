import {
  CLIENT_MODULES,
  isClientModuleKey,
  type ClientModuleKey,
} from "@/lib/client-modules";

export const MAX_PINNED_NAV_MODULES = 8;

/** Module keys that can appear in the top nav (excludes catalog-only keys like PDIP). */
export const NAV_MODULE_KEYS = CLIENT_MODULES.filter(
  (key) => key !== "access_pdip"
) as ClientModuleKey[];

export function isNavModuleKey(value: string): value is ClientModuleKey {
  return isClientModuleKey(value) && value !== "access_pdip";
}

export function parsePinnedModuleKeys(values: unknown): ClientModuleKey[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<ClientModuleKey>();
  const result: ClientModuleKey[] = [];
  for (const value of values) {
    if (typeof value !== "string" || !isNavModuleKey(value)) continue;
    if (seen.has(value)) continue;
    seen.add(value);
    result.push(value);
    if (result.length >= MAX_PINNED_NAV_MODULES) break;
  }
  return result;
}

export function navigableEnabledModuleKeys(options: {
  moduleOrder: ClientModuleKey[];
  enabledModules: Partial<Record<ClientModuleKey, boolean>>;
}): ClientModuleKey[] {
  const order =
    options.moduleOrder.length > 0
      ? options.moduleOrder
      : ([...CLIENT_MODULES] as ClientModuleKey[]);

  return order.filter(
    (key) => isNavModuleKey(key) && Boolean(options.enabledModules[key])
  );
}

/**
 * Resolve which modules sit in the bar vs More.
 * `savedPins === null` means no prefs row yet → seed first N enabled modules.
 */
export function resolveNavModulePins(options: {
  savedPins: ClientModuleKey[] | null;
  moduleOrder: ClientModuleKey[];
  enabledModules: Partial<Record<ClientModuleKey, boolean>>;
}): { pinned: ClientModuleKey[]; overflow: ClientModuleKey[] } {
  const available = navigableEnabledModuleKeys(options);

  if (options.savedPins === null) {
    return {
      pinned: available.slice(0, MAX_PINNED_NAV_MODULES),
      overflow: available.slice(MAX_PINNED_NAV_MODULES),
    };
  }

  const availableSet = new Set(available);
  const pinned = options.savedPins.filter((key) => availableSet.has(key));
  const pinnedSet = new Set(pinned);
  const overflow = available.filter((key) => !pinnedSet.has(key));
  return { pinned, overflow };
}
