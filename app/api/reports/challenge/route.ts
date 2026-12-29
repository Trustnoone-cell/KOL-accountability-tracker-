import { reportingConfigured } from "@/lib/reports/env";
import { issueChallenge, readReporterId, reporterCookieHeader } from "@/lib/reports/spam";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!reportingConfigured()) {
    return Response.json(
      { error: "Wallet reporting is not configured yet." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  const challenge = issueChallenge();
  if (!challenge) {
    return Response.json(
      { error: "Wallet reporting is not configured yet." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  const reporter = reporterCookieHeader(request, readReporterId(request));
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (reporter.header) headers.append("Set-Cookie", reporter.header);
  return Response.json({ challenge }, { headers });
}
