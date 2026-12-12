import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import {
  isMemberResponseChoice,
  type CalloutResponseStatus,
  type CalloutStatus,
  type CalloutUrgency,
} from "@/lib/callouts-types";

const TOKEN_PATTERN = /^[a-f0-9]{32,128}$/i;

export type CalloutRespondPayload = {
  recipientId: string;
  memberName: string;
  responseStatus: CalloutResponseStatus;
  etaMinutes: number | null;
  responseNote: string;
  respondedAt: string | null;
  expired: boolean;
  callout: {
    title: string;
    message: string;
    urgency: CalloutUrgency;
    status: CalloutStatus;
    createdAt: string;
    agencyName: string;
  };
};

type RecipientRow = {
  id: string;
  client_id: string;
  callout_id: string;
  response_status: CalloutResponseStatus;
  eta_minutes: number | null;
  response_note: string;
  responded_at: string | null;
  respond_token_expires_at: string;
  profile: { display_name: string | null; first_name: string | null; last_name: string | null } | null;
  callout: {
    title: string;
    message: string;
    urgency: CalloutUrgency;
    status: CalloutStatus;
    created_at: string;
    client: { name: string; agency_display_name: string | null } | null;
  } | null;
};

const RECIPIENT_BY_TOKEN_SELECT =
  "id, client_id, callout_id, response_status, eta_minutes, response_note, responded_at, respond_token_expires_at, profile:profiles!profile_id(display_name, first_name, last_name), callout:callouts!callout_id(title, message, urgency, status, created_at, client:clients!client_id(name, agency_display_name))";

async function loadRecipientByToken(token: string): Promise<RecipientRow | null> {
  if (!TOKEN_PATTERN.test(token)) return null;
  const admin = createSupabaseServiceClient();
  const { data, error } = await admin
    .from("callout_recipients")
    .select(RECIPIENT_BY_TOKEN_SELECT)
    .eq("respond_token", token)
    .maybeSingle();
  if (error || !data) return null;
  return data as unknown as RecipientRow;
}

function toPayload(row: RecipientRow): CalloutRespondPayload {
  const name =
    [row.profile?.first_name?.trim(), row.profile?.last_name?.trim()].filter(Boolean).join(" ") ||
    row.profile?.display_name?.trim() ||
    "Member";
  return {
    recipientId: row.id,
    memberName: name,
    responseStatus: row.response_status,
    etaMinutes: row.eta_minutes,
    responseNote: row.response_note,
    respondedAt: row.responded_at,
    expired: new Date(row.respond_token_expires_at) <= new Date(),
    callout: {
      title: row.callout?.title ?? "Callout",
      message: row.callout?.message ?? "",
      urgency: row.callout?.urgency ?? "routine",
      status: row.callout?.status ?? "closed",
      createdAt: row.callout?.created_at ?? "",
      agencyName:
        row.callout?.client?.agency_display_name?.trim() || row.callout?.client?.name || "",
    },
  };
}

export async function loadCalloutRespondByToken(token: string) {
  const row = await loadRecipientByToken(token);
  return row ? toPayload(row) : null;
}

export async function submitCalloutResponseByToken(input: {
  token: string;
  status: string;
  etaMinutes?: number | string | null;
  note?: string | null;
}): Promise<CalloutRespondPayload> {
  const row = await loadRecipientByToken(input.token);
  if (!row) throw new Error("Callout link not found.");
  const payload = toPayload(row);
  if (payload.expired) throw new Error("This callout link has expired.");
  if (payload.callout.status !== "open") throw new Error("This callout is no longer open.");
  if (!isMemberResponseChoice(input.status)) throw new Error("Choose a response.");

  let eta: number | null = null;
  if (input.status === "responding" && input.etaMinutes != null && input.etaMinutes !== "") {
    const n = Math.round(Number(input.etaMinutes));
    if (!Number.isFinite(n) || n < 0 || n > 24 * 60) throw new Error("ETA must be 0–1440 minutes.");
    eta = n;
  }

  const admin = createSupabaseServiceClient();
  const { error } = await admin
    .from("callout_recipients")
    .update({
      response_status: input.status,
      eta_minutes: eta,
      response_note: (input.note ?? "").trim().slice(0, 500),
      responded_at: new Date().toISOString(),
    })
    .eq("id", row.id)
    .eq("client_id", row.client_id);
  if (error) throw new Error(error.message);

  const updated = await loadRecipientByToken(input.token);
  if (!updated) throw new Error("Callout link not found.");
  return toPayload(updated);
}
