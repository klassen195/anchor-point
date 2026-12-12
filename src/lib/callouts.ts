import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CALLOUT_RECIPIENT_WITH_PROFILE_SELECT,
  CALLOUT_SELECT,
  MESSAGE_DELIVERY_SELECT,
  type Callout,
  type CalloutRecipient,
  type MessageDelivery,
} from "@/lib/callouts-types";
import { isDeployable, type MemberAvailability } from "@/lib/member-status";

export async function listCallouts(supabase: SupabaseClient): Promise<Callout[]> {
  const { data, error } = await supabase
    .from("callouts")
    .select(CALLOUT_SELECT)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as Callout[];
}

export async function loadCalloutBoard(supabase: SupabaseClient, calloutId: string) {
  const { data: callout, error } = await supabase
    .from("callouts")
    .select(CALLOUT_SELECT)
    .eq("id", calloutId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!callout) return null;

  const [recipients, deliveries] = await Promise.all([
    supabase
      .from("callout_recipients")
      .select(CALLOUT_RECIPIENT_WITH_PROFILE_SELECT)
      .eq("callout_id", calloutId)
      .order("responded_at", { ascending: false, nullsFirst: false }),
    supabase
      .from("message_deliveries")
      .select(MESSAGE_DELIVERY_SELECT)
      .eq("callout_id", calloutId)
      .order("created_at", { ascending: false }),
  ]);
  if (recipients.error) throw new Error(recipients.error.message);

  return {
    callout: callout as Callout,
    recipients: (recipients.data ?? []) as unknown as CalloutRecipient[],
    // Deliveries are only visible to managers (RLS); others see an empty list.
    deliveries: (deliveries.data ?? []) as MessageDelivery[],
  };
}

type EligibleProfile = MemberAvailability & {
  id: string;
  email: string | null;
  phone: string | null;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  sms_consent: boolean | null;
  preferred_contact_channel: string | null;
};

/** Profiles matching a callout's team / qualification / deployability filters. */
export async function resolveCalloutRecipients(
  supabase: SupabaseClient,
  filters: Pick<
    Callout,
    "filter_team_ids" | "filter_qualification_ids" | "filter_deployable_only" | "exclude_away"
  >
): Promise<EligibleProfile[]> {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, email, phone, first_name, last_name, display_name, is_active, member_status, do_not_page, away_until, sms_consent, preferred_contact_channel"
    )
    .eq("is_active", true);
  if (error) throw new Error(error.message);
  let rows = (data ?? []) as EligibleProfile[];

  if (filters.filter_team_ids.length > 0) {
    const { data: memberships, error: membershipError } = await supabase
      .from("team_memberships")
      .select("profile_id")
      .in("team_id", filters.filter_team_ids);
    if (membershipError) throw new Error(membershipError.message);
    const ids = new Set((memberships ?? []).map((row) => row.profile_id as string));
    rows = rows.filter((row) => ids.has(row.id));
  }

  if (filters.filter_qualification_ids.length > 0) {
    const { data: quals, error: qualError } = await supabase
      .from("personnel_qualifications")
      .select("profile_id")
      .in("qualification_id", filters.filter_qualification_ids);
    if (qualError) throw new Error(qualError.message);
    const ids = new Set((quals ?? []).map((row) => row.profile_id as string));
    rows = rows.filter((row) => ids.has(row.id));
  }

  const now = new Date();
  if (filters.filter_deployable_only) {
    rows = rows.filter((row) =>
      isDeployable(filters.exclude_away ? row : { ...row, away_until: null }, now)
    );
  } else {
    rows = rows.filter((row) => !row.do_not_page);
    if (filters.exclude_away) {
      rows = rows.filter((row) => isDeployable({ ...row, member_status: "active" }, now));
    }
  }

  return rows;
}
