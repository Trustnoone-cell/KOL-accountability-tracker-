import { FEATURED, FEATURED_OVERVIEWS } from "@/data/featured";
import { formatCount, shortAddr, usd } from "./format";
import { countByStatus } from "./status";
import type { CoinRecord, CoinStatus, LookupResult, TraderProfile } from "./types";

export type TrackRecord = {
  total: number;
  counts: Record<CoinStatus, number>;
  percents: Record<CoinStatus, number>;
  pricedCount: number;
  medianMc: number | null;
  topMc: number | null;
  liqAtLeast10k: number;
  withVolume: number;
  withTimestamp: number;
  launchedWithin24h: number;
  fadedWithin24h: number;
  launchedWithin7d: number;
  fadedWithin7d: number;
  rugChecked: number;
  rugFlagged: number;
  takeaways: string[];
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function cleanBio(bio: string | null): string | null {
  if (!bio) return null;
  const cleaned = bio
    .replace(/\\n/g, " ")
    .replace(/\\r/g, " ")
    .replace(/\\/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || null;
}

export function truncateBio(bio: string | null, max = 180): string | null {
  const cleaned = cleanBio(bio);
  if (!cleaned) return null;
  if (cleaned.length <= max) return cleaned;
  const slice = cleaned.slice(0, max);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace >= 80 ? slice.slice(0, lastSpace) : slice;
  return `${cut.trimEnd()}…`;
}

export function featuredOverview(profile: TraderProfile): string | null {
  const keys = [profile.username, profile.xUsername, profile.query]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.toLowerCase());
  for (const key of keys) {
    if (FEATURED_OVERVIEWS[key]) return FEATURED_OVERVIEWS[key];
  }
  if (profile.wallet === FEATURED.buddhaaaaa.wallet) return FEATURED_OVERVIEWS.buddhaaaaa;
  if (profile.wallet === FEATURED.mickeymantled.wallet) return FEATURED_OVERVIEWS.mickeymantled;
  return null;
}

function share(count: number, total: number): number {
  if (total <= 0) return 0;
  return (count / total) * 100;
}

function formatShare(count: number, total: number): string {
  return `${share(count, total).toFixed(0)}%`;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? null;
  const left = sorted[mid - 1];
  const right = sorted[mid];
  if (left === undefined || right === undefined) return null;
  return (left + right) / 2;
}

function coinTimestampMs(coin: CoinRecord): number | null {
  return coin.pairCreatedAtMs ?? coin.boughtAtMs;
}

function isFaded(coin: CoinRecord): boolean {
  return coin.status === "collapsed" || coin.status === "down";
}

function traderName(profile: TraderProfile): string {
  return profile.username ?? shortAddr(profile.wallet);
}

export function traderDescription(result: LookupResult): string {
  const featured = featuredOverview(result.profile);
  if (featured) return featured;

  const name = traderName(result.profile);
  const handle = result.profile.xUsername ? ` linked to X @${result.profile.xUsername}` : "";
  const followers =
    result.profile.followers !== null
      ? ` with ${formatCount(result.profile.followers)} pump.fun followers`
      : "";
  const identity = result.profile.pumpfunFound
    ? `${name} is a pump.fun trader${handle}${followers}.`
    : `${name} is a Solana wallet lookup with no linked pump.fun profile${handle}${followers}.`;

  const record = computeTrackRecord(result);
  if (record.total === 0) {
    return `${identity} No live tracked coins were returned for this lookup.`;
  }

  const medianText =
    record.medianMc === null ? "no priced median market cap" : `a median market cap of ${usd(record.medianMc)}`;
  return `${identity} Of ${record.total} live tracked coins, ${record.counts.active} (${formatShare(record.counts.active, record.total)}) are Active and ${record.counts.collapsed} (${formatShare(record.counts.collapsed, record.total)}) are Collapsed, with ${medianText}.`;
}

function buildTakeaways(record: Omit<TrackRecord, "takeaways">): string[] {
  const takeaways: string[] = [];
  if (record.total === 0) {
    return ["No live coins were returned, so survival, lifespan, and market-cap figures cannot be computed."];
  }

  takeaways.push(
    `${record.counts.active} of ${record.total} live coins (${formatShare(record.counts.active, record.total)}) are Active, ${record.counts.down} (${formatShare(record.counts.down, record.total)}) are Down / Low Liq, and ${record.counts.collapsed} (${formatShare(record.counts.collapsed, record.total)}) are Collapsed.`,
  );

  if (record.launchedWithin7d > 0) {
    takeaways.push(
      `${record.fadedWithin7d} of ${record.launchedWithin7d} coins with a launch timestamp from the last 7 days are already Collapsed or Down / Low Liq` +
        (record.launchedWithin24h > 0
          ? `, including ${record.fadedWithin24h} of ${record.launchedWithin24h} launched in the last 24 hours.`
          : "."),
    );
  } else if (record.withTimestamp > 0) {
    takeaways.push(
      `${record.withTimestamp} coins have a launch timestamp, and none of those timestamps fall inside the last 7 days.`,
    );
  } else {
    takeaways.push("Launch timestamps were unavailable, so coin age versus current status cannot be measured.");
  }

  if (record.pricedCount > 0 && record.medianMc !== null && record.topMc !== null) {
    takeaways.push(
      `Median market cap is ${usd(record.medianMc)} versus a top of ${usd(record.topMc)} among ${record.pricedCount} priced coins.`,
    );
  } else {
    takeaways.push("No USD market caps were available, so median versus peak market cap cannot be computed.");
  }

  const liquidityLine = `${record.liqAtLeast10k} of ${record.total} coins still hold at least $10K liquidity, and ${record.withVolume} still show 24h volume.`;
  if (record.rugChecked > 0) {
    takeaways.push(
      `${liquidityLine} RugCheck listed at least one risk on ${record.rugFlagged} of ${record.rugChecked} coins that returned a summary.`,
    );
  } else {
    takeaways.push(liquidityLine);
  }

  return takeaways.slice(0, 4);
}

export function computeTrackRecord(result: LookupResult, nowMs = Date.now()): TrackRecord {
  const coins = result.coins;
  const counts = countByStatus(coins);
  const total = coins.length;
  const percents: Record<CoinStatus, number> = {
    active: share(counts.active, total),
    down: share(counts.down, total),
    collapsed: share(counts.collapsed, total),
    unpriced: share(counts.unpriced, total),
  };
  const priced = coins.map((coin) => coin.mc).filter((value): value is number => value !== null);
  const launchedWithin24h = coins.filter((coin) => {
    const ts = coinTimestampMs(coin);
    return ts !== null && nowMs - ts <= DAY_MS && nowMs - ts >= 0;
  });
  const launchedWithin7d = coins.filter((coin) => {
    const ts = coinTimestampMs(coin);
    return ts !== null && nowMs - ts <= 7 * DAY_MS && nowMs - ts >= 0;
  });
  const rugCheckedCoins = coins.filter((coin) => coin.rugcheck);

  const base = {
    total,
    counts,
    percents,
    pricedCount: priced.length,
    medianMc: median(priced),
    topMc: priced.length ? Math.max(...priced) : null,
    liqAtLeast10k: coins.filter((coin) => (coin.liq ?? 0) >= 10_000).length,
    withVolume: coins.filter((coin) => (coin.vol24h ?? 0) > 0).length,
    withTimestamp: coins.filter((coin) => coinTimestampMs(coin) !== null).length,
    launchedWithin24h: launchedWithin24h.length,
    fadedWithin24h: launchedWithin24h.filter(isFaded).length,
    launchedWithin7d: launchedWithin7d.length,
    fadedWithin7d: launchedWithin7d.filter(isFaded).length,
    rugChecked: rugCheckedCoins.length,
    rugFlagged: rugCheckedCoins.filter((coin) => (coin.rugcheck?.risks.length ?? 0) > 0).length,
  };

  return { ...base, takeaways: buildTakeaways(base) };
}

export function compareHeadline(left: LookupResult, right: LookupResult): string {
  const a = computeTrackRecord(left);
  const b = computeTrackRecord(right);
  const leftName = traderName(left.profile);
  const rightName = traderName(right.profile);
  if (a.total === 0 || b.total === 0) {
    return "One or both lookups returned no live coins, so a head-to-head survival comparison is incomplete.";
  }
  return `${leftName}: ${formatShare(a.counts.active, a.total)} Active, ${formatShare(a.counts.collapsed, a.total)} Collapsed, median MC ${usd(a.medianMc)}, ${a.liqAtLeast10k} coins with ≥ $10K liquidity. ${rightName}: ${formatShare(b.counts.active, b.total)} Active, ${formatShare(b.counts.collapsed, b.total)} Collapsed, median MC ${usd(b.medianMc)}, ${b.liqAtLeast10k} coins with ≥ $10K liquidity.`;
}
