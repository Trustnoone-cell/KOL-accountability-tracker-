import { adminGateResponse, requireAdmin } from "@/lib/reports/auth";
import { summarizeWallets } from "@/lib/reports/review";
import { getReportStore, listReports } from "@/lib/reports/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = adminGateResponse(requireAdmin(request));
  if (blocked) return blocked;
  const reports = await listReports(getReportStore());
  return Response.json(
    { wallets: summarizeWallets(reports) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
