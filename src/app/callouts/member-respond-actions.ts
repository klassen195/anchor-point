"use server";

import { revalidatePath } from "next/cache";
import { assertCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseErrorMessage } from "@/lib/supabase/errors";
import { isMemberResponseChoice } from "@/lib/callouts-types";

function revalidateMemberCalloutViews(calloutId: string) {
  revalidatePath("/", "layout");
  revalidatePath("/callouts");
  revalidatePath(`/callouts/${calloutId}`);
}

/**
 * Signed-in member response — kept separate from create/send/manage callout actions.
 * Same choices as the SMS/email token page: responding, acknowledged, unavailable.
 */
export async function respondToCalloutAsSelf(input: {
  calloutId: string;
  status: string;
  etaMinutes?: number | null;
  note?: string;
}) {
  const profile = await assertCapability("access_callouts");
  if (!isMemberResponseChoice(input.status)) throw new Error("Choose a response.");
  const eta =
    input.status === "responding" && input.etaMinutes != null && Number.isFinite(input.etaMinutes)
      ? Math.max(0, Math.round(input.etaMinutes))
      : null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("callout_recipients")
    .update({
      response_status: input.status,
      eta_minutes: eta,
      response_note: input.note?.trim().slice(0, 500) ?? "",
      responded_at: new Date().toISOString(),
    })
    .eq("callout_id", input.calloutId)
    .eq("profile_id", profile.id)
    .select("id");
  if (error) throw new Error(supabaseErrorMessage(error));
  if (!data?.length) throw new Error("You were not paged on this callout.");
  revalidateMemberCalloutViews(input.calloutId);
}
