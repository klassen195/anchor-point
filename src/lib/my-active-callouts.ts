import { cache } from "react";
import { getAuthContext } from "@/lib/auth";
import { currentUserHasCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type CalloutResponseStatus,
  type CalloutUrgency,
  isCalloutUrgency,
} from "@/lib/callouts-types";

export type MyActiveCallout = {
  calloutId: string;
  recipientId: string;
  title: string;
  message: string;
  urgency: CalloutUrgency;
  createdAt: string;
  responseStatus: CalloutResponseStatus;
  etaMinutes: number | null;
  respondedAt: string | null;
};

const URGENCY_RANK: Record<CalloutUrgency, number> = {
  emergency: 0,
  priority: 1,
  routine: 2,
};

function isResponseStatus(value: string | null | undefined): value is CalloutResponseStatus {
  return (
    value === "pending" ||
    value === "acknowledged" ||
    value === "responding" ||
    value === "unavailable" ||
    value === "no_response"
  );
}

/** Open callouts the signed-in member was paged on, pending first then by urgency. */
export const loadMyActiveCallouts = cache(async (): Promise<MyActiveCallout[]> => {
  const ctx = await getAuthContext();
  if (ctx.kind !== "authenticated" || ctx.mustChangePassword) return [];
  if (!(await currentUserHasCapability("access_callouts"))) return [];

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("callout_recipients")
    .select(
      "id, response_status, eta_minutes, responded_at, callout:callouts!callout_id!inner(id, title, message, urgency, status, created_at)"
    )
    .eq("profile_id", ctx.profile.id)
    .eq("callout.status", "open");

  if (error) {
    console.error("loadMyActiveCallouts", error.message);
    return [];
  }

  const rows: MyActiveCallout[] = [];
  for (const row of data ?? []) {
    const callout = Array.isArray(row.callout) ? row.callout[0] : row.callout;
    if (!callout || callout.status !== "open") continue;
    if (!isCalloutUrgency(callout.urgency) || !isResponseStatus(row.response_status)) continue;
    rows.push({
      calloutId: callout.id,
      recipientId: row.id,
      title: callout.title,
      message: callout.message ?? "",
      urgency: callout.urgency,
      createdAt: callout.created_at,
      responseStatus: row.response_status,
      etaMinutes: row.eta_minutes,
      respondedAt: row.responded_at,
    });
  }

  rows.sort((a, b) => {
    const pendingA = a.responseStatus === "pending" ? 0 : 1;
    const pendingB = b.responseStatus === "pending" ? 0 : 1;
    if (pendingA !== pendingB) return pendingA - pendingB;
    const urgency = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
    if (urgency !== 0) return urgency;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return rows;
});

export function countPendingMyCallouts(callouts: readonly MyActiveCallout[]) {
  return callouts.filter((c) => c.responseStatus === "pending").length;
}
