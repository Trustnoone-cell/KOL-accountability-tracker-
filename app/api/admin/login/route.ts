import {
  adminGateResponse,
  adminSessionCookie,
  issueAdminSession,
  requireAdminConfigured,
  verifyAdminPassword,
} from "@/lib/reports/auth";
import { checkLoginRateLimit, ipFingerprint, recordLoginAttempt } from "@/lib/reports/spam";
import { getReportStore } from "@/lib/reports/store";
import { clientIp, requestOriginAllowed } from "@/lib/reports/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const configured = requireAdminConfigured();
  const blocked = adminGateResponse(configured);
  if (blocked) return blocked;
  if (!requestOriginAllowed(request)) {
    return Response.json({ error: "Sign in from this site." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const store = getReportStore();
  const ipHash = ipFingerprint(clientIp(request)) ?? "unconfigured";
  const rateError = await checkLoginRateLimit(store, ipHash);
  if (rateError) {
    return Response.json({ error: rateError }, { status: 429, headers: { "Cache-Control": "no-store" } });
  }

  let password = "";
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = (await request.json()) as { password?: string };
    password = String(body.password ?? "");
  } else {
    const form = await request.formData();
    password = String(form.get("password") ?? "");
  }

  await recordLoginAttempt(store, ipHash);
  if (!verifyAdminPassword(password)) {
    return Response.json({ error: "Sign-in failed." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const session = issueAdminSession();
  return Response.json(
    { ok: true },
    {
      headers: {
        "Cache-Control": "no-store",
        "Set-Cookie": adminSessionCookie(request, session.cookie),
      },
    },
  );
}
