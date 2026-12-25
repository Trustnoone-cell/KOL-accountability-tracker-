import { FEATURED, FEATURED_BOARD, FEATURED_RECEIPTS } from "@/data/featured";
import { fetchDexToken, type DexTokenDetail } from "./dexscreener";
import { isSolanaAddress, normalizeQuery } from "./format";
import { fetchKabalTrader, type KabalCoin } from "./kabal";
import { fetchPumpCoin, fetchPumpCoinPage, fetchPumpUser, type PumpCoin } from "./pumpfun";
import { fetchMintHolding, isMintAccount } from "./solana";
import { mapPool } from "./http";
import { classifyStatus } from "./status";
import type { CaKolMatch, CaLookupResult, CaTokenCard, Position, SourceNote } from "./types";

const cache = new Map<string, { expires: number; value: CaLookupResult }>();
const walletCache = new Map<string, { expires: number; wallet: string | null; profile: Awaited<ReturnType<typeof fetchPumpUser>> }>();
const CACHE_MS = 45_000;
const WALLET_CACHE_MS = 10 * 60_000;

const DISCLAIMER =
  "This lookup checks the featured KOL handles tracked by this app. A current token balance or a place in tracked coin history does not prove a purchase or an endorsement.";

function note(source: string, ok: boolean, detail: string): SourceNote {
  return { source, ok, detail };
}

function isoFromMs(ms: number | null): string | null {
  if (ms === null) return null;
  return new Date(ms).toISOString();
}

function featuredWallet(username: string): string | null {
  const key = username.toLowerCase();
  if (key === FEATURED.buddhaaaaa.username) return FEATURED.buddhaaaaa.wallet;
  if (key === FEATURED.mickeymantled.username) return FEATURED.mickeymantled.wallet;
  return null;
}

function receiptsForMint(username: string, mint: string) {
  const rows = FEATURED_RECEIPTS[username.toLowerCase()] ?? [];
  return rows.filter((receipt) => receipt.mint === mint);
}

async function resolveTrackedKol(username: string) {
  const cached = walletCache.get(username.toLowerCase());
  if (cached && cached.expires > Date.now()) return cached;

  const knownWallet = featuredWallet(username);
  let profile: Awaited<ReturnType<typeof fetchPumpUser>> = null;
  try {
    profile = await fetchPumpUser(username);
  } catch {
    profile = null;
  }
  const wallet = profile?.canonical_svm_wallet ?? profile?.address ?? knownWallet;
  const value = {
    expires: Date.now() + WALLET_CACHE_MS,
    wallet: wallet && isSolanaAddress(wallet) ? wallet : knownWallet,
    profile,
  };
  walletCache.set(username.toLowerCase(), value);
  return value;
}

function buildTokenCard(mint: string, dex: DexTokenDetail | null, pump: PumpCoin | null): CaTokenCard {
  const mc = dex?.mc ?? pump?.usdMarketCap ?? null;
  const liq = dex?.liq ?? null;
  const chg24h = dex?.chg24h ?? null;
  const notes: string[] = [];
  if (dex?.note) notes.push(dex.note);
  if (!dex) notes.push("DexScreener returned no Solana pair for this mint.");
  if (pump && !dex) notes.push("pump.fun metadata was used because DexScreener had no pair.");

  return {
    mint,
    name: dex?.name ?? pump?.name ?? null,
    symbol: dex?.symbol ?? pump?.symbol ?? null,
    logoUrl: dex?.logoUrl ?? pump?.imageUri ?? null,
    priceUsd: dex?.priceUsd ?? null,
    mc,
    liq,
    vol24h: dex?.vol24h ?? null,
    chg24h,
    pairCreatedAt: isoFromMs(dex?.pairCreatedAtMs ?? pump?.createdAtMs ?? null),
    pairCreatedAtMs: dex?.pairCreatedAtMs ?? pump?.createdAtMs ?? null,
    dexId: dex?.dexId ?? null,
    quoteSymbol: dex?.quoteSymbol ?? null,
    pairUrl: dex?.pairUrl ?? null,
    pumpfunUrl: `https://pump.fun/coin/${mint}`,
    solscanUrl: `https://solscan.io/token/${mint}`,
    status: classifyStatus({ mc, liq, chg24h, entryMc: null }),
    note: notes.length ? notes.join(" ") : null,
  };
}

async function matchTrackedKol(username: string, mint: string): Promise<{
  match: CaKolMatch | null;
  notes: SourceNote[];
}> {
  const notes: SourceNote[] = [];
  const resolved = await resolveTrackedKol(username);
  const receipts = receiptsForMint(username, mint);

  let holdingAmount: string | null = null;
  let currentlyHolding = false;
  if (resolved.wallet) {
    try {
      const holding = await fetchMintHolding(resolved.wallet, mint);
      if (holding) {
        currentlyHolding = true;
        holdingAmount = holding.amountText;
      }
    } catch (error) {
      notes.push(
        note(
          "Solana RPC",
          false,
          `${username}: ${error instanceof Error ? error.message : "mint holding lookup failed."}`,
        ),
      );
    }
  } else {
    notes.push(note("pump.fun", false, `Could not resolve a public wallet for tracked handle ${username}.`));
  }

  let kabalCoin: KabalCoin | null = null;
  try {
    const kabal = await fetchKabalTrader(username);
    kabalCoin = kabal?.coins.find((coin) => coin.mint === mint) ?? null;
  } catch (error) {
    notes.push(
      note(
        "Kabal",
        false,
        `${username}: ${error instanceof Error ? error.message : "Kabal lookup failed."}`,
      ),
    );
  }

  const inTrackedHistory = Boolean(kabalCoin) || receipts.length > 0;
  if (!currentlyHolding && !inTrackedHistory) {
    return { match: null, notes };
  }

  const matchReasons: string[] = [];
  if (currentlyHolding) {
    matchReasons.push("Current wallet balance above zero");
  }
  if (kabalCoin) {
    matchReasons.push(
      kabalCoin.position === "holding"
        ? "Listed as holding on Kabal's public trader page"
        : "Listed on Kabal's public trader page",
    );
  }
  if (receipts.length > 0) {
    matchReasons.push(
      receipts.length === 1
        ? "Appears in this app's curated X receipt capture"
        : `Appears in ${receipts.length} curated X receipt captures`,
    );
  }

  const historyPosition: Position | null = kabalCoin
    ? kabalCoin.position
    : currentlyHolding
      ? "held"
      : receipts.length
        ? "unknown"
        : null;

  return {
    match: {
      username,
      xUsername: resolved.profile?.x_username ?? null,
      followers: resolved.profile?.followers ?? null,
      profileImage: resolved.profile?.profile_image ?? null,
      currentlyHolding,
      heldAmount: holdingAmount,
      inTrackedHistory,
      historyPosition,
      receiptCount: receipts.length,
      matchReasons,
      traderPath: `/?trader=${encodeURIComponent(username)}`,
    },
    notes,
  };
}

