import { FEATURED, FEATURED_RECEIPTS } from "@/data/featured";
import { fetchDexQuotes, type DexQuote } from "./dexscreener";
import { isSolanaAddress, normalizeQuery } from "./format";
import { emptyKabal, fetchKabalTrader, type KabalCoin } from "./kabal";
import { fetchPumpUser } from "./pumpfun";
import { fetchRugCheckSummaries } from "./rugcheck";
import { fetchHoldings, type Holding } from "./solana";
import { classifyStatus } from "./status";
import type {
  CoinRecord,
  LookupResult,
  SourceNote,
  TraderProfile,
} from "./types";

const cache = new Map<string, { expires: number; value: LookupResult }>();
const CACHE_MS = 45_000;
const GRAPH_LIMIT = 15;
const HOLDINGS_DEX_CAP = 180;

function note(source: string, ok: boolean, detail: string): SourceNote {
  return { source, ok, detail };
}

function pumpfunCoinUrl(mint: string): string {
  return `https://pump.fun/coin/${mint}`;
}

function isoFromMs(ms: number | null): string | null {
  if (ms === null) return null;
  return new Date(ms).toISOString();
}

function buildCoin(input: {
  mint: string;
  symbol: string;
  name: string | null;
  source: CoinRecord["source"];
  kabal?: KabalCoin;
  holding?: Holding;
  dex?: DexQuote;
}): CoinRecord {
  const mc = input.dex?.mc ?? input.kabal?.mcNow ?? null;
  const liq = input.dex?.liq ?? null;
  const chg24h = input.dex?.chg24h ?? null;
  const entryMc = input.kabal?.entryMc ?? null;
  const notes: string[] = [];
  if (input.dex?.note) notes.push(input.dex.note);
  if (!input.dex) notes.push("DexScreener returned no Solana pair for this mint.");
  if (input.source === "holdings") {
    notes.push("A current token balance does not prove the wallet bought the coin.");
  }

  return {
    mint: input.mint,
    symbol: input.dex?.symbol ?? input.symbol,
    name: input.dex?.name ?? input.name,
    source: input.source,
    boughtAt: input.kabal?.boughtAt ?? null,
    boughtAtMs: input.kabal?.boughtAtMs ?? null,
    pairCreatedAt: isoFromMs(input.dex?.pairCreatedAtMs ?? null),
    pairCreatedAtMs: input.dex?.pairCreatedAtMs ?? null,
    position: input.kabal?.position ?? (input.holding ? "held" : "unknown"),
    solIn: input.kabal?.solIn ?? null,
    held: input.holding?.amountText ?? null,
    entryMc,
    entryMcText: input.kabal?.entryMcText ?? null,
    kabalMcNow: input.kabal?.mcNow ?? null,
    kabalMcNowText: input.kabal?.mcNowText ?? null,
    mc,
    liq,
    vol24h: input.dex?.vol24h ?? null,
    chg24h,
    dexId: input.dex?.dexId ?? null,
    quoteSymbol: input.dex?.quoteSymbol ?? null,
    pairUrl: input.dex?.pairUrl ?? null,
    pumpfunUrl: pumpfunCoinUrl(input.mint),
    status: classifyStatus({ mc, liq, chg24h, entryMc }),
    note: notes.length ? notes.join(" ") : null,
    rugcheck: null,
  };
}

function receiptsFor(profile: TraderProfile) {
  const keys = [profile.username, profile.xUsername, profile.query]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.toLowerCase());
  for (const key of keys) {
    if (FEATURED_RECEIPTS[key]) return FEATURED_RECEIPTS[key];
  }
  return [];
}

