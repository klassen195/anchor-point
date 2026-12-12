import { NextResponse } from "next/server";
import { loadCalloutRespondByToken, submitCalloutResponseByToken } from "@/lib/callout-respond";
import { clientIpFromHeaders, consumeRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

function gate(request: Request, kind: "read" | "write") {
  const ip = clientIpFromHeaders(request.headers);
  return kind === "read"
    ? consumeRateLimit(`callout-respond:read:${ip}`, 60, 60_000)
    : consumeRateLimit(`callout-respond:write:${ip}`, 20, 60_000);
}

function rateLimited(retryAfterSec: number) {
  return NextResponse.json(
    { error: "Too many requests. Try again shortly." },
    { status: 429, headers: { ...NO_STORE, "Retry-After": String(retryAfterSec) } }
  );
}

export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  const limit = gate(request, "read");
  if (!limit.ok) return rateLimited(limit.retryAfterSec);

  const { token } = await context.params;
  const payload = await loadCalloutRespondByToken(token);
  if (!payload) return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_STORE });
  return NextResponse.json(payload, { headers: NO_STORE });
}

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const limit = gate(request, "write");
  if (!limit.ok) return rateLimited(limit.retryAfterSec);

  const { token } = await context.params;
  try {
    const body = (await request.json()) as { status?: string; etaMinutes?: number | string | null; note?: string };
    const payload = await submitCalloutResponseByToken({
      token,
      status: String(body.status ?? ""),
      etaMinutes: body.etaMinutes ?? null,
      note: body.note ?? "",
    });
    return NextResponse.json(payload, { headers: NO_STORE });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save response";
    const status = message.includes("not found") ? 404 : message.includes("expired") || message.includes("no longer open") ? 410 : 400;
    return NextResponse.json({ error: message }, { status, headers: NO_STORE });
  }
}
