"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  isMissingProgramTagDefinitionsTable,
  supabaseErrorMessage,
} from "@/lib/supabase/errors";
import {
  PROGRAM_TAG_DEFINITION_SELECT,
  slugifyProgramTagName,
  type ProgramTagDefinition,
} from "@/lib/program-tag-types";

function throwIfMissing(error: { code?: string; message: string } | null) {
  if (isMissingProgramTagDefinitionsTable(error)) {
    throw new Error(
      "Program tags table is not set up yet. Run the program_tags_per_client migration, then refresh."
    );
  }
}

function emptyToNull(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export type ProgramTagFormInput = {
  name: string;
  slug?: string;
  sort_order?: number;
  is_active?: boolean;
  notes?: string;
};

function revalidateProgramTags() {
  revalidatePath("/admin");
  revalidatePath("/admin/program-tags");
  revalidatePath("/programs", "layout");
}

export async function createProgramTagDefinition(input: ProgramTagFormInput) {
  await requireAdmin();
  const name = emptyToNull(input.name);
  if (!name) throw new Error("Name is required.");
  const slug = slugifyProgramTagName(input.slug?.trim() || name);
  if (!slug) throw new Error("Could not build a slug from that name.");

  const supabase = await createSupabaseServerClient();

  let sortOrder = input.sort_order;
  if (sortOrder == null || Number.isNaN(sortOrder)) {
    const { data: maxRow } = await supabase
      .from("program_tag_definitions")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    sortOrder = (maxRow?.sort_order ?? 0) + 1;
  }

  const { data, error } = await supabase
    .from("program_tag_definitions")
    .insert({
      name,
      slug,
      sort_order: sortOrder,
      is_active: input.is_active ?? true,
      notes: input.notes?.trim() ?? "",
    })
    .select(PROGRAM_TAG_DEFINITION_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidateProgramTags();
  return data as ProgramTagDefinition;
}

export async function updateProgramTagDefinition(id: string, input: ProgramTagFormInput) {
  await requireAdmin();
  const name = emptyToNull(input.name);
  if (!name) throw new Error("Name is required.");

  const supabase = await createSupabaseServerClient();

  const { data: existing, error: existingError } = await supabase
    .from("program_tag_definitions")
    .select(PROGRAM_TAG_DEFINITION_SELECT)
    .eq("id", id)
    .maybeSingle();

  throwIfMissing(existingError);
  if (existingError) throw new Error(supabaseErrorMessage(existingError));
  if (!existing) throw new Error("Tag not found.");

  const previous = existing as ProgramTagDefinition;
  const slug = slugifyProgramTagName(input.slug?.trim() || previous.slug || name);
  if (!slug) throw new Error("Could not build a slug from that name.");

  const { data, error } = await supabase
    .from("program_tag_definitions")
    .update({
      name,
      slug,
      sort_order: input.sort_order ?? previous.sort_order,
      is_active: input.is_active ?? previous.is_active,
      notes: input.notes?.trim() ?? previous.notes,
    })
    .eq("id", id)
    .select(PROGRAM_TAG_DEFINITION_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidateProgramTags();
  return data as ProgramTagDefinition;
}

export async function deleteProgramTagDefinition(id: string) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { data: existing, error: existingError } = await supabase
    .from("program_tag_definitions")
    .select(PROGRAM_TAG_DEFINITION_SELECT)
    .eq("id", id)
    .maybeSingle();

  throwIfMissing(existingError);
  if (existingError) throw new Error(supabaseErrorMessage(existingError));
  if (!existing) throw new Error("Tag not found.");

  const tag = existing as ProgramTagDefinition;

  const { count, error: countError } = await supabase
    .from("program_tags")
    .select("program_id", { count: "exact", head: true })
    .eq("tag_id", tag.id);

  if (countError) throw new Error(supabaseErrorMessage(countError));

  const uses = count ?? 0;
  if (uses > 0) {
    throw new Error(
      `Cannot delete "${tag.name}" while it is still used by ${uses} program${uses === 1 ? "" : "s"}. Deactivate it instead.`
    );
  }

  const { error } = await supabase.from("program_tag_definitions").delete().eq("id", id);
  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidateProgramTags();
}

export async function reorderProgramTagDefinitions(input: { tagIds: string[] }) {
  await requireAdmin();
  if (input.tagIds.length === 0) return;

  const supabase = await createSupabaseServerClient();

  for (const [index, id] of input.tagIds.entries()) {
    const { error } = await supabase
      .from("program_tag_definitions")
      .update({ sort_order: index + 1 })
      .eq("id", id);
    throwIfMissing(error);
    if (error) throw new Error(supabaseErrorMessage(error));
  }

  revalidateProgramTags();
}
