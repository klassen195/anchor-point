"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getAuthContext } from "@/lib/auth";
import { assertCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseErrorMessage } from "@/lib/supabase/errors";
import { resolveCalloutRecipients } from "@/lib/callouts";
import {
  CALLOUT_SELECT,
  CALLOUT_URGENCY_LABELS,
  calloutRespondPath,
  isCalloutUrgency,
  isMemberResponseChoice,
  type Callout,
  type CalloutUrgency,
} from "@/lib/callouts-types";
import { sendEmail, sendSms } from "@/lib/messaging";
import { clientMapDefaults } from "@/lib/clients";
import { loadCurrentClient } from "@/lib/clients-server";
import { isMissionKind } from "@/lib/incident-catalog";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from "@/lib/incident-types";

export type CalloutFormInput = {
  title: string;
  message?: string;
  urgency?: CalloutUrgency;
  teamIds?: string[];
  qualificationIds?: string[];
  deployableOnly?: boolean;
  excludeAway?: boolean;
  mutualAidNote?: string;
};

function revalidateCallouts(calloutId?: string) {
  revalidatePath("/callouts");
  if (calloutId) revalidatePath(`/callouts/${calloutId}`);
}

async function assertManageCallouts() {
  await assertCapability("access_callouts");
  return assertCapability("manage_callouts");
}

async function actingClientId() {
  const ctx = await getAuthContext();
  if (ctx.kind !== "authenticated") throw new Error("Not signed in.");
  return ctx.clientId;
}

async function siteOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return host ? `${proto}://${host}` : "";
}

function filtersFromInput(input: CalloutFormInput) {
  return {
    filter_team_ids: [...new Set(input.teamIds ?? [])],
    filter_qualification_ids: [...new Set(input.qualificationIds ?? [])],
    filter_deployable_only: input.deployableOnly ?? true,
    exclude_away: input.excludeAway ?? true,
  };
}

export async function previewCalloutRecipientCount(input: CalloutFormInput): Promise<number> {
  await assertManageCallouts();
  const supabase = await createSupabaseServerClient();
  const rows = await resolveCalloutRecipients(supabase, filtersFromInput(input));
  return rows.length;
}

export async function createCallout(
  input: CalloutFormInput,
  options?: { send?: boolean }
): Promise<{ id: string; sent?: CalloutSendSummary }> {
  const profile = await assertManageCallouts();
  const title = input.title.trim();
  if (!title) throw new Error("Title is required.");
  const urgency: CalloutUrgency = isCalloutUrgency(input.urgency) ? input.urgency : "routine";

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("callouts")
    .insert({
      title,
      message: input.message?.trim() ?? "",
      urgency,
      status: "draft",
      created_by: profile.id,
      mutual_aid_note: input.mutualAidNote?.trim() ?? "",
      ...filtersFromInput(input),
    })
    .select("id")
    .single();
  if (error) throw new Error(supabaseErrorMessage(error));

  const id = data.id as string;
  const sent = options?.send ? await sendCallout(id) : undefined;
  revalidateCallouts(id);
  return { id, sent };
}

export type CalloutSendSummary = {
  recipients: number;
  sms: { sent: number; skipped: number; failed: number };
  email: { sent: number; skipped: number; failed: number };
};

