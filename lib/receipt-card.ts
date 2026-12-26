import { pct, usd } from "./format";
import { STATUS_LABEL } from "./status";
import { computeTrackRecord } from "./track-record";
import type { TimingLookupResult } from "./timing";
import type { CaLookupResult, LookupResult } from "./types";

export const RECEIPT_WIDTH = 1200;
export const RECEIPT_HEIGHT = 675;

const BG = "#07090d";
const PANEL = "#10151f";
const LINE = "#1e293b";
const TEXT = "#f8fafc";
const MUTED = "#94a3b8";
const SKY = "#7dd3fc";
const GREEN = "#22c55e";
const AMBER = "#f59e0b";
const RED = "#ef4444";

function traderLabel(result: LookupResult): string {
  return result.profile.username ?? result.profile.wallet;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  const ellipsize = (value: string) => {
    let next = value.replace(/[.,;:]?$/, "");
    while (next && ctx.measureText(`${next}…`).width > maxWidth) {
      next = next.slice(0, -1).trimEnd();
    }
    return `${next}…`;
  };

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    current = word;
    if (lines.length === maxLines) {
      lines[maxLines - 1] = ellipsize(lines[maxLines - 1] ?? "");
      return lines;
    }
  }
  if (current) {
    if (lines.length < maxLines) lines.push(current);
    else lines[maxLines - 1] = ellipsize(`${lines[maxLines - 1] ?? ""} ${current}`.trim());
  }
  return lines;
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function metricBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
) {
  ctx.fillStyle = PANEL;
  drawRoundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = TEXT;
  ctx.font = "700 28px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(value, x + 16, y + 40);
  ctx.fillStyle = MUTED;
  ctx.font = "500 15px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(label, x + 16, y + 66);
}

function drawHeader(ctx: CanvasRenderingContext2D, stamp: string) {
  ctx.fillStyle = SKY;
  ctx.font = "700 18px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("KOL ACCOUNTABILITY RECEIPT", 48, 52);
  ctx.fillStyle = MUTED;
  ctx.font = "500 16px ui-sans-serif, system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(stamp, RECEIPT_WIDTH - 48, 52);
  ctx.textAlign = "left";
}

function drawFooter(ctx: CanvasRenderingContext2D) {
  ctx.strokeStyle = LINE;
  ctx.beginPath();
  ctx.moveTo(48, 628);
  ctx.lineTo(RECEIPT_WIDTH - 48, 628);
  ctx.stroke();
  ctx.fillStyle = MUTED;
  ctx.font = "500 15px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("kol-accountability-tracker.netlify.app  •  Live pump.fun + DexScreener data", 48, 654);
}

function survivalRate(result: LookupResult): string {
  const record = computeTrackRecord(result);
  if (record.total <= 0) return "–";
  return `${record.percents.active.toFixed(0)}%`;
}

export function drawSingleReceipt(canvas: HTMLCanvasElement, result: LookupResult, now = new Date()) {
  canvas.width = RECEIPT_WIDTH;
  canvas.height = RECEIPT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available.");

  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, RECEIPT_WIDTH, RECEIPT_HEIGHT);
  drawHeader(ctx, now.toISOString().replace("T", " ").slice(0, 16) + " UTC");

  ctx.fillStyle = TEXT;
  ctx.font = "700 42px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(traderLabel(result), 48, 112);

  const record = computeTrackRecord(result);
  const boxes = [
    ["Tracked coins", String(record.total)],
    ["Active", String(record.counts.active)],
    ["Down / Low Liq", String(record.counts.down)],
    ["Collapsed", String(record.counts.collapsed)],
    ["Survival rate", survivalRate(result)],
    ["Median MC", usd(record.medianMc)],
    ["Top MC", usd(record.topMc)],
  ] as const;

  boxes.forEach(([label, value], index) => {
    const col = index % 4;
    const row = Math.floor(index / 4);
    metricBox(ctx, 48 + col * 276, 140 + row * 92, 260, 80, label, value);
  });

  ctx.fillStyle = SKY;
  ctx.font = "700 16px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("LIVE TAKEAWAYS", 48, 348);
  ctx.fillStyle = TEXT;
  ctx.font = "500 17px ui-sans-serif, system-ui, sans-serif";
  let takeawayY = 378;
  record.takeaways.slice(0, 3).forEach((item) => {
    const lines = wrapText(ctx, item, 1100, 3);
    lines.forEach((line, lineIndex) => {
      ctx.fillText(`${lineIndex === 0 ? "• " : "  "}${line}`, 48, takeawayY + lineIndex * 22);
    });
    takeawayY += lines.length * 22 + 16;
  });

  ctx.fillStyle = GREEN;
  ctx.fillRect(48, 600, 18, 8);
  ctx.fillStyle = AMBER;
  ctx.fillRect(70, 600, 18, 8);
  ctx.fillStyle = RED;
  ctx.fillRect(92, 600, 18, 8);

  drawFooter(ctx);
}

