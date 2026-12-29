import { adminConfigured } from "@/lib/reports/env";
import { readAdminSession } from "@/lib/reports/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return Response.json(
    {
      configured: adminConfigured(),
      authenticated: readAdminSession(request),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
