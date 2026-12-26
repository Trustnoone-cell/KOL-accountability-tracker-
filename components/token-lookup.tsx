"use client";

import { formatCount, formatUtc, pct, usd } from "@/lib/format";
import { STATUS_COLOR, STATUS_LABEL, STATUS_RULES } from "@/lib/status";
import type { CaLookupResult, CoinStatus } from "@/lib/types";

function StatusPill({ status }: { status: CoinStatus }) {
  return (
    <span
      className="inline-flex rounded-full px-2 py-0.5 text-xs font-semibold text-slate-950"
      style={{ background: STATUS_COLOR[status] }}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

function Metric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#10151f] p-4">
      <div className="text-2xl font-semibold tracking-tight text-white">{value}</div>
      <div className="mt-1 text-sm text-slate-300">{label}</div>
      {detail ? <div className="mt-1 text-xs text-slate-500">{detail}</div> : null}
    </div>
  );
}

function priceLabel(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "–";
  if (value >= 1) return usd(value);
  if (value >= 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toPrecision(4)}`;
}

export function TokenLookupPanel({
  result,
  onOpenTrader,
  onCheckTiming,
}: {
  result: CaLookupResult;
  onOpenTrader: (handle: string) => void;
  onCheckTiming: (query: string, mint: string, call?: string) => void;
}) {
  const token = result.token;
  const holdingMatches = result.matches.filter((row) => row.currentlyHolding);
  const historyOnly = result.matches.filter((row) => !row.currentlyHolding && row.inTrackedHistory);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="flex items-start gap-4">
            {token.logoUrl ? (
              // External token logos come from DexScreener or pump.fun CDNs.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={token.logoUrl}
                alt=""
                className="h-16 w-16 rounded-2xl border border-slate-800 bg-[#10151f] object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-800 bg-[#10151f] text-lg font-semibold text-slate-300">
                {(token.symbol ?? "?").slice(0, 3)}
              </div>
            )}
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-sky-300">Token receipt</p>
              <h2 className="mt-2 text-3xl font-semibold text-white">
                {token.symbol ? `$${token.symbol}` : "Unnamed token"}
                {token.name ? <span className="ml-2 text-lg font-normal text-slate-400">{token.name}</span> : null}
              </h2>
              <p className="mt-2 break-all font-mono text-xs text-slate-500">{token.mint}</p>
            </div>
          </div>
          <StatusPill status={token.status} />
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Price" value={priceLabel(token.priceUsd)} />
          <Metric label="Market cap" value={usd(token.mc)} />
          <Metric label="Liquidity" value={token.liq === null ? "–" : usd(token.liq)} />
          <Metric
            label="24h volume"
            value={usd(token.vol24h)}
            detail={token.chg24h === null ? undefined : `24h change ${pct(token.chg24h)}`}
          />
        </div>

        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Pair / created</dt>
            <dd className="mt-1 text-sm text-slate-200">
              {token.dexId ?? "No DexScreener pair"}
              {token.quoteSymbol ? ` / ${token.quoteSymbol}` : ""}
              {token.pairCreatedAt ? ` · ${formatUtc(token.pairCreatedAt)}` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Tracked KOL holdings</dt>
            <dd className="mt-1 text-sm text-slate-200">
              {result.holdingCount} of {result.trackedKolCount} tracked KOLs currently hold this token
            </dd>
          </div>
        </dl>

        {token.note ? <p className="mt-4 text-sm text-slate-400">{token.note}</p> : null}

        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          {token.pairUrl ? (
            <a href={token.pairUrl} target="_blank" rel="noreferrer">
              DexScreener
            </a>
          ) : (
            <span className="text-slate-500">DexScreener: no pair</span>
          )}
          <a href={token.pumpfunUrl} target="_blank" rel="noreferrer">
            pump.fun
          </a>
          <a href={token.solscanUrl} target="_blank" rel="noreferrer">
            Solscan
          </a>
          <button
            type="button"
            onClick={() => onCheckTiming("", result.mint)}
            className="rounded-full border border-slate-700 px-3 py-1 text-sm text-slate-200 hover:border-sky-400"
          >
            Check Call Timing
          </button>
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-white">Tracked KOL matches</h3>
          <p className="mt-1 text-sm text-slate-400">
            {result.historyCount
              ? `${result.historyCount} tracked handle${result.historyCount === 1 ? "" : "s"} have this mint in Kabal history or curated receipts.`
              : "None of the tracked handles have this mint in Kabal history or curated receipts."}
          </p>
        </div>

        {result.matches.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#10151f] p-5 text-sm text-slate-300">
            No tracked KOL currently holds this token or lists it in tracked history. The live token card above is still
            shown so the contract lookup remains useful.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {[...holdingMatches, ...historyOnly].map((match) => (
              <article key={match.username} className="rounded-2xl border border-slate-800 bg-[#0d121b] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-xl font-semibold text-white">{match.username}</h4>
                    <p className="mt-1 text-sm text-slate-400">
                      {formatCount(match.followers)} pump.fun followers
                      {match.xUsername ? ` · X @${match.xUsername}` : ""}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs ${
                      match.currentlyHolding
                        ? "border border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                        : "border border-slate-700 text-slate-300"
                    }`}
                  >
                    {match.currentlyHolding ? "Holding now" : "In tracked history"}
                  </span>
                </div>
                <ul className="mt-3 space-y-1 text-sm text-slate-300">
                  {match.heldAmount ? <li>Current balance: {match.heldAmount}</li> : null}
                  {match.historyPosition ? <li>History position: {match.historyPosition}</li> : null}
                  {match.matchReasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenTrader(match.username)}
                    className="rounded-full bg-sky-400 px-3 py-1.5 text-sm font-semibold text-slate-950 hover:bg-sky-300"
                  >
                    Open KOL receipt
                  </button>
                  <button
                    type="button"
                    onClick={() => onCheckTiming(match.username, result.mint)}
                    className="rounded-full border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:border-sky-400"
                  >
                    Check Call Timing
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5">
        <h3 className="text-lg font-semibold text-white">Data coverage</h3>
        <p className="mt-3 text-sm text-slate-300">{result.coverage}</p>
        <p className="mt-3 text-sm text-slate-400">{result.disclaimer}</p>
        <p className="mt-2 text-xs text-slate-500">Checked handles: {result.checkedKols.join(", ")}.</p>
        <ul className="mt-3 space-y-1 text-xs text-slate-400">
          {result.notes.map((item) => (
            <li key={`${item.source}-${item.detail}`}>
              <span className={item.ok ? "text-emerald-400" : "text-amber-300"}>{item.source}</span>
              {": "}
              {item.detail}
            </li>
          ))}
        </ul>
        <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-slate-500">
          {STATUS_RULES.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">Fetched {formatUtc(result.fetchedAt)}.</p>
      </section>
    </div>
  );
}
