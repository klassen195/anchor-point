import { createHash, randomBytes } from "crypto";

export function hashDeviceToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createDeviceToken(): string {
  return randomBytes(32).toString("base64url");
}
