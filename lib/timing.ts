import { FEATURED } from "@/data/featured";
import { fetchDexToken } from "./dexscreener";
import { isSolanaAddress, normalizeQuery } from "./format";
import { fetchPumpCoin, fetchPumpUser } from "./pumpfun";
import { scanWalletMintHistory } from "./solana-history";
import { parseCallTimestamp } from "./snowflake";
import { computeTimingMetrics, type ClassifiedTrade, type TimingMetrics } from "./timing-classify";
import type { SourceNote } from "./types";

export type TimingLookupResult = {
  fetchedAt: string;
  query: string;
  username: string | null;
  xUsername: string | null;
  wallet: string;
  mint: string;
  tokenName: string | null;
  tokenSymbol: string | null;
  call: {
    raw: string;
    iso: string;
    timestampMs: number;
    source: "snowflake" | "manual";
    statusId: string | null;
    postUrl: string | null;
  };
  metrics: TimingMetrics;
  trades: ClassifiedTrade[];
  scan: {
    signaturesFound: number;
    transactionsParsed: number;
    tokenAccounts: string[];
  };
  notes: SourceNote[];
  coverage: string;
  disclaimer: string;
};

const cache = new Map<string, { expires: number; value: TimingLookupResult }>();
const CACHE_MS = 45_000;

const DISCLAIMER =
  "This check reports public on-chain token balance changes for one wallet and one mint around a call timestamp. It does not prove intent, identity beyond the resolved wallet, or activity on side wallets.";

function note(source: string, ok: boolean, detail: string): SourceNote {
  return { source, ok, detail };
}

function featuredWallet(query: string): { username: string; wallet: string; xUsername: string } | null {
  const key = query.toLowerCase();
  if (
    key === FEATURED.buddhaaaaa.username ||
    key === FEATURED.buddhaaaaa.xUsername ||
    query === FEATURED.buddhaaaaa.wallet
  ) {
    return FEATURED.buddhaaaaa;
  }
  if (
    key === FEATURED.mickeymantled.username ||
    key === FEATURED.mickeymantled.xUsername ||
    query === FEATURED.mickeymantled.wallet
  ) {
    return FEATURED.mickeymantled;
  }
  return null;
}

async function resolveWallet(query: string): Promise<{
  wallet: string;
  username: string | null;
  xUsername: string | null;
  notes: SourceNote[];
}> {
  const notes: SourceNote[] = [];
  if (isSolanaAddress(query)) {
    try {
      const pump = await fetchPumpUser(query);
      if (pump) {
        notes.push(note("pump.fun", true, `Resolved wallet ${query} to ${pump.username ?? "an unnamed profile"}.`));
        return {
          wallet: pump.canonical_svm_wallet ?? pump.address ?? query,
          username: pump.username,
          xUsername: pump.x_username,
          notes,
        };
      }
    } catch (error) {
      notes.push(note("pump.fun", false, error instanceof Error ? error.message : "pump.fun lookup failed."));
    }
    const featured = featuredWallet(query);
    return {
      wallet: query,
      username: featured?.username ?? null,
      xUsername: featured?.xUsername ?? null,
      notes,
    };
  }

  try {
    const pump = await fetchPumpUser(query);
    const wallet = pump?.canonical_svm_wallet ?? pump?.address ?? null;
    if (wallet && isSolanaAddress(wallet)) {
      notes.push(note("pump.fun", true, `Resolved ${pump?.username ?? query} to wallet ${wallet}.`));
      return {
        wallet,
        username: pump?.username ?? query,
        xUsername: pump?.x_username ?? null,
        notes,
      };
    }
  } catch (error) {
    notes.push(note("pump.fun", false, error instanceof Error ? error.message : "pump.fun lookup failed."));
  }

  const featured = featuredWallet(query);
  if (featured) {
    notes.push(note("Featured directory", true, `Used the featured wallet mapping for ${featured.username}.`));
    return {
      wallet: featured.wallet,
      username: featured.username,
      xUsername: featured.xUsername,
      notes,
    };
  }

  throw new Error(`Could not resolve a Solana wallet for "${query}".`);
}