export async function sendCallout(calloutId: string): Promise<CalloutSendSummary> {
  await assertManageCallouts();
  const clientId = await actingClientId();
  const supabase = await createSupabaseServerClient();

  const { data: calloutRow, error: calloutError } = await supabase
    .from("callouts")
    .select(CALLOUT_SELECT)
    .eq("id", calloutId)
    .maybeSingle();
  if (calloutError) throw new Error(supabaseErrorMessage(calloutError));
  if (!calloutRow) throw new Error("Callout not found.");
  const callout = calloutRow as Callout;
  if (callout.status === "closed" || callout.status === "cancelled") {
    throw new Error("This callout is closed.");
  }

  const eligible = await resolveCalloutRecipients(supabase, callout);
  const summary: CalloutSendSummary = {
    recipients: 0,
    sms: { sent: 0, skipped: 0, failed: 0 },
    email: { sent: 0, skipped: 0, failed: 0 },
  };

  if (eligible.length > 0) {
    const { error: insertError } = await supabase
      .from("callout_recipients")
      .upsert(
        eligible.map((person) => ({ callout_id: calloutId, profile_id: person.id })),
        { onConflict: "callout_id,profile_id", ignoreDuplicates: true }
      );
    if (insertError) throw new Error(supabaseErrorMessage(insertError));
  }

  const { error: openError } = await supabase
    .from("callouts")
    .update({ status: "open" })
    .eq("id", calloutId);
  if (openError) throw new Error(supabaseErrorMessage(openError));

  const { data: recipientRows, error: recipientsError } = await supabase
    .from("callout_recipients")
    .select("id, profile_id, respond_token, response_status")
    .eq("callout_id", calloutId);
  if (recipientsError) throw new Error(supabaseErrorMessage(recipientsError));

  const byProfile = new Map(eligible.map((person) => [person.id, person]));
  const origin = await siteOrigin();
  const urgencyLabel = CALLOUT_URGENCY_LABELS[callout.urgency];

  for (const row of recipientRows ?? []) {
    const person = byProfile.get(row.profile_id as string);
    if (!person || row.response_status !== "pending") continue;
    summary.recipients += 1;

    const link = `${origin}${calloutRespondPath(row.respond_token as string)}`;
    const smsBody = `[${urgencyLabel}] ${callout.title}${callout.message ? ` — ${callout.message}` : ""}\nRespond: ${link}`;
    const context = {
      clientId,
      calloutId,
      recipientId: row.id as string,
      profileId: person.id,
    };

    const channel = person.preferred_contact_channel ?? "sms";
    const wantsSms = channel === "sms" || channel === "both";
    const canSms = wantsSms && Boolean(person.sms_consent) && Boolean(person.phone);
    let wantsEmail = channel === "email" || channel === "both" || (wantsSms && !canSms);

    if (canSms) {
      const result = await sendSms(person.phone, smsBody.slice(0, 600), context);
      summary.sms[result.status] += 1;
      if (result.status !== "sent") wantsEmail = true;
    }
    if (wantsEmail) {
      const result = await sendEmail(
        person.email,
        `[${urgencyLabel}] Callout: ${callout.title}`,
        `${callout.title}\n\n${callout.message}\n\nRespond (responding with ETA, acknowledged, or unavailable):\n${link}`,
        context
      );
      summary.email[result.status] += 1;
    }
  }

  revalidateCallouts(calloutId);
  return summary;
}

export async function closeCallout(calloutId: string, options?: { cancel?: boolean }) {
  const profile = await assertManageCallouts();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("callouts")
    .update({
      status: options?.cancel ? "cancelled" : "closed",
      closed_at: new Date().toISOString(),
      closed_by: profile.id,
    })
    .eq("id", calloutId);
  if (error) throw new Error(supabaseErrorMessage(error));

  const { error: noResponseError } = await supabase
    .from("callout_recipients")
    .update({ response_status: "no_response" })
    .eq("callout_id", calloutId)
    .eq("response_status", "pending");
  if (noResponseError) throw new Error(supabaseErrorMessage(noResponseError));

  revalidateCallouts(calloutId);
}

export async function reopenCallout(calloutId: string) {
  await assertManageCallouts();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("callouts")
    .update({ status: "open", closed_at: null, closed_by: null })
    .eq("id", calloutId);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidateCallouts(calloutId);
}

/** Link (or create) an incident and copy responding/acknowledged members onto its roster. */
export async function promoteToIncident(input: {
  calloutId: string;
  incidentId?: string | null;
  missionKind?: string | null;
}): Promise<{ incidentId: string; added: number }> {
  const profile = await assertManageCallouts();
  const supabase = await createSupabaseServerClient();

  let incidentId = input.incidentId?.trim() || null;
  if (!incidentId) {
    const { data: callout, error: calloutError } = await supabase
      .from("callouts")
      .select("title, message")
      .eq("id", input.calloutId)
      .maybeSingle();
    if (calloutError) throw new Error(supabaseErrorMessage(calloutError));
    if (!callout) throw new Error("Callout not found.");

    const map = clientMapDefaults(await loadCurrentClient());
    const missionKind = isMissionKind(input.missionKind) ? input.missionKind : null;
    const { data: incident, error: incidentError } = await supabase
      .from("incidents")
      .insert({
        name: callout.title,
        incident_type: "other",
        mission_kind: missionKind,
        subject_summary: callout.message ?? "",
        map_center_lng: map?.center[0] ?? DEFAULT_MAP_CENTER.lng,
        map_center_lat: map?.center[1] ?? DEFAULT_MAP_CENTER.lat,
        map_zoom: map?.zoom ?? DEFAULT_MAP_ZOOM,
        created_by: profile.id,
        status: "active",
      })
      .select("id")
      .single();
    if (incidentError) throw new Error(supabaseErrorMessage(incidentError));
    incidentId = incident.id as string;
  }

  const { data: added, error } = await supabase.rpc("promote_callout_to_incident", {
    p_callout_id: input.calloutId,
    p_incident_id: incidentId,
  });
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidateCallouts(input.calloutId);
  revalidatePath("/incidents");
  revalidatePath(`/incidents/${incidentId}`);
  return { incidentId, added: Number(added ?? 0) };
}

/** Signed-in member responding from the board (same choices as the SMS link). */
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
  revalidateCallouts(input.calloutId);
}
