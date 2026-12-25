import { fetchJson, mapPool } from "./http";

export type DexPair = {
  chainId: string;
  dexId: string;
  url: string;
  pairAddress: string;
  baseToken: { address: string; name: string; symbol: string };
  quoteToken: { address: string; name: string; symbol: string };
  liquidity?: { usd?: number };
  volume?: { h24?: number };
  priceChange?: { h24?: number };
  fdv?: number;
  marketCap?: number;
  pairCreatedAt?: number;
  priceUsd?: string;
  info?: { imageUrl?: string };
};

export type DexQuote = {
  mint: string;
  name: string | null;
  symbol: string | null;
  mc: number | null;
  liq: number | null;
  vol24h: number | null;
  chg24h: number | null;
  dexId: string | null;
  quoteSymbol: string | null;
  pairUrl: string | null;
  pairCreatedAtMs: number | null;
  note: string | null;
};

export type DexTokenDetail = DexQuote & {
  priceUsd: number | null;
  logoUrl: string | null;
};

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function pickPair(mint: string, pairs: DexPair[]): DexPair | null {
  const mine = pairs.filter(
    (pair) => pair.chainId === "solana" && pair.baseToken?.address === mint,
  );
  if (mine.length === 0) return null;
  const priced = mine.filter((pair) => typeof pair.marketCap === "number" || typeof pair.fdv === "number");
  const pool = priced.length > 0 ? priced : mine;
  return [...pool].sort((a, b) => (b.liquidity?.usd ?? -1) - (a.liquidity?.usd ?? -1))[0] ?? null;
}

function toQuote(mint: string, pairs: DexPair[]): DexQuote | null {
  const pair = pickPair(mint, pairs);
  if (!pair) return null;
  const mc = typeof pair.marketCap === "number" ? pair.marketCap : typeof pair.fdv === "number" ? pair.fdv : null;
  const quoteSymbol = pair.quoteToken?.symbol ?? null;
  let note: string | null = null;
  if (mc === null && quoteSymbol && quoteSymbol !== "SOL" && quoteSymbol !== "USDC") {
    note = `DexScreener lists a ${pair.dexId} pair quoted in ${quoteSymbol} and shows no USD market cap.`;
  } else if (mc === null) {
    note = "DexScreener lists a pair but shows no USD market cap.";
  } else if ((pair.liquidity?.usd ?? null) !== null && (pair.liquidity?.usd ?? 0) < 100) {
    note = `Selected pair liquidity is ${pair.liquidity?.usd?.toFixed(2)} USD.`;
  }
  return {
    mint,
    name: pair.baseToken?.name ?? null,
    symbol: pair.baseToken?.symbol ?? null,
    mc,
    liq: typeof pair.liquidity?.usd === "number" ? pair.liquidity.usd : null,
    vol24h: typeof pair.volume?.h24 === "number" ? pair.volume.h24 : null,
    chg24h: typeof pair.priceChange?.h24 === "number" ? pair.priceChange.h24 : null,
    dexId: pair.dexId ?? null,
    quoteSymbol,
    pairUrl: pair.url ?? null,
    pairCreatedAtMs: typeof pair.pairCreatedAt === "number" ? pair.pairCreatedAt : null,
    note,
  };
}

function parsePriceUsd(value: string | undefined): number | null {
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toTokenDetail(mint: string, pairs: DexPair[]): DexTokenDetail | null {
  const quote = toQuote(mint, pairs);
  if (!quote) return null;
  const pair = pickPair(mint, pairs);
  return {
    ...quote,
    priceUsd: parsePriceUsd(pair?.priceUsd),
    logoUrl: pair?.info?.imageUrl ?? null,
  };
}

export async function fetchDexQuotes(mints: string[]): Promise<Map<string, DexQuote>> {
  const unique = [...new Set(mints)];
  const groups = chunk(unique, 30);
  const quotes = new Map<string, DexQuote>();

  await mapPool(groups, 3, async (group) => {
    const url = `https://api.dexscreener.com/tokens/v1/solana/${group.join(",")}`;
    const pairs = await fetchJson<DexPair[]>(url, { timeoutMs: 12000, retries: 2 });
    const list = Array.isArray(pairs) ? pairs : [];
    for (const mint of group) {
      const quote = toQuote(mint, list);
      if (quote) quotes.set(mint, quote);
    }
    return null;
  });

  return quotes;
}

export async function fetchDexToken(mint: string): Promise<DexTokenDetail | null> {
  const url = `https://api.dexscreener.com/tokens/v1/solana/${mint}`;
  const pairs = await fetchJson<DexPair[]>(url, { timeoutMs: 8000, retries: 1 });
  const list = Array.isArray(pairs) ? pairs : [];
  return toTokenDetail(mint, list);
}
