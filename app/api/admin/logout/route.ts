import { adminSessionCookie } from "@/lib/reports/auth";
import { requestOriginAllowed } from "@/lib/reports/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!requestOriginAllowed(request)) {
    return Response.json({ error: "Sign out from this site." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  return Response.json(
    { ok: true },
    {
      headers: {
        "Cache-Control": "no-store",
        "Set-Cookie": adminSessionCookie(request, null),
      },
    },
  );
}
