import { adminGateResponse, requireAdmin } from "@/lib/reports/auth";
import { loadWalletReports, summarizeWallets } from "@/lib/reports/review";
import { getReportStore } from "@/lib/reports/store";
import { normalizeAddress } from "@/lib/reports/validate";

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/admin/wallets/[wallet]">) {
  const blocked = adminGateResponse(requireAdmin(request));
  if (blocked) return blocked;
  const { wallet: raw } = await ctx.params;
  const wallet = normalizeAddress(decodeURIComponent(raw));
  if (!wallet) {
    return Response.json({ error: "Invalid wallet." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const reports = await loadWalletReports(getReportStore(), wallet);
  const summary = summarizeWallets(reports)[0] ?? null;
  return Response.json(
    {
      wallet,
      summary,
      reports: reports.map((report) => ({
        id: report.id,
        createdAt: report.createdAt,
        mint: report.mint,
        promised: report.promised,
        transactions: report.transactions,
        attachments: report.attachments,
        shareWithAuthorities: report.shareWithAuthorities,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
