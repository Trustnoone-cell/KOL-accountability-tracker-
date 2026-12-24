import { FEATURED } from "@/data/featured";
import { lookupTrader } from "@/lib/lookup";

export async function GET() {
  const fetchedAt = new Date().toISOString();
  try {
    const [left, right] = await Promise.all([
      lookupTrader(FEATURED.buddhaaaaa.username),
      lookupTrader(FEATURED.mickeymantled.username),
    ]);
    return Response.json(
      { fetchedAt, left, right },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Compare lookup failed.";
    return Response.json({ error: message, fetchedAt }, { status: 502 });
  }
}