export function drawCompareReceipt(
  canvas: HTMLCanvasElement,
  left: LookupResult,
  right: LookupResult,
  now = new Date(),
) {
  canvas.width = RECEIPT_WIDTH;
  canvas.height = RECEIPT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available.");

  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, RECEIPT_WIDTH, RECEIPT_HEIGHT);
  drawHeader(ctx, now.toISOString().replace("T", " ").slice(0, 16) + " UTC");

  ctx.fillStyle = TEXT;
  ctx.font = "700 36px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(`${traderLabel(left)}  vs  ${traderLabel(right)}`, 48, 108);

  const a = computeTrackRecord(left);
  const b = computeTrackRecord(right);
  const rows: Array<[string, string, string]> = [
    ["Tracked coins", String(a.total), String(b.total)],
    ["Active / Down / Collapsed", `${a.counts.active} / ${a.counts.down} / ${a.counts.collapsed}`, `${b.counts.active} / ${b.counts.down} / ${b.counts.collapsed}`],
    ["Survival rate", survivalRate(left), survivalRate(right)],
    ["Median MC", usd(a.medianMc), usd(b.medianMc)],
    ["Top MC", usd(a.topMc), usd(b.topMc)],
  ];

  ctx.fillStyle = PANEL;
  drawRoundRect(ctx, 48, 128, 1104, 250, 16);
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.stroke();

  ctx.fillStyle = MUTED;
  ctx.font = "600 14px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("METRIC", 72, 158);
  ctx.fillText(traderLabel(left).toUpperCase(), 430, 158);
  ctx.fillText(traderLabel(right).toUpperCase(), 800, 158);

  rows.forEach((row, index) => {
    const y = 196 + index * 34;
    ctx.fillStyle = MUTED;
    ctx.font = "500 16px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText(row[0], 72, y);
    ctx.fillStyle = TEXT;
    ctx.font = "700 18px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText(row[1], 430, y);
    ctx.fillText(row[2], 800, y);
  });

  ctx.fillStyle = SKY;
  ctx.font = "700 16px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("LIVE TAKEAWAYS", 48, 412);

  ctx.fillStyle = TEXT;
  ctx.font = "500 16px ui-sans-serif, system-ui, sans-serif";
  const compareTakeaways = [
    `${traderLabel(left)}: ${a.takeaways[0] ?? "No takeaway available."}`,
    `${traderLabel(right)}: ${b.takeaways[0] ?? "No takeaway available."}`,
    a.takeaways[1] ? `${traderLabel(left)}: ${a.takeaways[1]}` : null,
  ].filter((item): item is string => Boolean(item));
  let compareY = 444;
  for (const item of compareTakeaways) {
    const lines = wrapText(ctx, item, 1100, 3);
    lines.forEach((line, index) => {
      ctx.fillText(line, 48, compareY + index * 22);
    });
    compareY += lines.length * 22 + 14;
    if (compareY > 610) break;
  }

  drawFooter(ctx);
}

