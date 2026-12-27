import { adminGateResponse, requireAdmin } from "@/lib/reports/auth";
import { getReportStore, listReports } from "@/lib/reports/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/admin/attachments/[id]">) {
  const blocked = adminGateResponse(requireAdmin(request));
  if (blocked) return blocked;
  const { id } = await ctx.params;
  if (!/^[a-f0-9]{32}$/.test(id)) {
    return Response.json({ error: "Not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const store = getReportStore();
  const reports = await listReports(store);
  const attachment = reports.flatMap((report) => report.attachments).find((item) => item.id === id);
  if (!attachment) {
    return Response.json({ error: "Not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const bytes = await store.getBytes(`attachments/${id}`);
  if (!bytes) {
    return Response.json({ error: "Not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": attachment.contentType,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `inline; filename="${attachment.filename}"`,
    },
  });
}
