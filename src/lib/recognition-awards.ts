import type { SupabaseClient } from "@supabase/supabase-js";
import {
  RECOGNITION_AWARD_SELECT,
  type RecognitionAward,
} from "@/lib/recognition-awards-types";
import { isMissingRecognitionAwardsTable } from "@/lib/supabase/errors";

export async function listRecognitionAwards(
  supabase: SupabaseClient,
  options?: { activeOnly?: boolean }
): Promise<{ rows: RecognitionAward[]; error: { code?: string; message: string } | null }> {
  let query = supabase
    .from("recognition_awards")
    .select(RECOGNITION_AWARD_SELECT)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (options?.activeOnly) {
    query = query.eq("is_active", true);
  }

  const { data, error } = await query;
  if (isMissingRecognitionAwardsTable(error)) {
    return { rows: [], error: null };
  }
  if (error) return { rows: [], error };
  return { rows: (data ?? []) as RecognitionAward[], error: null };
}
