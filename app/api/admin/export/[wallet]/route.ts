import { adminGateResponse, requireAdmin } from "@/lib/reports/auth";
import { buildWalletExport } from "@/lib/reports/review";
import { getReportStore } from "@/lib/reports/store";
import { normalizeAddress } from "@/lib/reports/validate";

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/admin/export/[wallet]">) {
  const blocked = adminGateResponse(requireAdmin(request));
  if (blocked) return blocked;
  const { wallet: raw } = await ctx.params;
  const wallet = normalizeAddress(decodeURIComponent(raw));
  if (!wallet) {
    return Response.json({ error: "Invalid wallet." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const zip = await buildWalletExport(getReportStore(), wallet);
  if (!zip) {
    return Response.json({ error: "No reports for that wallet." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return new Response(Buffer.from(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="wallet-evidence-${wallet.slice(0, 8)}.zip"`,
    },
  });
}
