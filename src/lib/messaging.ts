import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { phoneDigits } from "@/lib/phone";

export type MessageChannel = "sms" | "email";
export type MessageStatus = "sent" | "failed" | "skipped";

export type MessageResult = {
  channel: MessageChannel;
  status: MessageStatus;
  provider: "twilio" | "resend" | "none";
  providerMessageId: string | null;
  error: string | null;
};

export type DeliveryContext = {
  clientId: string;
  purpose?: string;
  calloutId?: string | null;
  recipientId?: string | null;
  profileId?: string | null;
};

function twilioConfig() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const from = process.env.TWILIO_FROM_NUMBER?.trim();
  const messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID?.trim();
  if (!accountSid || !authToken || (!from && !messagingServiceSid)) return null;
  return { accountSid, authToken, from, messagingServiceSid };
}

function resendConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim() || "Anchor Point <notifications@anchorpoint.app>";
  if (!apiKey) return null;
  return { apiKey, from };
}

export function messagingConfigured() {
  return { sms: Boolean(twilioConfig()), email: Boolean(resendConfig()) };
}

/** E.164 for NANP numbers; null when the number is unusable. */
export function toE164(phone: string | null | undefined) {
  const raw = phone?.trim() ?? "";
  if (raw.startsWith("+") && /^\+\d{8,15}$/.test(raw.replace(/[\s()-]/g, ""))) {
    return raw.replace(/[\s()-]/g, "");
  }
  const digits = phoneDigits(raw);
  return digits.length === 10 ? `+1${digits}` : null;
}

async function recordDelivery(
  context: DeliveryContext | undefined,
  to: string,
  body: string,
  result: MessageResult
) {
  if (!context?.clientId) return;
  try {
    const admin = createSupabaseServiceClient();
    await admin.from("message_deliveries").insert({
      client_id: context.clientId,
      channel: result.channel,
      purpose: context.purpose ?? "callout",
      callout_id: context.calloutId ?? null,
      recipient_id: context.recipientId ?? null,
      profile_id: context.profileId ?? null,
      to_address: to,
      status: result.status,
      provider: result.provider,
      provider_message_id: result.providerMessageId,
      error_message: result.error ?? "",
      body_preview: body.slice(0, 280),
    });
  } catch (err) {
    console.error("[messaging] failed to record delivery", err);
  }
}

export async function sendSms(
  to: string | null | undefined,
  body: string,
  context?: DeliveryContext
): Promise<MessageResult> {
  const e164 = toE164(to);
  const config = twilioConfig();
  let result: MessageResult;

  if (!e164) {
    result = { channel: "sms", status: "failed", provider: "none", providerMessageId: null, error: "Missing or invalid phone number." };
  } else if (!config) {
    console.info(`[messaging] SMS skipped (Twilio not configured) to ${e164}: ${body.slice(0, 80)}`);
    result = { channel: "sms", status: "skipped", provider: "none", providerMessageId: null, error: "Twilio not configured." };
  } else {
    try {
      const params = new URLSearchParams({ To: e164, Body: body });
      if (config.messagingServiceSid) params.set("MessagingServiceSid", config.messagingServiceSid);
      else if (config.from) params.set("From", config.from);
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${Buffer.from(`${config.accountSid}:${config.authToken}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: params,
        }
      );
      const json = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
      result = res.ok
        ? { channel: "sms", status: "sent", provider: "twilio", providerMessageId: json.sid ?? null, error: null }
        : { channel: "sms", status: "failed", provider: "twilio", providerMessageId: null, error: json.message ?? `Twilio HTTP ${res.status}` };
    } catch (err) {
      result = { channel: "sms", status: "failed", provider: "twilio", providerMessageId: null, error: err instanceof Error ? err.message : "Twilio request failed" };
    }
  }

  await recordDelivery(context, e164 ?? to ?? "", body, result);
  return result;
}

export async function sendEmail(
  to: string | null | undefined,
  subject: string,
  text: string,
  context?: DeliveryContext
): Promise<MessageResult> {
  const address = to?.trim() ?? "";
  const config = resendConfig();
  let result: MessageResult;

  if (!address || !address.includes("@")) {
    result = { channel: "email", status: "failed", provider: "none", providerMessageId: null, error: "Missing email address." };
  } else if (!config) {
    console.info(`[messaging] Email skipped (Resend not configured) to ${address}: ${subject}`);
    result = { channel: "email", status: "skipped", provider: "none", providerMessageId: null, error: "Resend not configured." };
  } else {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from: config.from, to: [address], subject, text }),
      });
      const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      result = res.ok
        ? { channel: "email", status: "sent", provider: "resend", providerMessageId: json.id ?? null, error: null }
        : { channel: "email", status: "failed", provider: "resend", providerMessageId: null, error: json.message ?? `Resend HTTP ${res.status}` };
    } catch (err) {
      result = { channel: "email", status: "failed", provider: "resend", providerMessageId: null, error: err instanceof Error ? err.message : "Resend request failed" };
    }
  }

  await recordDelivery(context, address, `${subject}\n\n${text}`, result);
  return result;
}
