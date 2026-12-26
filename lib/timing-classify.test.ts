import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildClassifiedTrade,
  classifyTradeSide,
  computeTimingMetrics,
  formatRelativeDelta,
  verdictFor,
} from "./timing-classify.ts";

const CALL_MS = Date.parse("2026-12-23T16:13:28.873Z");

function trade(
  side: "buy" | "sell",
  iso: string,
  amount: number,
): ReturnType<typeof buildClassifiedTrade> {
  return buildClassifiedTrade({
    signature: `${side}-${iso}`,
    timestampMs: Date.parse(iso),
    side,
    tokenAmount: amount,
    tokenAmountRaw: String(amount),
    decimals: 6,
    solChange: side === "buy" ? -1 : 1,
    callMs: CALL_MS,
  });
}

describe("buy/sell delta classification", () => {
  it("classifies positive token deltas as buys and negative deltas as sells", () => {
    assert.equal(classifyTradeSide(10n), "buy");
    assert.equal(classifyTradeSide(-4n), "sell");
    assert.equal(classifyTradeSide(0n), null);
  });

  it("labels trade times relative to the call", () => {
    assert.equal(formatRelativeDelta(-12 * 60 * 1000), "-12m");
    assert.equal(formatRelativeDelta(4 * 60 * 1000), "+4m");
    const buy = trade("buy", "2026-12-23T16:09:55.000Z", 100);
    assert.equal(buy.beforeCall, true);
    assert.equal(buy.relativeLabel, "-3m 33s");
  });

  it("computes pre-call lead, post-call sell delay, and sold percentages", () => {
    const metrics = computeTimingMetrics({
      callMs: CALL_MS,
      remainingBalance: 0,
      remainingBalanceText: "0",
      trades: [
        trade("buy", "2026-12-23T16:09:55.000Z", 100),
        trade("sell", "2026-12-23T16:17:53.000Z", 80),
        trade("sell", "2026-12-23T18:20:00.000Z", 20),
      ],
    });
    assert.equal(metrics.boughtBeforeCall, true);
    assert.equal(metrics.soldAfterCall, true);
    assert.equal(metrics.preCallLeadLabel, "3m 33s");
    assert.equal(metrics.postCallSellDelayLabel, "4m 24s");
    assert.equal(metrics.soldWithin15mPct, 80);
    assert.equal(metrics.soldWithin1hPct, 80);
    assert.equal(metrics.soldWithin24hPct, 100);
    assert.equal(metrics.soldOverallPct, 100);
  });
});

describe("verdict logic", () => {
  it("returns the factual badge for each timing pattern", () => {
    assert.equal(
      verdictFor({ tradeCount: 0, boughtBeforeCall: false, soldAfterCall: false, heldAfterCall: false }),
      "No Matching Trades Found",
    );
    assert.equal(
      verdictFor({ tradeCount: 2, boughtBeforeCall: true, soldAfterCall: true, heldAfterCall: false }),
      "Bought Before & Sold After",
    );
    assert.equal(
      verdictFor({ tradeCount: 1, boughtBeforeCall: true, soldAfterCall: false, heldAfterCall: false }),
      "Bought Before Call",
    );
    assert.equal(
      verdictFor({ tradeCount: 1, boughtBeforeCall: false, soldAfterCall: true, heldAfterCall: false }),
      "Sold After Call",
    );
    assert.equal(
      verdictFor({ tradeCount: 1, boughtBeforeCall: true, soldAfterCall: false, heldAfterCall: true }),
      "Held After Call",
    );
  });

  it("marks a wallet that bought before the call and still holds as Held After Call", () => {
    const metrics = computeTimingMetrics({
      callMs: CALL_MS,
      remainingBalance: 50,
      remainingBalanceText: "50",
      trades: [trade("buy", "2026-12-23T16:00:00.000Z", 50)],
    });
    assert.equal(metrics.verdict, "Held After Call");
  });
});
