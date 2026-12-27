import { adminConfigured, readEnv } from "./env.ts";
import { randomId, signPayload, safeEqualString, verifySignedPayload } from "./crypto.ts";
import { cookieValue, requestIsHttps, serializeCookie } from "./validate.ts";

export const ADMIN_COOKIE = "kol_admin_session";
const SESSION_TTL_SEC = 60 * 60 * 8;

export type AdminGate =
  | { ok: true }
  | { ok: false; status: 401 | 503; error: string };

export function adminUnavailableResponse(): Response {
  return Response.json(
    { error: "Admin review is unavailable until REPORT_ADMIN_PASSWORD and REPORT_ADMIN_SESSION_SECRET are configured." },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

export function requireAdminConfigured(): AdminGate {
  if (!adminConfigured()) {
    return {
      ok: false,
      status: 503,
      error: "Admin review is unavailable until REPORT_ADMIN_PASSWORD and REPORT_ADMIN_SESSION_SECRET are configured.",
    };
  }
  return { ok: true };
}

export function issueAdminSession(): { cookie: string; secure: boolean } {
  const secret = readEnv("REPORT_ADMIN_SESSION_SECRET");
  if (!secret) throw new Error("Admin session secret is not configured");
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  const payload = `v1.${exp}.${randomId(12)}`;
  const token = signPayload(secret, payload);
  return { cookie: token, secure: true };
}

export function adminSessionCookie(request: Request, token: string | null): string {
  return serializeCookie(ADMIN_COOKIE, token ?? "", {
    maxAge: token ? SESSION_TTL_SEC : 0,
    httpOnly: true,
    secure: requestIsHttps(request),
  });
}

export function readAdminSession(request: Request): boolean {
  if (!adminConfigured()) return false;
  const secret = readEnv("REPORT_ADMIN_SESSION_SECRET");
  if (!secret) return false;
  const token = cookieValue(request, ADMIN_COOKIE);
  if (!token) return false;
  const payload = verifySignedPayload(secret, token);
  if (!payload) return false;
  const [version, expRaw] = payload.split(".");
  if (version !== "v1") return false;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return false;
  return true;
}

export function requireAdmin(request: Request): AdminGate {
  const configured = requireAdminConfigured();
  if (!configured.ok) return configured;
  if (!readAdminSession(request)) {
    return { ok: false, status: 401, error: "Sign in required." };
  }
  return { ok: true };
}

export function verifyAdminPassword(password: string): boolean {
  if (!adminConfigured()) return false;
  const expected = readEnv("REPORT_ADMIN_PASSWORD");
  const secret = readEnv("REPORT_ADMIN_SESSION_SECRET");
  if (!expected || !secret) return false;
  return safeEqualString(secret, password, expected);
}

export function adminGateResponse(gate: AdminGate): Response | null {
  if (gate.ok) return null;
  return Response.json({ error: gate.error }, { status: gate.status, headers: { "Cache-Control": "no-store" } });
}
