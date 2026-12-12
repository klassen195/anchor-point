export const MEMBER_STATUSES = [
  "applicant",
  "probationary",
  "active",
  "inactive",
  "support",
] as const;

export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const MEMBER_STATUS_LABELS: Record<MemberStatus, string> = {
  applicant: "Applicant",
  probationary: "Probationary",
  active: "Active",
  inactive: "Inactive",
  support: "Support",
};

export const CONTACT_CHANNELS = ["sms", "email", "both", "none"] as const;

export type ContactChannel = (typeof CONTACT_CHANNELS)[number];

export const CONTACT_CHANNEL_LABELS: Record<ContactChannel, string> = {
  sms: "Text (SMS)",
  email: "Email",
  both: "Text and email",
  none: "Do not contact",
};

export function isMemberStatus(value: string | null | undefined): value is MemberStatus {
  return Boolean(value && (MEMBER_STATUSES as readonly string[]).includes(value));
}

export function isContactChannel(value: string | null | undefined): value is ContactChannel {
  return Boolean(value && (CONTACT_CHANNELS as readonly string[]).includes(value));
}

export function memberStatusLabel(value: string | null | undefined) {
  return isMemberStatus(value) ? MEMBER_STATUS_LABELS[value] : "—";
}

export type MemberAvailability = {
  member_status?: string | null;
  do_not_page?: boolean | null;
  away_until?: string | null;
  is_active?: boolean | null;
};

export const MEMBER_AVAILABILITY_COLUMNS =
  "member_status, do_not_page, sms_consent, sms_consent_at, preferred_contact_channel, away_until, away_note";

export function isAway(profile: Pick<MemberAvailability, "away_until">, now = new Date()) {
  if (!profile.away_until) return false;
  const until = new Date(profile.away_until);
  return !Number.isNaN(until.getTime()) && until > now;
}

/** Can be paged for callouts: active/probationary, not do-not-page, not marked away. */
export function isDeployable(profile: MemberAvailability, now = new Date()) {
  if (profile.is_active === false) return false;
  const status = profile.member_status ?? "active";
  if (status !== "active" && status !== "probationary") return false;
  if (profile.do_not_page) return false;
  return !isAway(profile, now);
}