export async function lookupCallTiming(input: {
  query: string;
  mint: string;
  call: string;
}): Promise<TimingLookupResult> {
  const query = normalizeQuery(input.query);
  const mint = normalizeQuery(input.mint);
  const callRaw = input.call.trim();
  const fetchedAt = new Date().toISOString();

  if (!query) throw new Error("Enter a KOL handle or Solana wallet address.");
  if (!mint || !isSolanaAddress(mint)) {
    throw new Error("Enter a 32–44 character Solana token contract address.");
  }
  const call = parseCallTimestamp(callRaw);
  if (!call) {
    throw new Error("Enter an X post URL, status ID, or a UTC call timestamp.");
  }

  const cacheKey = `${query.toLowerCase()}|${mint}|${call.timestampMs}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.value;

  const resolved = await resolveWallet(query);
  const notes = [...resolved.notes];

  if (call.source === "snowflake") {
    notes.push(
      note(
        "X Snowflake",
        true,
        `Decoded status ${call.statusId} to ${call.iso} without an X API key.`,
      ),
    );
  } else {
    notes.push(note("Call timestamp", true, `Using manual call time ${call.iso}.`));
  }

  const [dex, pump, scan] = await Promise.all([
    fetchDexToken(mint).catch(() => null),
    fetchPumpCoin(mint).catch(() => null),
    scanWalletMintHistory({ wallet: resolved.wallet, mint, callMs: call.timestampMs }),
  ]);

  if (dex) notes.push(note("DexScreener", true, "Loaded token metadata for the receipt."));
  else notes.push(note("DexScreener", false, "DexScreener returned no pair metadata for this mint."));
  if (pump) notes.push(note("pump.fun", true, "Loaded pump.fun coin metadata."));

  for (const detail of scan.notes) {
    notes.push(note("Solana RPC", true, detail));
  }

  const metrics = computeTimingMetrics({
    trades: scan.trades,
    callMs: call.timestampMs,
    remainingBalance: scan.remainingBalance,
    remainingBalanceText: scan.remainingBalanceText,
  });

  if (scan.trades.length === 0) {
    notes.push(
      note(
        "Solana RPC",
        true,
        `Scan finished with ${scan.signaturesFound} signatures and ${scan.transactionsParsed} parsed transactions.`,
      ),
    );
  } else {
    notes.push(
      note(
        "Solana RPC",
        true,
        `Parsed ${scan.trades.length} mint balance changes from ${scan.transactionsParsed} transactions.`,
      ),
    );
  }

  const result: TimingLookupResult = {
    fetchedAt,
    query,
    username: resolved.username,
    xUsername: resolved.xUsername,
    wallet: resolved.wallet,
    mint,
    tokenName: dex?.name ?? pump?.name ?? null,
    tokenSymbol: dex?.symbol ?? pump?.symbol ?? null,
    call: {
      raw: callRaw,
      iso: call.iso,
      timestampMs: call.timestampMs,
      source: call.source,
      statusId: call.statusId,
      postUrl: call.statusId ? `https://x.com/i/status/${call.statusId}` : null,
    },
    metrics,
    trades: scan.trades,
    scan: {
      signaturesFound: scan.signaturesFound,
      transactionsParsed: scan.transactionsParsed,
      tokenAccounts: scan.tokenAccounts,
    },
    notes,
    coverage:
      scan.trades.length === 0
        ? `No matching trades were found for this wallet and mint. The scan checked ${scan.signaturesFound} recent signatures and parsed ${scan.transactionsParsed} transactions.`
        : "Buy and sell rows come from parsed Solana token-balance changes on the resolved wallet. Side wallets are not traced.",
    disclaimer: DISCLAIMER,
  };

  cache.set(cacheKey, { expires: Date.now() + CACHE_MS, value: result });
  return result;
}
