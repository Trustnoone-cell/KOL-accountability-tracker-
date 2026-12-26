import { lookupCallTiming } from "@/lib/timing";
import { normalizeQuery } from "@/lib/format";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = normalizeQuery(
    url.searchParams.get("q") ??
      url.searchParams.get("kol") ??
      url.searchParams.get("wallet") ??
      url.searchParams.get("trader") ??
      "",
  );
  const mint = normalizeQuery(url.searchParams.get("mint") ?? url.searchParams.get("ca") ?? "");
  const call = (url.searchParams.get("call") ?? url.searchParams.get("at") ?? url.searchParams.get("url") ?? "").trim();
  const fetchedAt = new Date().toISOString();

  if (!query || !mint || !call) {
    return Response.json(
      {
        error: "Pass q as a KOL handle or wallet, mint as a token contract address, and call as an X post URL or UTC timestamp.",
        query,
        mint,
        call,
        fetchedAt,
      },
      { status: 400 },
    );
  }

  try {
    const result = await lookupCallTiming({ query, mint, call });
    return Response.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Call timing lookup failed.";
    const status =
      message.includes("Could not resolve") || message.includes("No pump.fun")
        ? 404
        : message.includes("Enter ")
          ? 400
          : 502;
    return Response.json({ error: message, query, mint, call, fetchedAt }, { status });
  }
}
