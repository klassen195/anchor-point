import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

/** Crockford Base32 — no I/L/O/U to reduce hand-entry mistakes. */
const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function sha256Key(material: string): Buffer {
  return createHash("sha256").update(material).digest();
}

/**
 * Prefer a dedicated secret so rotating the Supabase service role does not
 * break Show URL. Fall back to the service role for local/dev and migration.
 */
function encryptionKeys(): Buffer[] {
  const preferred = process.env.STATION_SUPPLY_TOKEN_SECRET?.trim() || "";
  const fallback = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  const keys: Buffer[] = [];
  const seen = new Set<string>();
  for (const material of [preferred, fallback]) {
    if (!material) continue;
    const key = sha256Key(material);
    const id = key.toString("hex");
    if (seen.has(id)) continue;
    seen.add(id);
    keys.push(key);
  }
  if (keys.length === 0) {
    throw new Error(
      "Set STATION_SUPPLY_TOKEN_SECRET (or SUPABASE_SERVICE_ROLE_KEY) to encrypt station supply tablet tokens."
    );
  }
  return keys;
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

/**
 * Internal catalog barcode for items without a manufacturer UPC.
 * 12 digits, prefix `20` (in-store / internal numbering) so USB scanners accept it as Code 128 / UPC-like.
 */
export function createSupplyItemBarcode(): string {
  const bytes = randomBytes(6);
  let value = BigInt(0);
  for (const byte of bytes) value = (value << BigInt(8)) | BigInt(byte);
  const digits = (value % BigInt(10_000_000_000)).toString().padStart(10, "0");
  return `20${digits}`;
}

/** 12 Crockford chars (~60 bits), grouped as XXXX-XXXX-XXXX for hand entry. */
export function createDeviceToken(): string {
  const bytes = randomBytes(8); // 64 bits → 13 chars; take 12 for tidy groups
  // Use BigInt() (not `n` literals) so typecheck works with tsconfig target ES2017.
  let value = BigInt(0);
  for (const byte of bytes) value = (value << BigInt(8)) | BigInt(byte);
  // Use top 60 bits (12 × 5)
  value >>= BigInt(4);
  let out = "";
  for (let i = 0; i < 12; i++) {
    out = CROCKFORD[Number(value & BigInt(31))] + out;
    value >>= BigInt(5);
  }
  return `${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

/** Encrypt a kiosk device token for recoverable admin reveal. Returns `v1:<iv>:<tag>:<ciphertext>`. */
export function encryptDeviceToken(plain: string): string {
  const key = encryptionKeys()[0]!;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptDeviceToken(payload: string): string {
  const [version, ivHex, tagHex, dataHex] = payload.split(":");
  if (version !== "v1" || !ivHex || !tagHex || !dataHex) {
    throw new Error("Stored tablet token is invalid. Rotate the URL once to re-enable Show URL.");
  }
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const data = Buffer.from(dataHex, "hex");
  let lastError: unknown;
  for (const key of encryptionKeys()) {
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
    } catch (err) {
      lastError = err;
    }
  }
  if (lastError instanceof Error) {
    throw new Error("Stored tablet token is invalid. Rotate the URL once to re-enable Show URL.");
  }
  throw new Error("Stored tablet token is invalid. Rotate the URL once to re-enable Show URL.");
}

export function stationSupplyKioskPath(token: string): string {
  return `/s/${token}`;
}
