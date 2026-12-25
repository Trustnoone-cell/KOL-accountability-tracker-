import { detectMintAddress, lookupContract } from "@/lib/ca-lookup";
import { isSolanaAddress, normalizeQuery } from "@/lib/format";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const address = normalizeQuery(
    url.searchParams.get("address") ?? url.searchParams.get("ca") ?? url.searchParams.get("q") ?? "",
  );
  const fetchedAt = new Date().toISOString();
  const detectOnly = url.searchParams.get("detect") === "1";

  if (!address) {
    return Response.json(
      { error: "Pass address as a Solana token contract address.", query: address, fetchedAt },
      { status: 400 },
    );
  }

  if (!isSolanaAddress(address)) {
    return Response.json(
      {
        error: "Contract address must be a 32–44 character Solana mint address.",
        query: address,
        fetchedAt,
      },
      { status: 400 },
    );
  }

  if (detectOnly) {
    const isMint = await detectMintAddress(address);
    return Response.json({ address, isMint, fetchedAt }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const result = await lookupContract(address);
    return Response.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Contract lookup failed.";
    const status =
      message.includes("not a token mint") || message.includes("No token data")
        ? 404
        : message.includes("must be a 32")
          ? 400
          : 502;
    return Response.json({ error: message, query: address, fetchedAt }, { status });
  }
}