function priceLabel(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "–";
  if (value >= 1) return usd(value);
  if (value >= 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toPrecision(4)}`;
}

export function drawTokenReceipt(canvas: HTMLCanvasElement, result: CaLookupResult, now = new Date()) {
  canvas.width = RECEIPT_WIDTH;
  canvas.height = RECEIPT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available.");

  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, RECEIPT_WIDTH, RECEIPT_HEIGHT);
  drawHeader(ctx, now.toISOString().replace("T", " ").slice(0, 16) + " UTC");

  const token = result.token;
  ctx.fillStyle = TEXT;
  ctx.font = "700 42px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(token.symbol ? `$${token.symbol}` : "Token receipt", 48, 112);
  ctx.fillStyle = MUTED;
  ctx.font = "500 18px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(token.name ?? "Unnamed token", 48, 142);
  ctx.font = "500 14px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(token.mint, 48, 168);

  const boxes = [
    ["Price", priceLabel(token.priceUsd)],
    ["Market cap", usd(token.mc)],
    ["Liquidity", token.liq === null ? "–" : usd(token.liq)],
    ["24h volume", usd(token.vol24h)],
    ["24h change", pct(token.chg24h)],
    ["Status", STATUS_LABEL[token.status]],
    ["KOLs holding", `${result.holdingCount} / ${result.trackedKolCount}`],
  ] as const;

  boxes.forEach(([label, value], index) => {
    const col = index % 4;
    const row = Math.floor(index / 4);
    metricBox(ctx, 48 + col * 276, 196 + row * 92, 260, 80, label, value);
  });

  ctx.fillStyle = SKY;
  ctx.font = "700 16px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("TRACKED KOL MATCHES", 48, 400);
  ctx.fillStyle = TEXT;
  ctx.font = "500 17px ui-sans-serif, system-ui, sans-serif";
  const summary = `${result.holdingCount} of ${result.trackedKolCount} tracked KOLs currently hold this token.`;
  ctx.fillText(summary, 48, 430);

  const matchLine =
    result.matches.length === 0
      ? "No featured handles currently hold this token or list it in tracked history."
      : result.matches
          .slice(0, 6)
          .map((match) => `${match.username}${match.currentlyHolding ? " (holding)" : " (history)"}`)
          .join("  ·  ");
  wrapText(ctx, matchLine, 1100, 2).forEach((line, index) => {
    ctx.fillText(line, 48, 460 + index * 22);
  });

  ctx.fillStyle = MUTED;
  ctx.font = "500 14px ui-sans-serif, system-ui, sans-serif";
  wrapText(ctx, result.disclaimer, 1100, 2).forEach((line, index) => {
    ctx.fillText(line, 48, 520 + index * 20);
  });

  ctx.fillStyle = GREEN;
  ctx.fillRect(48, 600, 18, 8);
  ctx.fillStyle = AMBER;
  ctx.fillRect(70, 600, 18, 8);
  ctx.fillStyle = RED;
  ctx.fillRect(92, 600, 18, 8);

  drawFooter(ctx);
}

export function drawTimingReceipt(canvas: HTMLCanvasElement, result: TimingLookupResult, now = new Date()) {
  canvas.width = RECEIPT_WIDTH;
  canvas.height = RECEIPT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available.");

  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, RECEIPT_WIDTH, RECEIPT_HEIGHT);
  drawHeader(ctx, now.toISOString().replace("T", " ").slice(0, 16) + " UTC");

  const handle = result.username ?? result.wallet;
  ctx.fillStyle = TEXT;
  ctx.font = "700 36px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(`${handle} · ${result.tokenSymbol ? `$${result.tokenSymbol}` : "Token"}`, 48, 108);
  ctx.fillStyle = MUTED;
  ctx.font = "500 16px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(`Call ${result.call.iso.replace("T", " ").slice(0, 19)} UTC`, 48, 138);

  ctx.fillStyle = SKY;
  ctx.font = "700 20px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(result.metrics.verdict, 48, 172);

  const boxes = [
    ["Pre-call lead", result.metrics.preCallLeadLabel ?? "–"],
    ["Sell after call", result.metrics.postCallSellDelayLabel ?? "–"],
    ["Sold within 1h", result.metrics.soldWithin1hPct === null ? "–" : `${result.metrics.soldWithin1hPct.toFixed(1)}%`],
    ["Remaining", result.metrics.remainingBalanceText ?? "–"],
  ] as const;

  boxes.forEach(([label, value], index) => {
    metricBox(ctx, 48 + index * 276, 196, 260, 80, label, value);
  });

  ctx.fillStyle = SKY;
  ctx.font = "700 16px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("TIMELINE", 48, 312);
  ctx.fillStyle = TEXT;
  ctx.font = "500 16px ui-sans-serif, system-ui, sans-serif";
  const lines =
    result.trades.length === 0
      ? [
          `No matching trades found. Scanned ${result.scan.signaturesFound} signatures and parsed ${result.scan.transactionsParsed} transactions.`,
        ]
      : result.trades.slice(0, 6).map((trade) => {
          const side = trade.side === "buy" ? "Buy" : "Sell";
          return `${trade.relativeLabel}  ${side}  ${trade.tokenAmount.toLocaleString("en-US", { maximumFractionDigits: 4 })} tokens`;
        });
  lines.forEach((line, index) => {
    ctx.fillText(line, 48, 344 + index * 26);
  });

  ctx.fillStyle = MUTED;
  ctx.font = "500 14px ui-sans-serif, system-ui, sans-serif";
  wrapText(ctx, result.disclaimer, 1100, 2).forEach((line, index) => {
    ctx.fillText(line, 48, 530 + index * 20);
  });

  drawFooter(ctx);
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error("Could not encode the receipt card."));
      else resolve(blob);
    }, "image/png");
  });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function canCopyPng(): boolean {
  return typeof ClipboardItem !== "undefined" && Boolean(navigator.clipboard?.write);
}
