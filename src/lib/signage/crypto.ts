import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

function encryptionKey(): Buffer {
  const material =
    process.env.SIGNAGE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "";
  if (!material) {
    throw new Error(
      "Set SIGNAGE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) to store Microsoft Graph secrets."
    );
  }
  return createHash("sha256").update(material).digest();
}

/** Encrypt a Graph client secret for storage. Returns `v1:<iv>:<tag>:<ciphertext>` hex parts. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSecret(payload: string): string {
  const [version, ivHex, tagHex, dataHex] = payload.split(":");
  if (version !== "v1" || !ivHex || !tagHex || !dataHex) {
    throw new Error("Stored Microsoft Graph secret is invalid. Re-enter the client secret.");
  }
  try {
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error(
      "Could not decrypt the Microsoft Graph client secret. The encryption key may have changed — re-enter the client secret on this environment and save again."
    );
  }
}

export function hashDisplayToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createDisplayToken(): string {
  return randomBytes(32).toString("base64url");
}
