import { clientIpFromHeaders, consumeRateLimit } from "@/lib/rate-limit";

const WINDOW_MS = 60_000;
/** Shared station NAT: allow polling + light browsing. */
const IP_REQUEST_LIMIT = 120;
/** Cap unknown-token probing from one IP. */
const IP_MISS_LIMIT = 30;
/** Cap mutations (scans / qty edits) per public IP. */
const IP_WRITE_LIMIT = 90;

export type KioskRateLimitResult =
  | { ok: true; ip: string }
  | { ok: false; ip: string; retryAfterSec: number; reason: "ip" | "miss" | "write" };

function ipFrom(headerSource: { get(name: string): string | null }) {
  return clientIpFromHeaders(headerSource);
}

/** Call at the start of every public kiosk request (page or API). */
export function allowStationSupplyKioskRequest(headerSource: {
  get(name: string): string | null;
}): KioskRateLimitResult {
  const ip = ipFrom(headerSource);
  const result = consumeRateLimit(`station-supplies-kiosk:ip:${ip}`, IP_REQUEST_LIMIT, WINDOW_MS);
  if (!result.ok) {
    return { ok: false, ip, retryAfterSec: result.retryAfterSec, reason: "ip" };
  }
  return { ok: true, ip };
}

/** Call when a token does not resolve to an active device. */
export function allowStationSupplyKioskMiss(ip: string): KioskRateLimitResult {
  const result = consumeRateLimit(`station-supplies-kiosk:miss:${ip}`, IP_MISS_LIMIT, WINDOW_MS);
  if (!result.ok) {
    return { ok: false, ip, retryAfterSec: result.retryAfterSec, reason: "miss" };
  }
  return { ok: true, ip };
}

/** Call before applying a kiosk write (add / set quantity). */
export function allowStationSupplyKioskWrite(ip: string): KioskRateLimitResult {
  const result = consumeRateLimit(`station-supplies-kiosk:write:${ip}`, IP_WRITE_LIMIT, WINDOW_MS);
  if (!result.ok) {
    return { ok: false, ip, retryAfterSec: result.retryAfterSec, reason: "write" };
  }
  return { ok: true, ip };
}
