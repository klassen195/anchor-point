import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

/** Crockford Base32 — no I/L/O/U to reduce hand-entry mistakes. */
const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function encryptionKey(): Buffer {
  const material = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  if (!material) {
    throw new Error(
      "Set SUPABASE_SERVICE_ROLE_KEY to encrypt station supply tablet tokens."
    );
  }
  return createHash("sha256").update(material).digest();
}

export function hashDeviceToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Uppercase and strip hyphens/noise so hand-typed variants match the stored hash.
 * Leaves legacy base64url tokens unchanged when they contain `_` / `-` mixed case —
 * callers should try the raw trimmed token first for those.
 */
export function normalizeDeviceToken(token: string): string {
  const upper = token.trim().toUpperCase();
  // Map common confusables to Crockford equivalents.
  const mapped = upper
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1")
    .replace(/U/g, "V");
  return mapped.replace(/[^0-9A-HJKMNP-TV-Z]/g, "");
}

/** 12 Crockford chars (~60 bits), grouped as XXXX-XXXX-XXXX for hand entry. */
export function createDeviceToken(): string {
  const bytes = randomBytes(8); // 64 bits → 13 chars; take 12 for tidy groups
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  // Use top 60 bits (12 × 5)
  value >>= 4n;
  let out = "";
  for (let i = 0; i < 12; i++) {
    out = CROCKFORD[Number(value & 31n)] + out;
    value >>= 5n;
  }
  return `${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

/** Encrypt a kiosk device token for recoverable admin reveal. Returns `v1:<iv>:<tag>:<ciphertext>`. */
export function encryptDeviceToken(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptDeviceToken(payload: string): string {
  const [version, ivHex, tagHex, dataHex] = payload.split(":");
  if (version !== "v1" || !ivHex || !tagHex || !dataHex) {
    throw new Error("Stored tablet token is invalid. Rotate the URL once to re-enable Show URL.");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}

export function stationSupplyKioskPath(token: string): string {
  return `/s/${token}`;
}
