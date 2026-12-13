"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  isMissingRecognitionAwardsTable,
  supabaseErrorMessage,
} from "@/lib/supabase/errors";
import {
  RECOGNITION_AWARD_SELECT,
  isRecognitionAwardSection,
  type RecognitionAward,
  type RecognitionAwardSection,
} from "@/lib/recognition-awards-types";

function throwIfMissing(error: { code?: string; message: string } | null) {
  if (isMissingRecognitionAwardsTable(error)) {
    throw new Error(
      "Recognition awards table is not set up yet. Run the recognition_awards migration, then refresh."
    );
  }
}

function emptyToNull(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export type RecognitionAwardFormInput = {
  name: string;
  section?: RecognitionAwardSection | string;
  sort_order?: number;
  ribbon_src?: string | null;
  is_active?: boolean;
  notes?: string;
};

function revalidateAwards() {
  revalidatePath("/admin");
  revalidatePath("/admin/awards");
  revalidatePath("/personnel", "layout");
}

function normalizeSection(value: string | undefined, fallback: RecognitionAwardSection = "service") {
  if (value && isRecognitionAwardSection(value)) return value;
  return fallback;
}

export async function createRecognitionAward(input: RecognitionAwardFormInput) {
  await requireAdmin();
  const name = emptyToNull(input.name);
  if (!name) throw new Error("Name is required.");

  const supabase = await createSupabaseServerClient();

  let sortOrder = input.sort_order;
  if (sortOrder == null || Number.isNaN(sortOrder)) {
    const { data: maxRow } = await supabase
      .from("recognition_awards")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    sortOrder = (maxRow?.sort_order ?? 0) + 1;
  }

  const { data, error } = await supabase
    .from("recognition_awards")
    .insert({
      name,
      section: normalizeSection(input.section),
      sort_order: sortOrder,
      ribbon_src: emptyToNull(input.ribbon_src ?? undefined),
      is_active: input.is_active ?? true,
      notes: input.notes?.trim() ?? "",
    })
    .select(RECOGNITION_AWARD_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidateAwards();
  return data as RecognitionAward;
}

export async function updateRecognitionAward(id: string, input: RecognitionAwardFormInput) {
  await requireAdmin();
  const name = emptyToNull(input.name);
  if (!name) throw new Error("Name is required.");

  const supabase = await createSupabaseServerClient();

  const { data: existing, error: existingError } = await supabase
    .from("recognition_awards")
    .select(RECOGNITION_AWARD_SELECT)
    .eq("id", id)
    .maybeSingle();

  throwIfMissing(existingError);
  if (existingError) throw new Error(supabaseErrorMessage(existingError));
  if (!existing) throw new Error("Award not found.");

  const previous = existing as RecognitionAward;

  const { data, error } = await supabase
    .from("recognition_awards")
    .update({
      name,
      section: normalizeSection(input.section, previous.section),
      sort_order: input.sort_order ?? previous.sort_order,
      ribbon_src:
        input.ribbon_src === undefined
          ? previous.ribbon_src
          : emptyToNull(input.ribbon_src ?? undefined),
      is_active: input.is_active ?? previous.is_active,
      notes: input.notes?.trim() ?? previous.notes,
    })
    .eq("id", id)
    .select(RECOGNITION_AWARD_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidateAwards();
  return data as RecognitionAward;
}

export async function deleteRecognitionAward(id: string) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { data: existing, error: existingError } = await supabase
    .from("recognition_awards")
    .select(RECOGNITION_AWARD_SELECT)
    .eq("id", id)
    .maybeSingle();

  throwIfMissing(existingError);
  if (existingError) throw new Error(supabaseErrorMessage(existingError));
  if (!existing) throw new Error("Award not found.");

  const award = existing as RecognitionAward;

  const { count, error: countError } = await supabase
    .from("personnel_recognitions")
    .select("id", { count: "exact", head: true })
    .eq("award_id", award.id);

  if (countError) throw new Error(supabaseErrorMessage(countError));

  const grants = count ?? 0;
  if (grants > 0) {
    throw new Error(
      `Cannot delete "${award.name}" while it is still granted on ${grants} personnel file${grants === 1 ? "" : "s"}. Deactivate it instead.`
    );
  }

  const { error } = await supabase.from("recognition_awards").delete().eq("id", id);
  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidateAwards();
}

export async function reorderRecognitionAwards(input: { awardIds: string[] }) {
  await requireAdmin();
  if (input.awardIds.length === 0) return;

  const supabase = await createSupabaseServerClient();

  for (const [index, id] of input.awardIds.entries()) {
    const { error } = await supabase
      .from("recognition_awards")
      .update({ sort_order: index + 1 })
      .eq("id", id);
    throwIfMissing(error);
    if (error) throw new Error(supabaseErrorMessage(error));
  }

  revalidateAwards();
}