export async function detectMintAddress(rawAddress: string): Promise<boolean | null> {
  const address = normalizeQuery(rawAddress);
  if (!isSolanaAddress(address)) return false;
  return isMintAccount(address);
}

export async function lookupContract(rawAddress: string): Promise<CaLookupResult> {
  const mint = normalizeQuery(rawAddress);
  if (!mint) {
    throw new Error("Enter a Solana token contract address.");
  }
  if (!isSolanaAddress(mint)) {
    throw new Error("Contract address must be a 32–44 character Solana mint address.");
  }

  const cached = cache.get(mint);
  if (cached && cached.expires > Date.now()) return cached.value;

  const fetchedAt = new Date().toISOString();
  const notes: SourceNote[] = [];
  const checkedKols = FEATURED_BOARD.map((entry) => entry.username);

  const [mintFlag, dexResult, pumpResult] = await Promise.all([
    isMintAccount(mint),
    fetchDexToken(mint)
      .then((value) => ({ ok: true as const, value }))
      .catch((error: unknown) => ({
        ok: false as const,
        value: null,
        error: error instanceof Error ? error.message : "DexScreener lookup failed.",
      })),
    fetchPumpCoin(mint)
      .then((value) => ({ ok: true as const, value }))
      .catch((error: unknown) => ({
        ok: false as const,
        value: null,
        error: error instanceof Error ? error.message : "pump.fun lookup failed.",
      })),
  ]);

  if (dexResult.ok && dexResult.value) {
    notes.push(note("DexScreener", true, "Loaded the highest-liquidity Solana pair for this mint."));
  } else if (!dexResult.ok) {
    notes.push(note("DexScreener", false, dexResult.error ?? "DexScreener lookup failed."));
  } else {
    notes.push(note("DexScreener", false, "No DexScreener pair was found for this mint."));
  }

  let pumpCoin = pumpResult.value;
  if (!dexResult.value && !pumpCoin && mintFlag !== false) {
    pumpCoin = await fetchPumpCoinPage(mint);
  }

  if (pumpCoin) {
    notes.push(note("pump.fun", true, "Loaded public pump.fun coin metadata."));
  } else if (!pumpResult.ok) {
    notes.push(note("pump.fun", false, pumpResult.error ?? "pump.fun lookup failed."));
  } else {
    notes.push(note("pump.fun", false, "pump.fun did not return coin metadata for this mint."));
  }

  if (mintFlag === true) {
    notes.push(note("Solana RPC", true, "The address is a token mint account."));
  } else if (mintFlag === false) {
    notes.push(note("Solana RPC", false, "The address is not a token mint account."));
  } else {
    notes.push(note("Solana RPC", false, "Mint-account check timed out or failed; token sources were still queried."));
  }

  if (mintFlag === false) {
    throw new Error("This Solana address is not a token mint. Search it as a wallet on the KOL / wallet tab.");
  }

  const hasTokenEvidence = Boolean(dexResult.value || pumpCoin || mintFlag === true);
  if (!hasTokenEvidence) {
    throw new Error("No token data was found for this contract address.");
  }

  const kolResults = await mapPool(checkedKols, 3, (username) => matchTrackedKol(username, mint));
  const matches = kolResults
    .map((row) => row.match)
    .filter((row): row is CaKolMatch => Boolean(row))
    .sort((a, b) => Number(b.currentlyHolding) - Number(a.currentlyHolding) || a.username.localeCompare(b.username));
  for (const row of kolResults) notes.push(...row.notes);

  const holdingCount = matches.filter((row) => row.currentlyHolding).length;
  const historyCount = matches.filter((row) => row.inTrackedHistory).length;
  notes.push(
    note(
      "Tracked KOLs",
      true,
      `Checked ${checkedKols.join(", ")}. ${holdingCount} currently hold this token; ${historyCount} have it in tracked coin history or curated receipts.`,
    ),
  );

  const result: CaLookupResult = {
    fetchedAt,
    mint,
    token: buildTokenCard(mint, dexResult.value, pumpCoin),
    trackedKolCount: checkedKols.length,
    holdingCount,
    historyCount,
    checkedKols,
    matches,
    notes,
    coverage:
      "Live token figures come from DexScreener, with pump.fun metadata as a fallback. Tracked KOL matches use current public wallet balances, Kabal coin history when a trader page exists, and this app's curated X receipts.",
    disclaimer: DISCLAIMER,
  };

  cache.set(mint, { expires: Date.now() + CACHE_MS, value: result });
  return result;
}
