"use client";

import { formatUtc, shortAddr } from "@/lib/format";
import type { TimingLookupResult } from "@/lib/timing";
import type { TimingVerdict } from "@/lib/timing-classify";

const VERDICT_STYLE: Record<TimingVerdict, string> = {
  "Bought Before & Sold After": "border-amber-400/50 bg-amber-400/10 text-amber-100",
  "Bought Before Call": "border-sky-400/50 bg-sky-400/10 text-sky-100",
  "Sold After Call": "border-orange-400/50 bg-orange-400/10 text-orange-100",
  "Held After Call": "border-emerald-400/50 bg-emerald-400/10 text-emerald-100",
  "No Matching Trades Found": "border-slate-600 bg-slate-800/60 text-slate-200",
};

function Metric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#10151f] p-4">
      <div className="text-2xl font-semibold tracking-tight text-white">{value}</div>
      <div className="mt-1 text-sm text-slate-300">{label}</div>
      {detail ? <div className="mt-1 text-xs text-slate-500">{detail}</div> : null}
    </div>
  );
}

function pctLabel(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "–";
  return `${value.toFixed(1)}%`;
}

function amountLabel(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "–";
  return value.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

export function CallTimingPanel({ result }: { result: TimingLookupResult }) {
  const handle = result.username ?? shortAddr(result.wallet);
  const tokenLabel = result.tokenSymbol ? `$${result.tokenSymbol}` : shortAddr(result.mint, 6);
  const callMs = result.call.timestampMs;
  const timeline = [
    ...result.trades.map((trade) => ({
      key: trade.signature,
      kind: trade.side,
      at: trade.timestampMs,
      label: trade.side === "buy" ? "Buy" : "Sell",
      detail: `${amountLabel(trade.tokenAmount)} tokens · ${trade.relativeLabel}`,
      href: trade.solscanUrl,
    })),
    {
      key: "call",
      kind: "call" as const,
      at: callMs,
      label: "Call",
      detail: formatUtc(result.call.iso),
      href: result.call.postUrl,
    },
  ].sort((a, b) => a.at - b.at);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-sky-300">Call timing receipt</p>
            <h2 className="mt-2 text-3xl font-semibold text-white">
              {handle} · {tokenLabel}
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-400">
              {result.tokenName ? `${result.tokenName}. ` : ""}
              Wallet{" "}
              <a href={`https://solscan.io/account/${result.wallet}`} target="_blank" rel="noreferrer">
                {shortAddr(result.wallet, 6)}
              </a>
              {result.xUsername ? ` · X @${result.xUsername}` : ""}
            </p>
            <p className="mt-1 break-all font-mono text-xs text-slate-500">{result.mint}</p>
          </div>
          <span className={`rounded-full border px-3 py-1 text-sm font-semibold ${VERDICT_STYLE[result.metrics.verdict]}`}>
            {result.metrics.verdict}
          </span>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label="Pre-call buy lead"
            value={result.metrics.preCallLeadLabel ?? "–"}
            detail={
              result.metrics.earliestPreCallBuyAt
                ? `First pre-call buy ${formatUtc(result.metrics.earliestPreCallBuyAt)}`
                : "No buy before the call in the scanned history"
            }
          />
          <Metric
            label="First sell after call"
            value={result.metrics.postCallSellDelayLabel ?? "–"}
            detail={
              result.metrics.firstPostCallSellAt
                ? formatUtc(result.metrics.firstPostCallSellAt)
                : "No sell after the call in the scanned history"
            }
          />
          <Metric
            label="Sold within 1h"
            value={pctLabel(result.metrics.soldWithin1hPct)}
            detail={`15m ${pctLabel(result.metrics.soldWithin15mPct)} · 24h ${pctLabel(result.metrics.soldWithin24hPct)}`}
          />
          <Metric
            label="Remaining balance"
            value={result.metrics.remainingBalanceText ?? amountLabel(result.metrics.remainingBalance)}
            detail={
              result.trades.length
                ? `Overall sold ${pctLabel(result.metrics.soldOverallPct)} of acquired tokens`
                : "Current wallet balance for this mint"
            }
          />
        </div>

        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Call time</dt>
            <dd className="mt-1 text-sm text-slate-200">
              {formatUtc(result.call.iso)}
              {result.call.postUrl ? (
                <>
                  {" · "}
                  <a href={result.call.postUrl} target="_blank" rel="noreferrer">
                    Open X post
                  </a>
                </>
              ) : null}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Pre-call tokens acquired</dt>
            <dd className="mt-1 text-sm text-slate-200">
              {result.trades.length ? amountLabel(result.metrics.preCallTokenAmount) : "–"}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5">
        <h3 className="text-lg font-semibold text-white">Buy / call / sell timeline</h3>
        <p className="mt-1 text-sm text-slate-400">
          Times are UTC. Relative labels are measured against the call timestamp.
        </p>
        {timeline.length === 1 ? (
          <p className="mt-4 text-sm text-slate-300">
            No matching trades were found for this mint. Scanned {result.scan.signaturesFound} signatures and parsed{" "}
            {result.scan.transactionsParsed} transactions.
          </p>
        ) : (
          <ol className="relative mt-6 space-y-4 border-l border-slate-700 pl-5">
            {timeline.map((item) => (
              <li key={item.key} className="relative">
                <span
                  className={`absolute -left-[1.54rem] mt-1.5 h-3 w-3 rounded-full ${
                    item.kind === "buy"
                      ? "bg-emerald-400"
                      : item.kind === "sell"
                        ? "bg-rose-400"
                        : "bg-sky-300"
                  }`}
                />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="font-semibold text-white">{item.label}</p>
                    <p className="text-sm text-slate-400">{item.detail}</p>
                  </div>
                  {item.href ? (
                    <a href={item.href} target="_blank" rel="noreferrer" className="text-sm">
                      {item.kind === "call" ? "X post" : "Solscan"}
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-white">On-chain trades</h3>
        {result.trades.length === 0 ? (
          <p className="text-sm text-slate-400">No trade rows to list for this mint in the scanned window.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-800">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-[#10151f] text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">When</th>
                  <th className="px-3 py-2">Vs call</th>
                  <th className="px-3 py-2">Side</th>
                  <th className="px-3 py-2 text-right">Tokens</th>
                  <th className="px-3 py-2 text-right">SOL change</th>
                  <th className="px-3 py-2">Tx</th>
                </tr>
              </thead>
              <tbody>
                {result.trades.map((trade) => (
                  <tr key={trade.signature} className="border-t border-slate-800">
                    <td className="px-3 py-2 text-slate-300">{formatUtc(trade.iso)}</td>
                    <td className="px-3 py-2">{trade.relativeLabel}</td>
                    <td className="px-3 py-2 capitalize">{trade.side}</td>
                    <td className="px-3 py-2 text-right">{amountLabel(trade.tokenAmount)}</td>
                    <td className="px-3 py-2 text-right">
                      {trade.solChange === null ? "–" : trade.solChange.toFixed(4)}
                    </td>
                    <td className="px-3 py-2">
                      <a href={trade.solscanUrl} target="_blank" rel="noreferrer">
                        {shortAddr(trade.signature, 4)}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5">
        <h3 className="text-lg font-semibold text-white">Data coverage</h3>
        <p className="mt-3 text-sm text-slate-300">{result.coverage}</p>
        <p className="mt-3 text-sm text-slate-400">{result.disclaimer}</p>
        <ul className="mt-3 space-y-1 text-xs text-slate-400">
          {result.notes.map((item) => (
            <li key={`${item.source}-${item.detail}`}>
              <span className={item.ok ? "text-emerald-400" : "text-amber-300"}>{item.source}</span>
              {": "}
              {item.detail}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">Fetched {formatUtc(result.fetchedAt)}.</p>
      </section>
    </div>
  );
}
