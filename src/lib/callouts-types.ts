export const CALLOUT_URGENCIES = ["routine", "priority", "emergency"] as const;
export type CalloutUrgency = (typeof CALLOUT_URGENCIES)[number];

export const CALLOUT_URGENCY_LABELS: Record<CalloutUrgency, string> = {
  routine: "Routine",
  priority: "Priority",
  emergency: "Emergency",
};

export const CALLOUT_STATUSES = ["draft", "open", "closed", "cancelled"] as const;
export type CalloutStatus = (typeof CALLOUT_STATUSES)[number];

export const CALLOUT_STATUS_LABELS: Record<CalloutStatus, string> = {
  draft: "Draft",
  open: "Open",
  closed: "Closed",
  cancelled: "Cancelled",
};

export const CALLOUT_RESPONSE_STATUSES = [
  "pending",
  "acknowledged",
  "responding",
  "unavailable",
  "no_response",
] as const;
export type CalloutResponseStatus = (typeof CALLOUT_RESPONSE_STATUSES)[number];

export const CALLOUT_RESPONSE_LABELS: Record<CalloutResponseStatus, string> = {
  pending: "Pending",
  acknowledged: "Acknowledged",
  responding: "Responding",
  unavailable: "Unavailable",
  no_response: "No response",
};

/** Statuses a member can choose from the respond page. */
export const MEMBER_RESPONSE_CHOICES = ["responding", "acknowledged", "unavailable"] as const;
export type MemberResponseChoice = (typeof MEMBER_RESPONSE_CHOICES)[number];

export function isCalloutUrgency(value: string | null | undefined): value is CalloutUrgency {
  return Boolean(value && (CALLOUT_URGENCIES as readonly string[]).includes(value));
}

export function isMemberResponseChoice(value: string | null | undefined): value is MemberResponseChoice {
  return Boolean(value && (MEMBER_RESPONSE_CHOICES as readonly string[]).includes(value));
}

export type Callout = {
  id: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  title: string;
  message: string;
  urgency: CalloutUrgency;
  status: CalloutStatus;
  filter_team_ids: string[];
  filter_qualification_ids: string[];
  filter_deployable_only: boolean;
  exclude_away: boolean;
  incident_id: string | null;
  closed_at: string | null;
  closed_by: string | null;
  mutual_aid_note: string;
};

export type CalloutRecipient = {
  id: string;
  callout_id: string;
  profile_id: string;
  response_status: CalloutResponseStatus;
  eta_minutes: number | null;
  response_note: string;
  responded_at: string | null;
  created_at: string;
  profile?: {
    id: string;
    display_name: string | null;
    first_name: string | null;
    last_name: string | null;
    email: string | null;
    phone: string | null;
  } | null;
};

export type MessageDelivery = {
  id: string;
  created_at: string;
  channel: "sms" | "email" | "push";
  recipient_id: string | null;
  profile_id: string | null;
  to_address: string;
  status: "queued" | "sent" | "delivered" | "failed" | "skipped";
  provider: string;
  error_message: string;
};

export const CALLOUT_SELECT =
  "id, created_at, updated_at, created_by, title, message, urgency, status, filter_team_ids, filter_qualification_ids, filter_deployable_only, exclude_away, incident_id, closed_at, closed_by, mutual_aid_note";

export const CALLOUT_RECIPIENT_SELECT =
  "id, callout_id, profile_id, response_status, eta_minutes, response_note, responded_at, created_at";

export const CALLOUT_RECIPIENT_WITH_PROFILE_SELECT = `${CALLOUT_RECIPIENT_SELECT}, profile:profiles!profile_id(id, display_name, first_name, last_name, email, phone)`;

export const MESSAGE_DELIVERY_SELECT =
  "id, created_at, channel, recipient_id, profile_id, to_address, status, provider, error_message";

export type CalloutResponseCounts = Record<CalloutResponseStatus, number>;

export function countCalloutResponses(
  recipients: readonly Pick<CalloutRecipient, "response_status">[]
): CalloutResponseCounts {
  const counts = Object.fromEntries(
    CALLOUT_RESPONSE_STATUSES.map((status) => [status, 0])
  ) as CalloutResponseCounts;
  for (const row of recipients) counts[row.response_status] += 1;
  return counts;
}

export function calloutRespondPath(token: string) {
  return `/callouts/respond/${token}`;
}
