"use server";

import { revalidatePath } from "next/cache";
import { requireUserProfile } from "@/lib/auth";
import { getProfileCapabilities } from "@/lib/capability-access";
import {
  MAX_PINNED_NAV_MODULES,
  isNavModuleKey,
  parsePinnedModuleKeys,
} from "@/lib/nav-preferences";
import {
  isMissingUserNavPreferencesTable,
  supabaseErrorMessage,
} from "@/lib/supabase/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function saveUserNavPreferences(pinnedModuleKeys: string[]) {
  const profile = await requireUserProfile();
  const capabilities = await getProfileCapabilities(profile);
  const parsed = parsePinnedModuleKeys(pinnedModuleKeys);

  const allowed = parsed.filter((key) => {
    if (!isNavModuleKey(key)) return false;
    return Boolean(capabilities[key]);
  });

  if (allowed.length > MAX_PINNED_NAV_MODULES) {
    throw new Error(`You can pin at most ${MAX_PINNED_NAV_MODULES} modules.`);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("user_nav_preferences").upsert(
    {
      profile_id: profile.id,
      client_id: profile.client_id,
      pinned_module_keys: allowed,
    },
    { onConflict: "profile_id" }
  );

  if (error) {
    if (isMissingUserNavPreferencesTable(error)) {
      throw new Error(
        "Database not set up yet. Run supabase/migrations/20261202200000_user_nav_preferences.sql, then refresh."
      );
    }
    throw new Error(supabaseErrorMessage(error));
  }

  revalidatePath("/", "layout");
  revalidatePath("/account");
}
