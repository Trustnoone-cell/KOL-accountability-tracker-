export type TradeSide = "buy" | "sell";

export type TimingVerdict =
  | "Bought Before & Sold After"
  | "Bought Before Call"
  | "Sold After Call"
  | "Held After Call"
  | "No Matching Trades Found";

export type ClassifiedTrade = {
  signature: string;
  timestampMs: number;
  iso: string;
  side: TradeSide;
  tokenAmount: number;
  tokenAmountRaw: string;
  decimals: number;
  solChange: number | null;
  relativeMs: number;
  relativeLabel: string;
  beforeCall: boolean;
  solscanUrl: string;
};

export type TimingMetrics = {
  boughtBeforeCall: boolean;
  soldAfterCall: boolean;
  heldAfterCall: boolean;
  earliestPreCallBuyAt: string | null;
  earliestPreCallBuyMs: number | null;
  preCallLeadMs: number | null;
  preCallLeadLabel: string | null;
  preCallTokenAmount: number;
  firstPostCallSellAt: string | null;
  firstPostCallSellMs: number | null;
  postCallSellDelayMs: number | null;
  postCallSellDelayLabel: string | null;
  acquiredTokenAmount: number;
  soldWithin15mPct: number | null;
  soldWithin1hPct: number | null;
  soldWithin24hPct: number | null;
  soldOverallPct: number | null;
  remainingBalance: number | null;
  remainingBalanceText: string | null;
  verdict: TimingVerdict;
};

const WINDOWS = {
  m15: 15 * 60 * 1000,
  h1: 60 * 60 * 1000,
  h24: 24 * 60 * 60 * 1000,
} as const;

export function formatRelativeDelta(deltaMs: number): string {
  const sign = deltaMs < 0 ? "-" : "+";
  const abs = Math.abs(deltaMs);
  const seconds = Math.floor(abs / 1000);
  if (seconds < 60) return `${sign}${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    const rem = seconds % 60;
    return rem ? `${sign}${minutes}m ${rem}s` : `${sign}${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 48) {
    const rem = minutes % 60;
    return rem ? `${sign}${hours}h ${rem}m` : `${sign}${hours}h`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours ? `${sign}${days}d ${remHours}h` : `${sign}${days}d`;
}

export function formatLeadOrDelay(deltaMs: number | null): string | null {
  if (deltaMs === null) return null;
  return formatRelativeDelta(deltaMs).replace(/^[+-]/, "");
}

function pctOf(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return (part / whole) * 100;
}

export function classifyTradeSide(tokenDeltaRaw: bigint): TradeSide | null {
  if (tokenDeltaRaw > 0n) return "buy";
  if (tokenDeltaRaw < 0n) return "sell";
  return null;
}

export function rawToUiAmount(raw: bigint, decimals: number): number {
  const negative = raw < 0n;
  const abs = negative ? -raw : raw;
  const base = 10 ** decimals;
  const ui = Number(abs) / base;
  return negative ? -ui : ui;
}

export function computeTimingMetrics(input: {
  trades: ClassifiedTrade[];
  callMs: number;
  remainingBalance: number | null;
  remainingBalanceText: string | null;
}): TimingMetrics {
  const trades = [...input.trades].sort((a, b) => a.timestampMs - b.timestampMs);
  const buys = trades.filter((trade) => trade.side === "buy");
  const sells = trades.filter((trade) => trade.side === "sell");
  const preCallBuys = buys.filter((trade) => trade.timestampMs < input.callMs);
  const postCallSells = sells.filter((trade) => trade.timestampMs > input.callMs);
  const earliestPreCallBuy = preCallBuys[0] ?? null;
  const firstPostCallSell = postCallSells[0] ?? null;
  const acquiredTokenAmount = buys.reduce((sum, trade) => sum + trade.tokenAmount, 0);
  const preCallTokenAmount = preCallBuys.reduce((sum, trade) => sum + trade.tokenAmount, 0);

  const soldAfter = (windowMs: number | null) =>
    postCallSells
      .filter((trade) => windowMs === null || trade.timestampMs - input.callMs <= windowMs)
      .reduce((sum, trade) => sum + trade.tokenAmount, 0);

  const remaining = input.remainingBalance;
  const boughtBeforeCall = preCallBuys.length > 0;
  const soldAfterCall = postCallSells.length > 0;
  const heldAfterCall = boughtBeforeCall && (remaining ?? 0) > 0 && !soldAfterCall;

  return {
    boughtBeforeCall,
    soldAfterCall,
    heldAfterCall,
    earliestPreCallBuyAt: earliestPreCallBuy?.iso ?? null,
    earliestPreCallBuyMs: earliestPreCallBuy?.timestampMs ?? null,
    preCallLeadMs: earliestPreCallBuy ? input.callMs - earliestPreCallBuy.timestampMs : null,
    preCallLeadLabel: earliestPreCallBuy
      ? formatLeadOrDelay(input.callMs - earliestPreCallBuy.timestampMs)
      : null,
    preCallTokenAmount,
    firstPostCallSellAt: firstPostCallSell?.iso ?? null,
    firstPostCallSellMs: firstPostCallSell?.timestampMs ?? null,
    postCallSellDelayMs: firstPostCallSell ? firstPostCallSell.timestampMs - input.callMs : null,
    postCallSellDelayLabel: firstPostCallSell
      ? formatLeadOrDelay(firstPostCallSell.timestampMs - input.callMs)
      : null,
    acquiredTokenAmount,
    soldWithin15mPct: pctOf(soldAfter(WINDOWS.m15), acquiredTokenAmount),
    soldWithin1hPct: pctOf(soldAfter(WINDOWS.h1), acquiredTokenAmount),
    soldWithin24hPct: pctOf(soldAfter(WINDOWS.h24), acquiredTokenAmount),
    soldOverallPct: pctOf(
      sells.reduce((sum, trade) => sum + trade.tokenAmount, 0),
      acquiredTokenAmount,
    ),
    remainingBalance: remaining,
    remainingBalanceText: input.remainingBalanceText,
    verdict: verdictFor({
      tradeCount: trades.length,
      boughtBeforeCall,
      soldAfterCall,
      heldAfterCall,
    }),
  };
}

export function verdictFor(input: {
  tradeCount: number;
  boughtBeforeCall: boolean;
  soldAfterCall: boolean;
  heldAfterCall: boolean;
}): TimingVerdict {
  if (input.tradeCount <= 0) return "No Matching Trades Found";
  if (input.boughtBeforeCall && input.soldAfterCall) return "Bought Before & Sold After";
  if (input.heldAfterCall) return "Held After Call";
  if (input.boughtBeforeCall) return "Bought Before Call";
  if (input.soldAfterCall) return "Sold After Call";
  return "No Matching Trades Found";
}

export function buildClassifiedTrade(input: {
  signature: string;
  timestampMs: number;
  side: TradeSide;
  tokenAmount: number;
  tokenAmountRaw: string;
  decimals: number;
  solChange: number | null;
  callMs: number;
}): ClassifiedTrade {
  const relativeMs = input.timestampMs - input.callMs;
  return {
    signature: input.signature,
    timestampMs: input.timestampMs,
    iso: new Date(input.timestampMs).toISOString(),
    side: input.side,
    tokenAmount: input.tokenAmount,
    tokenAmountRaw: input.tokenAmountRaw,
    decimals: input.decimals,
    solChange: input.solChange,
    relativeMs,
    relativeLabel: formatRelativeDelta(relativeMs),
    beforeCall: relativeMs < 0,
    solscanUrl: `https://solscan.io/tx/${input.signature}`,
  };
}
