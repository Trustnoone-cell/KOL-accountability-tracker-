import { lookupTrader } from "@/lib/lookup";
import { normalizeQuery } from "@/lib/format";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = normalizeQuery(url.searchParams.get("q") ?? "");
  const fetchedAt = new Date().toISOString();

  if (!query) {
    return Response.json(
      { error: "Pass q as a pump.fun username or Solana wallet address.", query, fetchedAt },
      { status: 400 },
    );
  }

  try {
    const result = await lookupTrader(query);
    return Response.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Lookup failed.";
    const status = message.includes("No pump.fun profile") ? 404 : 502;
    return Response.json({ error: message, query, fetchedAt }, { status });
  }
}
