import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMissingUserNavPreferencesTable } from "@/lib/supabase/errors";
import { parsePinnedModuleKeys } from "@/lib/nav-preferences";
import type { ClientModuleKey } from "@/lib/client-modules";

/**
 * Load saved pinned keys for a profile.
 * Returns `null` when no row exists (caller should seed defaults).
 */
export async function loadUserNavPinnedModuleKeys(
  profileId: string
): Promise<ClientModuleKey[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("user_nav_preferences")
    .select("pinned_module_keys")
    .eq("profile_id", profileId)
    .maybeSingle();

  if (error) {
    if (isMissingUserNavPreferencesTable(error)) return null;
    console.error("loadUserNavPinnedModuleKeys", error);
    return null;
  }

  if (!data) return null;
  return parsePinnedModuleKeys(data.pinned_module_keys);
}