export async function lookupTrader(rawQuery: string): Promise<LookupResult> {
  const query = normalizeQuery(rawQuery);
  if (!query) {
    throw new Error("Enter a pump.fun username or Solana wallet address.");
  }

  const cached = cache.get(query.toLowerCase());
  if (cached && cached.expires > Date.now()) return cached.value;

  const fetchedAt = new Date().toISOString();
  const notes: SourceNote[] = [];
  const walletQuery = isSolanaAddress(query);

  let pump = null;
  try {
    pump = await fetchPumpUser(query);
    if (pump) {
      notes.push(
        note(
          "pump.fun",
          true,
          `Resolved ${pump.username ?? query} to wallet ${pump.canonical_svm_wallet ?? pump.address}.`,
        ),
      );
    } else if (!walletQuery) {
      throw new Error(`No pump.fun profile was found for "${query}".`);
    } else {
      notes.push(
        note(
          "pump.fun",
          false,
          "No pump.fun profile is linked to this wallet. Holdings were still read from Solana.",
        ),
      );
    }
  } catch (error) {
    const featured =
      query.toLowerCase() === FEATURED.buddhaaaaa.username ||
      query.toLowerCase() === FEATURED.buddhaaaaa.xUsername
        ? FEATURED.buddhaaaaa
        : query.toLowerCase() === FEATURED.mickeymantled.username
          ? FEATURED.mickeymantled
          : walletQuery && query === FEATURED.buddhaaaaa.wallet
            ? FEATURED.buddhaaaaa
            : walletQuery && query === FEATURED.mickeymantled.wallet
              ? FEATURED.mickeymantled
              : null;
    if (featured) {
      pump = {
        address: featured.wallet,
        username: featured.username,
        followers: null,
        following: null,
        bio: null,
        x_username: featured.xUsername,
        profile_image: null,
        canonical_svm_wallet: featured.wallet,
      };
      notes.push(
        note(
          "pump.fun",
          false,
          `pump.fun lookup failed (${error instanceof Error ? error.message : "error"}). Using the featured wallet mapping for ${featured.username}; follower counts are omitted rather than reused from an old snapshot.`,
        ),
      );
    } else if (!walletQuery) {
      throw error;
    } else {
      notes.push(
        note(
          "pump.fun",
          false,
          error instanceof Error ? error.message : "pump.fun lookup failed.",
        ),
      );
    }
  }

  const wallet = pump?.canonical_svm_wallet ?? pump?.address ?? (walletQuery ? query : null);
  if (!wallet) {
    throw new Error(`Could not resolve a Solana wallet for "${query}".`);
  }

  const username = pump?.username ?? null;
  const profile: TraderProfile = {
    query,
    username,
    wallet,
    xUsername: pump?.x_username ?? null,
    followers: pump?.followers ?? null,
    following: pump?.following ?? null,
    bio: pump?.bio ?? null,
    profileImage: pump?.profile_image ?? null,
    pumpfunFound: Boolean(pump),
  };

  const kabalHandle = username ?? (!walletQuery ? query : null);
  let kabalCoins: KabalCoin[] = [];
  let kabal = emptyKabal(kabalHandle);

  const kabalPromise = kabalHandle
    ? fetchKabalTrader(kabalHandle)
        .then((result) => {
          if (!result) {
            notes.push(
              note(
                "Kabal",
                false,
                `Kabal has no trader page for ${kabalHandle}. Coin outcomes then come from current wallet holdings and DexScreener.`,
              ),
            );
            return;
          }
          kabal = result.stats;
          kabalCoins = result.coins;
          notes.push(
            note(
              "Kabal",
              true,
              result.coins.length
                ? `Parsed ${result.coins.length} coins from ${result.stats.url}.`
                : `Kabal page loaded for ${kabalHandle}, but no coin rows were parsed.`,
            ),
          );
        })
        .catch((error: unknown) => {
          notes.push(
            note(
              "Kabal",
              false,
              error instanceof Error ? error.message : "Kabal lookup failed.",
            ),
          );
        })
    : Promise.resolve().then(() => {
        notes.push(
          note(
            "Kabal",
            false,
            "Kabal trader pages are keyed by handle. This lookup only had a wallet address.",
          ),
        );
      });

  const holdingsPromise = fetchHoldings(wallet)
    .then((result) => {
      notes.push(
        note(
          "Solana RPC",
          true,
          `Read ${result.tokenAccounts} token accounts; ${result.holdings.length} mints have a balance above zero.`,
        ),
      );
      return result;
    })
    .catch((error: unknown) => {
      notes.push(
        note(
          "Solana RPC",
          false,
          error instanceof Error ? error.message : "Solana holdings lookup failed.",
        ),
      );
      return null;
    });

  const [, holdingsResult] = await Promise.all([kabalPromise, holdingsPromise]);
  const holdingsByMint = new Map((holdingsResult?.holdings ?? []).map((row) => [row.mint, row]));

  let coins: CoinRecord[] = [];
  let graphMints: string[] = [];
  let withDexPair = 0;
  let coverage = "";

  if (kabal.indexed && kabalCoins.length > 0) {
    const dex = await fetchDexQuotes(kabalCoins.map((coin) => coin.mint)).catch((error: unknown) => {
      notes.push(
        note(
          "DexScreener",
          false,
          error instanceof Error ? error.message : "DexScreener lookup failed.",
        ),
      );
      return new Map<string, DexQuote>();
    });
    if (dex.size > 0) {
      notes.push(note("DexScreener", true, `Matched pairs for ${dex.size} Kabal coins.`));
    }
    withDexPair = dex.size;
    coins = kabalCoins.map((kabalCoin) =>
      buildCoin({
        mint: kabalCoin.mint,
        symbol: kabalCoin.symbol,
        name: null,
        source: "kabal",
        kabal: kabalCoin,
        holding: holdingsByMint.get(kabalCoin.mint),
        dex: dex.get(kabalCoin.mint),
      }),
    );
    graphMints = coins.slice(0, GRAPH_LIMIT).map((coin) => coin.mint);
    coverage =
      "Coin list comes from Kabal's public trader page, then DexScreener prices and optional RugCheck summaries. Current wallet balances are attached when the mint is still held.";
  } else {
    const holdingMints = (holdingsResult?.holdings ?? []).map((row) => row.mint);
    const pumpMints = holdingMints.filter((mint) => mint.endsWith("pump"));
    const otherMints = holdingMints.filter((mint) => !mint.endsWith("pump"));
    const scan = [...pumpMints, ...otherMints].slice(0, HOLDINGS_DEX_CAP);
    if (holdingMints.length > HOLDINGS_DEX_CAP) {
      notes.push(
        note(
          "DexScreener",
          true,
          `Wallet holds ${holdingMints.length} mints. DexScreener was queried for ${scan.length} of them, pump.fun-suffixed mints first.`,
        ),
      );
    }
    const dex = scan.length
      ? await fetchDexQuotes(scan).catch((error: unknown) => {
          notes.push(
            note(
              "DexScreener",
              false,
              error instanceof Error ? error.message : "DexScreener lookup failed.",
            ),
          );
          return new Map<string, DexQuote>();
        })
      : new Map<string, DexQuote>();
    withDexPair = dex.size;
    if (dex.size > 0) {
      notes.push(
        note("DexScreener", true, `${dex.size} held mints have a DexScreener pair.`),
      );
    } else if (scan.length > 0) {
      notes.push(note("DexScreener", false, "No DexScreener pairs were found for the scanned holdings."));
    }

    coins = [...dex.values()]
      .map((quote) =>
        buildCoin({
          mint: quote.mint,
          symbol: quote.symbol ?? quote.mint.slice(0, 4),
          name: quote.name,
          source: "holdings",
          holding: holdingsByMint.get(quote.mint),
          dex: quote,
        }),
      )
      .sort((a, b) => (b.pairCreatedAtMs ?? 0) - (a.pairCreatedAtMs ?? 0));

    graphMints = coins.slice(0, GRAPH_LIMIT).map((coin) => coin.mint);
    coverage =
      "Kabal did not provide a buy list, so coins are current wallet holdings that have a DexScreener pair. Holding a token does not prove a purchase. Side wallets are not traced.";
  }

  const rugMints = graphMints.length ? graphMints : coins.slice(0, GRAPH_LIMIT).map((c) => c.mint);
  if (rugMints.length) {
    const rugs = await fetchRugCheckSummaries(rugMints);
    if (rugs.size > 0) {
      notes.push(note("RugCheck", true, `Loaded summaries for ${rugs.size} graph coins.`));
    } else {
      notes.push(note("RugCheck", false, "RugCheck summaries were unavailable or timed out."));
    }
    coins = coins.map((coin) => ({
      ...coin,
      rugcheck: rugs.get(coin.mint) ?? coin.rugcheck,
    }));
  }

  const result: LookupResult = {
    fetchedAt,
    profile,
    kabal,
    coins,
    graphMints,
    holdings: holdingsResult
      ? {
          tokenAccounts: holdingsResult.tokenAccounts,
          nonzero: holdingsResult.holdings.length,
          withDexPair,
        }
      : null,
    receipts: receiptsFor(profile),
    notes,
    coverage,
  };

  cache.set(query.toLowerCase(), { expires: Date.now() + CACHE_MS, value: result });
  if (username) cache.set(username.toLowerCase(), { expires: Date.now() + CACHE_MS, value: result });
  cache.set(wallet.toLowerCase(), { expires: Date.now() + CACHE_MS, value: result });
  return result;
}
