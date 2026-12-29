import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export function hmacHex(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function hmacBuffer(secret: string, value: string): Buffer {
  return createHmac("sha256", secret).update(value).digest();
}

export function safeEqualString(secret: string, left: string, right: string): boolean {
  const a = hmacBuffer(secret, left);
  const b = hmacBuffer(secret, right);
  return timingSafeEqual(a, b);
}

export function randomId(bytes = 16): string {
  return randomBytes(bytes).toString("hex");
}

export function signPayload(secret: string, payload: string): string {
  return `${payload}.${hmacHex(secret, payload)}`;
}

export function verifySignedPayload(secret: string, token: string): string | null {
  const split = token.lastIndexOf(".");
  if (split <= 0) return null;
  const payload = token.slice(0, split);
  const signature = token.slice(split + 1);
  const expected = hmacHex(secret, payload);
  if (signature.length !== expected.length) return null;
  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return payload;
}
