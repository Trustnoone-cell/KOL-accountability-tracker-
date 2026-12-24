import type { CoinRecord, CoinStatus } from "./types";

export const STATUS_COLOR: Record<CoinStatus, string> = {
  active: "#22c55e",
  down: "#f59e0b",
  collapsed: "#ef4444",
  unpriced: "#94a3b8",
};

export const STATUS_LABEL: Record<CoinStatus, string> = {
  active: "Active",
  down: "Down / Low Liq",
  collapsed: "Collapsed",
  unpriced: "Unpriced",
};

export const STATUS_RULES = [
  "Unpriced: DexScreener shows no USD market cap for the selected pair.",
  "Collapsed: USD market cap is under $3,000.",
  "Down / Low Liq: market cap is $3,000 or more, and at least one of these is true: listed liquidity under $100, 24h change of -50% or worse, market cap under $5,000, or current market cap at or below half of a recorded entry market cap.",
  "Active: a USD market cap is present and none of the Down / Low Liq or Collapsed rules apply.",
];

export function classifyStatus(input: {
  mc: number | null;
  liq: number | null;
  chg24h: number | null;
  entryMc: number | null;
}): CoinStatus {
  if (input.mc === null) return "unpriced";
  if (input.mc < 3000) return "collapsed";
  if (input.entryMc !== null && input.mc <= 0.5 * input.entryMc) return "down";
  if (input.liq !== null && input.liq < 100) return "down";
  if (input.chg24h !== null && input.chg24h <= -50) return "down";
  if (input.mc < 5000) return "down";
  return "active";
}

export function countByStatus(coins: CoinRecord[]): Record<CoinStatus, number> {
  const counts: Record<CoinStatus, number> = {
    active: 0,
    down: 0,
    collapsed: 0,
    unpriced: 0,
  };
  for (const coin of coins) counts[coin.status] += 1;
  return counts;
}

export function graphCoins(coins: CoinRecord[], graphMints: string[]): CoinRecord[] {
  const byMint = new Map(coins.map((coin) => [coin.mint, coin]));
  return graphMints
    .map((mint) => byMint.get(mint))
    .filter((coin): coin is CoinRecord => Boolean(coin));
}
