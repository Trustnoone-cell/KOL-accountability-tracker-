import { readEnv } from "./env.ts";
import { hmacHex, randomId, signPayload, verifySignedPayload } from "./crypto.ts";
import type { ReportStore } from "./store.ts";
import { cookieValue, requestIsHttps, serializeCookie } from "./validate.ts";

export const REPORTER_COOKIE = "kol_reporter";
const CHALLENGE_MIN_AGE_MS = 4000;
const CHALLENGE_MAX_AGE_MS = 2 * 60 * 60 * 1000;
const HOUR_LIMIT = 5;
const DAY_LIMIT = 12;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LIMIT = 5;

export function fingerprintSecret(): string | null {
  const secret = readEnv("REPORT_FINGERPRINT_SECRET");
  if (!secret || secret.length < 32) return null;
  return secret;
}

export function issueChallenge(): string | null {
  const secret = fingerprintSecret();
  if (!secret) return null;
  const payload = `c1.${Date.now()}.${randomId(8)}`;
  return signPayload(secret, payload);
}

export function verifyChallenge(token: string): boolean {
  const secret = fingerprintSecret();
  if (!secret) return false;
  const payload = verifySignedPayload(secret, token);
  if (!payload) return false;
  const [version, issuedRaw] = payload.split(".");
  if (version !== "c1") return false;
  const issued = Number(issuedRaw);
  if (!Number.isFinite(issued)) return false;
  const age = Date.now() - issued;
  return age >= CHALLENGE_MIN_AGE_MS && age <= CHALLENGE_MAX_AGE_MS;
}

export function reporterCookieHeader(request: Request, existing: string | null): { id: string; header?: string } {
  if (existing && /^[a-f0-9]{32}$/.test(existing)) return { id: existing };
  const id = randomId(16);
  return {
    id,
    header: serializeCookie(REPORTER_COOKIE, id, {
      maxAge: 60 * 60 * 24 * 365,
      httpOnly: true,
      secure: requestIsHttps(request),
    }),
  };
}

export function readReporterId(request: Request): string | null {
  return cookieValue(request, REPORTER_COOKIE);
}

export function reporterFingerprint(ip: string, reporterId: string): string | null {
  const secret = fingerprintSecret();
  if (!secret) return null;
  return hmacHex(secret, `${ip}|${reporterId}`);
}

export function ipFingerprint(ip: string): string | null {
  const secret = fingerprintSecret();
  if (!secret) return null;
  return hmacHex(secret, `ip|${ip}`);
}

export function signerFingerprint(signer: string): string | null {
  const secret = fingerprintSecret();
  if (!secret) return null;
  return hmacHex(secret, `signer|${signer}`);
}

async function recentCount(store: ReportStore, prefix: string, since: number): Promise<number> {
  const keys = await store.list(prefix);
  let count = 0;
  for (const key of keys) {
    const stamp = Number(key.slice(prefix.length).split("-")[0]);
    if (Number.isFinite(stamp) && stamp >= since) count += 1;
  }
  return count;
}

export async function checkSubmitRateLimit(store: ReportStore, ipHash: string): Promise<string | null> {
  const now = Date.now();
  const hour = await recentCount(store, `rate/submit/${ipHash}/`, now - 60 * 60 * 1000);
  if (hour >= HOUR_LIMIT) return "Too many reports from this network. Try again later.";
  const day = await recentCount(store, `rate/submit/${ipHash}/`, now - 24 * 60 * 60 * 1000);
  if (day >= DAY_LIMIT) return "Daily report limit reached for this network. Try again tomorrow.";
  return null;
}

export async function recordSubmitRateLimit(store: ReportStore, ipHash: string): Promise<void> {
  const key = `rate/submit/${ipHash}/${Date.now()}-${randomId(4)}`;
  await store.setJSON(key, { at: Date.now() });
}

export async function checkLoginRateLimit(store: ReportStore, ipHash: string): Promise<string | null> {
  const count = await recentCount(store, `rate/login/${ipHash}/`, Date.now() - LOGIN_WINDOW_MS);
  if (count >= LOGIN_LIMIT) return "Too many sign-in attempts. Try again later.";
  return null;
}

export async function recordLoginAttempt(store: ReportStore, ipHash: string): Promise<void> {
  const key = `rate/login/${ipHash}/${Date.now()}-${randomId(4)}`;
  await store.setJSON(key, { at: Date.now() });
}
