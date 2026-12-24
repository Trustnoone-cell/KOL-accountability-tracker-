"use client";

import { STATUS_COLOR, STATUS_LABEL, countByStatus } from "@/lib/status";
import { usd } from "@/lib/format";
import type { CoinRecord, CoinStatus } from "@/lib/types";

type Part = { key: CoinStatus; label: string; value: number };

function partsFromCoins(coins: CoinRecord[]): Part[] {
  const counts = countByStatus(coins);
  return (["collapsed", "down", "active", "unpriced"] as CoinStatus[]).map((key) => ({
    key,
    label: STATUS_LABEL[key],
    value: counts[key],
  }));
}

export function StatusLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-400">
      {(Object.keys(STATUS_LABEL) as CoinStatus[]).map((key) => (
        <span key={key} className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: STATUS_COLOR[key] }} />
          {STATUS_LABEL[key]}
        </span>
      ))}
    </div>
  );
}

export function OutcomeDonut({ coins, caption }: { coins: CoinRecord[]; caption: string }) {
  const parts = partsFromCoins(coins);
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const collapsed = parts.find((part) => part.key === "collapsed")?.value ?? 0;
  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 88;
  const inner = 58;
  const visible = parts.filter((part) => part.value > 0 && total > 0);
  const arcs = visible.map((part, index) => {
    const startShare = visible.slice(0, index).reduce((sum, item) => sum + item.value, 0) / total;
    const sweep = (part.value / total) * Math.PI * 2;
    const a0 = -Math.PI / 2 + startShare * Math.PI * 2;
    const a1 = a0 + sweep;
    const large = sweep > Math.PI ? 1 : 0;
    const x0 = cx + radius * Math.cos(a0);
    const y0 = cy + radius * Math.sin(a0);
    const x1 = cx + radius * Math.cos(a1);
    const y1 = cy + radius * Math.sin(a1);
    const xi1 = cx + inner * Math.cos(a1);
    const yi1 = cy + inner * Math.sin(a1);
    const xi0 = cx + inner * Math.cos(a0);
    const yi0 = cy + inner * Math.sin(a0);
    const full = sweep >= Math.PI * 2 - 1e-6;
    const d = full
      ? `M ${cx + radius} ${cy} A ${radius} ${radius} 0 1 1 ${cx - radius} ${cy} A ${radius} ${radius} 0 1 1 ${cx + radius} ${cy} M ${cx + inner} ${cy} A ${inner} ${inner} 0 1 0 ${cx - inner} ${cy} A ${inner} ${inner} 0 1 0 ${cx + inner} ${cy}`
      : `M ${x0} ${y0} A ${radius} ${radius} 0 ${large} 1 ${x1} ${y1} L ${xi1} ${yi1} A ${inner} ${inner} 0 ${large} 0 ${xi0} ${yi0} Z`;
    return { part, d };
  });

  return (
    <div className="flex flex-col items-center gap-3">
      <svg viewBox={`0 0 ${size} ${size}`} className="h-52 w-52" role="img" aria-label={caption}>
        {arcs.map((arc) => (
          <path key={arc.part.key} d={arc.d} fill={STATUS_COLOR[arc.part.key]} fillRule="evenodd" />
        ))}
        <text x={cx} y={cy - 4} textAnchor="middle" fill="#f8fafc" fontSize="28" fontWeight="700">
          {total === 0 ? "0%" : `${((collapsed / total) * 100).toFixed(0)}%`}
        </text>
        <text x={cx} y={cy + 18} textAnchor="middle" fill="#94a3b8" fontSize="11">
          collapsed
        </text>
      </svg>
      <p className="text-center text-xs text-slate-400">{caption}</p>
      <StackBar coins={coins} />
    </div>
  );
}

export function StackBar({ coins, title }: { coins: CoinRecord[]; title?: string }) {
  const parts = partsFromCoins(coins).filter((part) => part.value > 0);
  const total = coins.length;
  return (
    <div className="w-full">
      {title ? <div className="mb-2 text-sm text-slate-400">{title}</div> : null}
      <div className="flex h-8 overflow-hidden rounded-md bg-slate-800">
        {parts.map((part) => (
          <div
            key={part.key}
            className="flex items-center justify-center text-xs font-semibold text-white"
            style={{ width: `${(part.value / Math.max(total, 1)) * 100}%`, background: STATUS_COLOR[part.key] }}
            title={`${part.label}: ${part.value}`}
          >
            {part.value / Math.max(total, 1) >= 0.1 ? part.value : ""}
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-300">
        {parts.map((part) => (
          <span key={part.key}>
            {part.label}: {part.value}
          </span>
        ))}
      </div>
    </div>
  );
}

export function EntryDropChart({ coins }: { coins: CoinRecord[] }) {
  const rows = coins.filter((coin) => coin.entryMc !== null && (coin.mc !== null || coin.kabalMcNow !== null));
  if (rows.length === 0) {
    return <p className="text-sm text-slate-400">No entry market caps are available for this trader.</p>;
  }
  const maxV = Math.max(...rows.map((row) => row.entryMc ?? 0), 1);

  return (
    <div className="space-y-3">
      {rows.map((coin) => {
        const now = coin.mc ?? coin.kabalMcNow ?? 0;
        const entry = coin.entryMc ?? 0;
        const change = entry === 0 ? 0 : ((now - entry) / entry) * 100;
        return (
          <div key={coin.mint} className="grid grid-cols-[7.5rem_1fr_7.5rem] items-center gap-3 text-sm">
            <div className="truncate text-right text-slate-200">${coin.symbol}</div>
            <div className="space-y-1">
              <div className="h-2.5 rounded bg-sky-500" style={{ width: `${Math.max(2, (entry / maxV) * 100)}%` }} />
              <div
                className="h-2.5 rounded"
                style={{
                  width: `${Math.max(2, (now / maxV) * 100)}%`,
                  background: STATUS_COLOR[coin.status],
                }}
              />
            </div>
            <div className="text-xs text-slate-400">
              <div>
                {usd(entry)} → {usd(now)}
              </div>
              <div className={change < 0 ? "text-red-400" : "text-emerald-400"}>
                {change > 0 ? "+" : ""}
                {change.toFixed(1)}%
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function McLiqChart({ coins }: { coins: CoinRecord[] }) {
  const rows = coins.filter((coin) => coin.mc !== null).slice(0, 20);
  if (rows.length === 0) {
    return <p className="text-sm text-slate-400">No USD market caps are available to chart.</p>;
  }
  const maxV = Math.max(...rows.map((row) => Math.max(row.mc ?? 0, row.liq ?? 0)), 1);

  return (
    <div className="space-y-3">
      {rows.map((coin) => (
        <div key={coin.mint} className="grid grid-cols-[7.5rem_1fr_6.5rem] items-center gap-3 text-sm">
          <div className="truncate text-right text-slate-200">${coin.symbol}</div>
          <div className="space-y-1">
            <div
              className="h-2.5 rounded"
              style={{
                width: `${Math.max(2, ((coin.mc ?? 0) / maxV) * 100)}%`,
                background: STATUS_COLOR[coin.status],
              }}
            />
            <div
              className="h-2.5 rounded bg-violet-500"
              style={{ width: `${Math.max(2, ((coin.liq ?? 0) / maxV) * 100)}%` }}
            />
          </div>
          <div className="text-xs text-slate-400">
            <div>MC {usd(coin.mc)}</div>
            <div>Liq {usd(coin.liq)}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
