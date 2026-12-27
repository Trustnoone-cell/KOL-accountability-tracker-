import { submitWalletReport } from "@/lib/reports/submit";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(
    { error: "Reports are private." },
    { status: 405, headers: { "Cache-Control": "no-store", Allow: "POST" } },
  );
}

export async function POST(request: Request) {
  const result = await submitWalletReport(request);
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (result.setCookie) headers.append("Set-Cookie", result.setCookie);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status, headers });
  }
  return Response.json(
    {
      ok: true,
      message: "Report received. It is stored privately for owner review and is not published on this site.",
    },
    { headers },
  );
}
