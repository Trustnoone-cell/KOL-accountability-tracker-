import { FEATURED } from "@/data/featured";
import { normalizeQuery } from "@/lib/format";
import { lookupTrader } from "@/lib/lookup";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const fetchedAt = new Date().toISOString();
  const leftQuery = normalizeQuery(url.searchParams.get("left") ?? FEATURED.buddhaaaaa.username);
  const rightQuery = normalizeQuery(url.searchParams.get("right") ?? FEATURED.mickeymantled.username);

  if (!leftQuery || !rightQuery) {
    return Response.json(
      { error: "Pass left and right as pump.fun usernames or Solana wallet addresses.", fetchedAt },
      { status: 400 },
    );
  }

  try {
    const [left, right] = await Promise.all([lookupTrader(leftQuery), lookupTrader(rightQuery)]);
    return Response.json(
      { fetchedAt, left, right },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Compare lookup failed.";
    return Response.json({ error: message, fetchedAt }, { status: 502 });
  }
}
