"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { CallTimingPanel } from "@/components/call-timing";
import { CoinGraph } from "@/components/coin-graph";
import {
  EntryDropChart,
  McLiqChart,
  OutcomeDonut,
  StackBar,
  StatusLegend,
} from "@/components/charts";
import { FeaturedBoard } from "@/components/featured-board";
import { ShareActions } from "@/components/share-actions";
import { TokenLookupPanel } from "@/components/token-lookup";
import { CompareTrackRecord, TrackRecordBreakdown } from "@/components/track-record";
import { TraderOverview } from "@/components/trader-overview";
import { FEATURED } from "@/data/featured";
import { formatCount, formatUtc, looksLikeContractQuery, normalizeQuery, shortAddr, usd } from "@/lib/format";
import {
  absoluteShareUrl,
  caSharePath,
  comparePickPath,
  compareSharePath,
  detectSharePath,
  parseShareSearchParams,
  timingFormPath,
  timingSharePath,
  traderSharePath,
} from "@/lib/share";
import { STATUS_COLOR, STATUS_LABEL, STATUS_RULES, countByStatus, graphCoins } from "@/lib/status";
import { truncateBio } from "@/lib/track-record";
import type { TimingLookupResult } from "@/lib/timing";
import type { CaLookupResult, CoinRecord, CoinStatus, CompareResult, LookupResult } from "@/lib/types";

type SearchMode = "auto" | "kol" | "ca" | "timing";

type SortKey = "date" | "mc" | "liq";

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

function SourceNotes({ result }: { result: LookupResult }) {
  return (
    <div className="space-y-2">
      <p className="text-sm text-slate-300">{result.coverage}</p>
      <ul className="space-y-1 text-xs text-slate-400">
        {result.notes.map((item) => (
          <li key={`${item.source}-${item.detail}`}>
            <span className={item.ok ? "text-emerald-400" : "text-amber-300"}>{item.source}</span>
            {": "}
            {item.detail}
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-500">Fetched {formatUtc(result.fetchedAt)}.</p>
    </div>
  );
}

function CoinInspector({
  coin,
  traderQuery,
  onCheckTiming,
}: {
  coin: CoinRecord;
  traderQuery: string;
  onCheckTiming: (query: string, mint: string, call?: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-[#10151f] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold text-white">
            ${coin.symbol}
            {coin.name ? <span className="ml-2 text-base font-normal text-slate-400">{coin.name}</span> : null}
          </h3>
          <p className="mt-1 font-mono text-xs text-slate-500">{coin.mint}</p>
        </div>
        <StatusPill status={coin.status} />
      </div>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-500">Market cap</dt>
          <dd>{usd(coin.mc)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-500">Liquidity</dt>
          <dd>{coin.liq === null ? "–" : usd(coin.liq)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-500">24h change</dt>
          <dd>{coin.chg24h === null ? "–" : `${coin.chg24h.toFixed(2)}%`}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-500">24h volume</dt>
          <dd>{usd(coin.vol24h)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-500">Entry MC</dt>
          <dd>{coin.entryMcText ?? usd(coin.entryMc)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-500">Kabal MC now</dt>
          <dd>{coin.kabalMcNowText ?? "–"}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-500">Position / held</dt>
          <dd>
            {coin.position}
            {coin.held ? ` · ${coin.held}` : ""}
            {coin.solIn ? ` · ${coin.solIn} SOL in` : ""}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-500">Pair</dt>
          <dd>
            {coin.dexId ?? "–"}
            {coin.quoteSymbol ? ` / ${coin.quoteSymbol}` : ""}
          </dd>
        </div>
      </dl>
      {coin.rugcheck ? (
        <p className="mt-4 text-sm text-slate-300">
          RugCheck score {coin.rugcheck.score ?? "–"}
          {coin.rugcheck.scoreNormalised !== null ? ` (normalized ${coin.rugcheck.scoreNormalised})` : ""}
          {coin.rugcheck.risks.length ? ` · ${coin.rugcheck.risks.join(", ")}` : " · no risks listed"}
        </p>
      ) : (
        <p className="mt-4 text-sm text-slate-500">RugCheck summary was not loaded for this coin.</p>
      )}
      {coin.note ? <p className="mt-3 text-sm text-slate-400">{coin.note}</p> : null}
      <div className="mt-4 flex flex-wrap gap-3 text-sm">
        {coin.pairUrl ? (
          <a href={coin.pairUrl} target="_blank" rel="noreferrer">
            DexScreener
          </a>
        ) : (
          <span className="text-slate-500">DexScreener: no pair</span>
        )}
        <a href={coin.pumpfunUrl} target="_blank" rel="noreferrer">
          pump.fun
        </a>
        <a href={`https://rugcheck.xyz/tokens/${coin.mint}`} target="_blank" rel="noreferrer">
          RugCheck
        </a>
        <a href={`https://solscan.io/token/${coin.mint}`} target="_blank" rel="noreferrer">
          Solscan
        </a>
        <button
          type="button"
          onClick={() => onCheckTiming(traderQuery, coin.mint)}
          className="rounded-full border border-slate-700 px-3 py-1 text-sm text-slate-200 hover:border-sky-400"
        >
          Check Call Timing
        </button>
      </div>
    </div>
  );
}

function CoinTable({
  coins,
  onSelect,
}: {
  coins: CoinRecord[];
  onSelect: (mint: string) => void;
}) {
  const [filter, setFilter] = useState<"all" | CoinStatus>("all");
  const [sort, setSort] = useState<SortKey>("date");
  const counts = countByStatus(coins);

  const rows = useMemo(() => {
    const list = coins.filter((coin) => filter === "all" || coin.status === filter);
    const sorted = [...list];
    if (sort === "date") {
      sorted.sort((a, b) => (b.boughtAtMs ?? b.pairCreatedAtMs ?? 0) - (a.boughtAtMs ?? a.pairCreatedAtMs ?? 0));
    }
    if (sort === "mc") sorted.sort((a, b) => (b.mc ?? -1) - (a.mc ?? -1));
    if (sort === "liq") sorted.sort((a, b) => (b.liq ?? -1) - (a.liq ?? -1));
    return sorted;
  }, [coins, filter, sort]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2">
          {(["all", "collapsed", "down", "active", "unpriced"] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full border px-3 py-1 text-xs ${
                filter === key ? "border-sky-400 bg-sky-400/10 text-sky-200" : "border-slate-700 text-slate-300"
              }`}
            >
              {key === "all" ? `All (${coins.length})` : `${STATUS_LABEL[key]} (${counts[key]})`}
            </button>
          ))}
        </div>
        <label className="text-xs text-slate-400">
          Sort{" "}
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
            className="ml-2 rounded-md border border-slate-700 bg-[#0b1018] px-2 py-1 text-slate-200"
          >
            <option value="date">Newest first</option>
            <option value="mc">Market cap</option>
            <option value="liq">Liquidity</option>
          </select>
        </label>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-800">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-[#10151f] text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Coin</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2 text-right">MC</th>
              <th className="px-3 py-2 text-right">Liq</th>
              <th className="px-3 py-2 text-right">24h</th>
              <th className="px-3 py-2">Links</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((coin) => (
              <tr key={coin.mint} className="border-t border-slate-800">
                <td className="px-3 py-2">
                  <button type="button" className="text-sky-300 hover:underline" onClick={() => onSelect(coin.mint)}>
                    ${coin.symbol}
                  </button>
                </td>
                <td className="px-3 py-2">
                  <StatusPill status={coin.status} />
                </td>
                <td className="px-3 py-2 text-slate-400">{formatUtc(coin.boughtAt ?? coin.pairCreatedAt)}</td>
                <td className="px-3 py-2 text-right">{usd(coin.mc)}</td>
                <td className="px-3 py-2 text-right">{usd(coin.liq)}</td>
                <td className="px-3 py-2 text-right">
                  {coin.chg24h === null ? "–" : `${coin.chg24h.toFixed(1)}%`}
                </td>
                <td className="px-3 py-2">
                  {coin.pairUrl ? (
                    <a href={coin.pairUrl} target="_blank" rel="noreferrer">
                      Chart
                    </a>
                  ) : (
                    "–"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TraderPanel({
  result,
  onCheckTiming,
}: {
  result: LookupResult;
  onCheckTiming: (query: string, mint: string, call?: string) => void;
}) {
  const graph = graphCoins(result.coins, result.graphMints);
  const [selected, setSelected] = useState(graph[0]?.mint ?? result.coins[0]?.mint ?? null);
  const [filter, setFilter] = useState<"all" | CoinStatus>("all");
  const selectedCoin =
    result.coins.find((coin) => coin.mint === selected) ?? graph[0] ?? result.coins[0] ?? null;
  const handle = result.profile.username ?? shortAddr(result.profile.wallet);
  const counts = countByStatus(graph);
  const recent = graph;

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-sky-300">Trader profile</p>
            <h2 className="mt-2 text-3xl font-semibold text-white">{handle}</h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-400">
              {truncateBio(result.profile.bio, 220) ?? "No pump.fun bio listed."}
            </p>
          </div>
          <div className="text-sm text-slate-400">
            <div>
              Wallet{" "}
              <a href={`https://solscan.io/account/${result.profile.wallet}`} target="_blank" rel="noreferrer">
                {shortAddr(result.profile.wallet, 6)}
              </a>
            </div>
            {result.profile.xUsername ? (
              <div>
                X{" "}
                <a href={`https://x.com/${result.profile.xUsername}`} target="_blank" rel="noreferrer">
                  @{result.profile.xUsername}
                </a>
              </div>
            ) : (
              <div>No linked X handle on pump.fun</div>
            )}
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="pump.fun followers" value={formatCount(result.profile.followers)} />
          <Metric
            label="Kabal"
            value={result.kabal.indexed ? `${result.kabal.coinsFollowed ?? result.coins.length} coins` : "Not indexed"}
            detail={
              result.kabal.indexed
                ? `${formatCount(result.kabal.coinsOnRecord)} on record`
                : "Holdings + DexScreener used instead"
            }
          />
          <Metric
            label="Tokens held now"
            value={formatCount(result.holdings?.nonzero ?? null)}
            detail={
              result.holdings
                ? `${result.holdings.withDexPair} with a DexScreener pair`
                : "Holdings unavailable"
            }
          />
          <Metric
            label="Collapsed in graph set"
            value={`${counts.collapsed} / ${recent.length}`}
            detail="USD market cap under $3,000"
          />
        </div>
      </section>

      <TraderOverview result={result} />

      <TrackRecordBreakdown result={result} />

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5">
          <h3 className="text-lg font-semibold text-white">Outcome breakdown</h3>
          <p className="mt-1 text-sm text-slate-400">
            Graph set: {recent.length} {result.kabal.indexed ? "most recent Kabal coins" : "most recently launched held coins with a pair"}.
          </p>
          <div className="mt-4">
            <OutcomeDonut coins={recent} caption={`${recent.length} coins in the graph set`} />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5">
          <h3 className="text-lg font-semibold text-white">
            {result.coins.some((coin) => coin.entryMc !== null)
              ? "Entry vs current market cap"
              : "Market cap and liquidity"}
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            {result.coins.some((coin) => coin.entryMc !== null)
              ? "Top bar is Kabal entry market cap. Bottom bar is the current USD market cap."
              : "Kabal entry prices are unavailable, so this chart uses current DexScreener market cap and liquidity."}
          </p>
          <div className="mt-4">
            {result.coins.some((coin) => coin.entryMc !== null) ? (
              <EntryDropChart coins={result.coins.filter((coin) => coin.entryMc !== null).slice(0, 16)} />
            ) : (
              <McLiqChart coins={recent} />
            )}
          </div>
        </div>
      </section>

      {result.kabal.indexed ? (
        <section className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5">
          <h3 className="text-lg font-semibold text-white">All mapped coins</h3>
          <div className="mt-4">
            <StackBar coins={result.coins} title={`${result.coins.length} coins parsed from Kabal`} />
          </div>
          {result.kabal.doubledBeforeHalvingPct !== null ? (
            <p className="mt-4 text-sm text-slate-300">
              Kabal reports {result.kabal.doubledBeforeHalvingPct}% of this trader&apos;s coins doubled before
              halving
              {result.kabal.kabalAveragePct !== null
                ? `, against a ${result.kabal.kabalAveragePct}% average across tracked wallets`
                : ""}
              .
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-white">Coin graph</h3>
            <p className="text-sm text-slate-400">Click a node to inspect market cap, liquidity, status, and links.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["all", "collapsed", "down", "active", "unpriced"] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-full border px-3 py-1 text-xs ${
                  filter === key ? "border-sky-400 bg-sky-400/10 text-sky-200" : "border-slate-700 text-slate-300"
                }`}
              >
                {key === "all" ? "All" : STATUS_LABEL[key]}
              </button>
            ))}
          </div>
        </div>
        <StatusLegend />
        {graph.length > 0 ? (
          <CoinGraph
            handle={handle}
            coins={graph}
            selected={selected}
            filter={filter}
            onSelect={setSelected}
          />
        ) : (
          <p className="text-sm text-slate-400">No coins were available to graph.</p>
        )}
        {selectedCoin ? (
          <CoinInspector
            coin={selectedCoin}
            traderQuery={result.profile.username ?? result.profile.wallet}
            onCheckTiming={onCheckTiming}
          />
        ) : null}
        <ul className="list-disc space-y-1 pl-5 text-xs text-slate-500">
          {STATUS_RULES.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-white">Full coin table</h3>
        <CoinTable coins={result.coins} onSelect={setSelected} />
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-white">X call receipts</h3>
        {result.receipts.length === 0 ? (
          <p className="text-sm text-slate-400">
            No curated X receipts are stored for this handle. Live X timeline fetch is not available without an X API key.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-800">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-[#10151f] text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">Posted</th>
                  <th className="px-3 py-2">Coin</th>
                  <th className="px-3 py-2">Receipt</th>
                  <th className="px-3 py-2">Snapshot MC</th>
                </tr>
              </thead>
              <tbody>
                {result.receipts.map((receipt) => (
                  <tr key={receipt.href} className="border-t border-slate-800">
                    <td className="px-3 py-2">
                      <a href={receipt.href} target="_blank" rel="noreferrer">
                        {receipt.when}
                      </a>
                    </td>
                    <td className="px-3 py-2">{receipt.coin}</td>
                    <td className="px-3 py-2 text-slate-300">
                      {receipt.text}{" "}
                      <button
                        type="button"
                        onClick={() =>
                          onCheckTiming(result.profile.username ?? result.profile.wallet, receipt.mint, receipt.href)
                        }
                        className="text-sky-300 hover:underline"
                      >
                        Check Call Timing
                      </button>
                    </td>
                    <td className="px-3 py-2">{receipt.mcAtSnapshot ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-3 py-2 text-xs text-slate-500">
              Receipt text and snapshot market caps come from the Dec 23, 2026 research capture. Live coin prices above are fetched now.
            </p>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5">
        <h3 className="text-lg font-semibold text-white">Data coverage</h3>
        <div className="mt-3">
          <SourceNotes result={result} />
        </div>
      </section>
    </div>
  );
}

function CompareCard({ result }: { result: LookupResult }) {
  const graph = graphCoins(result.coins, result.graphMints);
  const handle = result.profile.username ?? shortAddr(result.profile.wallet);
  return (
    <div className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-2xl font-semibold text-white">{handle}</h3>
          <p className="mt-1 text-sm text-slate-400">
            {formatCount(result.profile.followers)} pump.fun followers
            {result.profile.xUsername ? ` · X @${result.profile.xUsername}` : ""}
          </p>
        </div>
        <a className="text-sm" href={`https://solscan.io/account/${result.profile.wallet}`} target="_blank" rel="noreferrer">
          Wallet
        </a>
      </div>
      <div className="mt-4">
        <TraderOverview result={result} compact />
      </div>
      <div className="mt-4">
        <OutcomeDonut
          coins={graph}
          caption={`${graph.length} ${result.kabal.indexed ? "recent Kabal coins" : "recent held coins"}`}
        />
      </div>
      <ul className="mt-4 space-y-2 text-sm text-slate-300">
        <li>
          Kabal: {result.kabal.indexed ? `${result.kabal.coinsFollowed ?? result.coins.length} coins followed` : "not indexed"}
        </li>
        <li>Wallet holds {formatCount(result.holdings?.nonzero ?? null)} tokens with a balance above zero.</li>
        <li>
          Graph set collapsed: {countByStatus(graph).collapsed} of {graph.length}.
        </li>
        {result.kabal.medianFirstSellSeconds !== null ? (
          <li>Kabal median first sell: {result.kabal.medianFirstSellSeconds}s after buying.</li>
        ) : (
          <li>No Kabal sell-speed record is available.</li>
        )}
      </ul>
    </div>
  );
}

function currentOrigin(): string {
  if (typeof window === "undefined") return "https://kol-accountability-tracker.netlify.app";
  return window.location.origin;
}

export function TrackerApp() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const view = parseShareSearchParams(searchParams);
  const [query, setQuery] = useState("");
  const [searchMode, setSearchMode] = useState<SearchMode>(() =>
    searchParams.get("timing") !== null ? "timing" : "auto",
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [compare, setCompare] = useState<CompareResult | null>(null);
  const [live, setLive] = useState<LookupResult | null>(null);
  const [token, setToken] = useState<CaLookupResult | null>(null);
  const [timing, setTiming] = useState<TimingLookupResult | null>(null);
  const [timingQuery, setTimingQuery] = useState(() => searchParams.get("timing") ?? searchParams.get("wallet") ?? "");
  const [timingMint, setTimingMint] = useState(() => searchParams.get("mint") ?? "");
  const [timingCall, setTimingCall] = useState(() => searchParams.get("call") ?? "");

  function goHome() {
    setError(null);
    setQuery("");
    setSearchMode("auto");
    router.push("/");
  }

  function inspect(handle: string) {
    setError(null);
    setQuery(handle);
    router.push(traderSharePath(handle));
  }

  function inspectCa(mint: string) {
    setError(null);
    setQuery(mint);
    router.push(caSharePath(mint));
  }

  function openTiming(nextQuery = "", nextMint = "", nextCall = "") {
    setError(null);
    setSearchMode("timing");
    setTimingQuery(nextQuery);
    setTimingMint(nextMint);
    setTimingCall(nextCall);
    if (nextQuery && nextMint && nextCall) {
      router.push(timingSharePath(nextQuery, nextMint, nextCall));
      return;
    }
    router.push(timingFormPath(nextQuery, nextMint, nextCall));
  }

  function submitTiming() {
    const nextQuery = timingQuery.trim().replace(/^@/, "");
    const nextMint = timingMint.trim();
    const nextCall = timingCall.trim();
    if (!nextQuery || !nextMint || !nextCall) {
      setError("Enter a KOL handle or wallet, a token contract address, and an X post URL or UTC call time.");
      return;
    }
    openTiming(nextQuery, nextMint, nextCall);
  }

  function submitSearch(raw: string) {
    const next = normalizeQuery(raw);
    if (!next) {
      setError(
        searchMode === "ca"
          ? "Enter a Solana token contract address."
          : "Enter a pump.fun username, Solana wallet, or token contract address.",
      );
      return;
    }
    if (view.kind === "compare-pick" && searchMode !== "ca" && !looksLikeContractQuery(next)) {
      router.push(compareSharePath(view.left, next));
      return;
    }
    if (searchMode === "ca" || (searchMode === "auto" && looksLikeContractQuery(next))) {
      if (searchMode === "auto") {
        setQuery(next);
        router.push(detectSharePath(next));
        return;
      }
      inspectCa(next);
      return;
    }
    inspect(next);
  }

  function startCompare(handle: string) {
    setError(null);
    if (view.kind === "compare-pick" && view.left.toLowerCase() !== handle.toLowerCase()) {
      router.push(compareSharePath(view.left, handle));
      return;
    }
    if (view.kind === "trader" && view.query.toLowerCase() !== handle.toLowerCase()) {
      router.push(compareSharePath(view.query, handle));
      return;
    }
    if (view.kind === "compare") {
      router.push(compareSharePath(handle, view.left.toLowerCase() === handle.toLowerCase() ? view.right : view.left));
      return;
    }
    router.push(comparePickPath(handle));
  }

  const formMode: SearchMode =
    view.kind === "timing" || view.kind === "timing-form" ? "timing" : searchMode;
  const traderQuery = view.kind === "trader" ? view.query : "";
  const caMint = view.kind === "ca" ? view.mint : "";
  const detectQuery = view.kind === "detect" ? view.query : "";
  const compareLeft = view.kind === "compare" ? view.left : "";
  const compareRight = view.kind === "compare" ? view.right : "";
  const timingLookupQuery = view.kind === "timing" ? view.query : "";
  const timingLookupMint = view.kind === "timing" ? view.mint : "";
  const timingLookupCall = view.kind === "timing" ? view.call : "";

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!traderQuery && !compareLeft && !caMint && !detectQuery && !timingLookupQuery) {
        setLoading(false);
        setError(null);
        setLive(null);
        setCompare(null);
        setToken(null);
        setTiming(null);
        return;
      }

      setLoading(true);
      setError(null);
      setLive(null);
      setCompare(null);
      setToken(null);
      setTiming(null);
      try {
        if (detectQuery) {
          const detectResponse = await fetch(
            `/api/ca?address=${encodeURIComponent(detectQuery)}&detect=1`,
            { cache: "no-store" },
          );
          const detectData = (await detectResponse.json()) as { isMint?: boolean | null; error?: string };
          if (!detectResponse.ok) throw new Error(detectData.error ?? "Contract lookup failed.");
          if (detectData.isMint !== false) {
            const response = await fetch(`/api/ca?address=${encodeURIComponent(detectQuery)}`, { cache: "no-store" });
            const data = (await response.json()) as CaLookupResult & { error?: string };
            if (response.ok) {
              if (!cancelled) {
                setToken(data);
                router.replace(caSharePath(detectQuery));
              }
              return;
            }
            if (response.status !== 404) throw new Error(data.error ?? "Contract lookup failed.");
          }
          const response = await fetch(`/api/lookup?q=${encodeURIComponent(detectQuery)}`, { cache: "no-store" });
          const data = (await response.json()) as LookupResult & { error?: string };
          if (!response.ok) throw new Error(data.error ?? "Lookup failed.");
          if (!cancelled) {
            setLive(data);
            router.replace(traderSharePath(detectQuery));
          }
        } else if (caMint) {
          const response = await fetch(`/api/ca?address=${encodeURIComponent(caMint)}`, { cache: "no-store" });
          const data = (await response.json()) as CaLookupResult & { error?: string };
          if (!response.ok) throw new Error(data.error ?? "Contract lookup failed.");
          if (!cancelled) setToken(data);
        } else if (timingLookupQuery) {
          const response = await fetch(
            `/api/timing?q=${encodeURIComponent(timingLookupQuery)}&mint=${encodeURIComponent(timingLookupMint)}&call=${encodeURIComponent(timingLookupCall)}`,
            { cache: "no-store" },
          );
          const data = (await response.json()) as TimingLookupResult & { error?: string };
          if (!response.ok) throw new Error(data.error ?? "Call timing lookup failed.");
          if (!cancelled) setTiming(data);
        } else if (traderQuery) {
          const response = await fetch(`/api/lookup?q=${encodeURIComponent(traderQuery)}`, { cache: "no-store" });
          const data = (await response.json()) as LookupResult & { error?: string };
          if (!response.ok) throw new Error(data.error ?? "Lookup failed.");
          if (!cancelled) setLive(data);
        } else {
          const response = await fetch(
            `/api/compare?left=${encodeURIComponent(compareLeft)}&right=${encodeURIComponent(compareRight)}`,
            { cache: "no-store" },
          );
          const data = (await response.json()) as CompareResult & { error?: string };
          if (!response.ok) throw new Error(data.error ?? "Compare lookup failed.");
          if (!cancelled) setCompare(data);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Lookup failed.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [traderQuery, compareLeft, compareRight, caMint, detectQuery, timingLookupQuery, timingLookupMint, timingLookupCall, router]);

  const activeTrader = view.kind === "trader" || view.kind === "detect" ? live : null;
  const activeToken = view.kind === "ca" || view.kind === "detect" ? token : null;
  const compareReady = view.kind === "compare" ? compare : null;
  const shareUrl =
    view.kind === "trader"
      ? absoluteShareUrl(traderSharePath(view.query), currentOrigin())
      : view.kind === "ca"
        ? absoluteShareUrl(caSharePath(view.mint), currentOrigin())
        : view.kind === "detect"
          ? absoluteShareUrl(token ? caSharePath(view.query) : traderSharePath(view.query), currentOrigin())
          : view.kind === "compare"
            ? absoluteShareUrl(compareSharePath(view.left, view.right), currentOrigin())
            : view.kind === "timing"
              ? absoluteShareUrl(timingSharePath(view.query, view.mint, view.call), currentOrigin())
              : absoluteShareUrl("/", currentOrigin());

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-8 md:px-8">
      <header className="space-y-4">
        <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Open-source market record</p>
        <h1 className="text-4xl font-semibold tracking-tight text-white md:text-5xl">KOL Accountability Tracker</h1>
        <p className="max-w-3xl text-base text-slate-400">
          Paste a pump.fun username, Solana wallet, or token contract address. Handle lookups pull a live profile, token
          outcomes, and an interactive coin graph. Contract lookups show live token figures and which tracked KOLs
          currently hold the mint or have it in tracked history. Call Timing checks whether a resolved wallet bought a
          mint before a public call and sold after it. Featured traders are listed below so a first visit does not
          require a handle. Figures come from public sources and are not buy or sell advice.
        </p>
        <p>
          <Link
            href="/report"
            className="inline-flex rounded-full border border-slate-700 px-4 py-1.5 text-sm text-slate-300 hover:border-sky-400 hover:text-sky-200"
          >
            Report a wallet
          </Link>
        </p>
      </header>

      <section className="rounded-2xl border border-slate-800 bg-[#0d121b] p-4 md:p-5">
        <div className="mb-3 flex flex-wrap gap-2">
          {(
            [
              ["auto", "Auto"],
              ["kol", "KOL / wallet"],
              ["ca", "Token CA"],
              ["timing", "Call Timing"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => {
                setSearchMode(mode);
                if (mode === "timing" && view.kind !== "timing" && view.kind !== "timing-form") {
                  router.push(timingFormPath());
                }
              }}
              className={`rounded-full border px-3 py-1 text-xs ${
                formMode === mode ? "border-sky-400 bg-sky-400/10 text-sky-200" : "border-slate-700 text-slate-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {formMode === "timing" ? (
          <form
            className="grid gap-3 md:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              submitTiming();
            }}
          >
            <input
              value={timingQuery}
              onChange={(event) => setTimingQuery(event.target.value)}
              placeholder="KOL handle or Solana wallet"
              className="w-full rounded-xl border border-slate-700 bg-[#07090d] px-4 py-3 text-slate-100 outline-none ring-sky-400 focus:ring-2"
            />
            <input
              value={timingMint}
              onChange={(event) => setTimingMint(event.target.value)}
              placeholder="Solana token contract address"
              className="w-full rounded-xl border border-slate-700 bg-[#07090d] px-4 py-3 text-slate-100 outline-none ring-sky-400 focus:ring-2"
            />
            <input
              value={timingCall}
              onChange={(event) => setTimingCall(event.target.value)}
              placeholder="X post URL, status ID, or UTC time (YYYY-MM-DD HH:MM)"
              className="w-full rounded-xl border border-slate-700 bg-[#07090d] px-4 py-3 text-slate-100 outline-none ring-sky-400 focus:ring-2 md:col-span-2"
            />
            <button
              type="submit"
              className="rounded-xl bg-sky-400 px-5 py-3 font-semibold text-slate-950 hover:bg-sky-300 md:col-span-2"
            >
              Check call timing
            </button>
          </form>
        ) : (
          <form
            className="flex flex-col gap-3 md:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              submitSearch(query);
            }}
          >
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                searchMode === "ca"
                  ? "Solana token contract address"
                  : searchMode === "kol"
                    ? "pump.fun username or Solana wallet"
                    : "KOL handle, Solana wallet, or token CA"
              }
              className="w-full rounded-xl border border-slate-700 bg-[#07090d] px-4 py-3 text-slate-100 outline-none ring-sky-400 focus:ring-2"
            />
            <button
              type="submit"
              className="shrink-0 whitespace-nowrap rounded-xl bg-sky-400 px-5 py-3 font-semibold text-slate-950 hover:bg-sky-300"
            >
              Look up
            </button>
          </form>
        )}
        <p className="mt-3 text-xs text-slate-500">
          {formMode === "timing"
            ? "Paste an X post URL to decode the UTC call time from the status ID, or enter a UTC timestamp. The check reads public Solana history for the resolved wallet and mint."
            : formMode === "ca"
              ? "Paste a 32–44 character Solana token contract address."
              : formMode === "kol"
                ? "Search a pump.fun username or Solana wallet."
                : "Auto detects a 32–44 character Solana address. Token mints open the contract lookup. Wallets stay on the KOL receipt. Use the tabs to force either search."}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={goHome}
            className={`rounded-full border px-4 py-1.5 text-sm ${
              view.kind === "home" || view.kind === "compare-pick"
                ? "border-sky-400 bg-sky-400/10 text-sky-200"
                : "border-slate-700 text-slate-300"
            }`}
          >
            Featured KOLs
          </button>
          <button
            type="button"
            onClick={() => router.push(compareSharePath(FEATURED.buddhaaaaa.username, FEATURED.mickeymantled.username))}
            className={`rounded-full border px-4 py-1.5 text-sm ${
              view.kind === "compare" &&
              view.left.toLowerCase() === FEATURED.buddhaaaaa.username &&
              view.right.toLowerCase() === FEATURED.mickeymantled.username
                ? "border-sky-400 bg-sky-400/10 text-sky-200"
                : "border-slate-700 text-slate-300"
            }`}
          >
            Compare Both
          </button>
          {(["buddhaaaaa", "mickeymantled"] as const).map((handle) => (
            <button
              key={handle}
              type="button"
              onClick={() => inspect(handle)}
              className={`rounded-full border px-4 py-1.5 text-sm ${
                view.kind === "trader" && view.query.toLowerCase() === handle
                  ? "border-sky-400 bg-sky-400/10 text-sky-200"
                  : "border-slate-700 text-slate-300"
              }`}
            >
              {handle}
            </button>
          ))}
          {view.kind === "trader" ? (
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-4 py-1.5 text-sm text-emerald-200">
              Live: {view.query}
            </span>
          ) : null}
          {activeToken ? (
            <span className="max-w-full truncate rounded-full border border-emerald-500/40 bg-emerald-500/10 px-4 py-1.5 text-sm text-emerald-200">
              CA: {shortAddr(activeToken.mint, 6)}
            </span>
          ) : null}
          {view.kind === "compare" ? (
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-4 py-1.5 text-sm text-emerald-200">
              Compare: {view.left} vs {view.right}
            </span>
          ) : null}
          {view.kind === "timing" ? (
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-4 py-1.5 text-sm text-emerald-200">
              Call timing: {view.query}
            </span>
          ) : null}
        </div>
        <div className="mt-4">
          <StatusLegend />
        </div>
      </section>

      {error ? (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-amber-100" role="alert">
          <p>{error}</p>
        </div>
      ) : null}
      {loading ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0d121b] p-8 text-slate-300">
          Fetching live public data…
        </div>
      ) : null}

      {view.kind === "home" || view.kind === "compare-pick" ? (
        <FeaturedBoard
          comparePick={view.kind === "compare-pick" ? view.left : null}
          onInspect={inspect}
          onCompare={startCompare}
        />
      ) : null}

      {!loading && view.kind === "compare" && compareReady ? (
        <section className="space-y-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div>
              <h2 className="text-2xl font-semibold text-white">
                {(compareReady.left.profile.username ?? compareReady.left.profile.query) +
                  " vs " +
                  (compareReady.right.profile.username ?? compareReady.right.profile.query)}
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Live lookup fetched {formatUtc(compareReady.fetchedAt)}. Each side uses Kabal when that handle is
                indexed, otherwise current wallet holdings that have a DexScreener pair.
              </p>
            </div>
            <ShareActions
              mode="compare"
              left={compareReady.left}
              right={compareReady.right}
              shareUrl={shareUrl}
            />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <CompareCard result={compareReady.left} />
            <CompareCard result={compareReady.right} />
          </div>
          <CompareTrackRecord left={compareReady.left} right={compareReady.right} />
          <div className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5">
            <h3 className="text-lg font-semibold text-white">Outcome breakdown, side by side</h3>
            <div className="mt-4 space-y-5">
              <StackBar
                coins={graphCoins(compareReady.left.coins, compareReady.left.graphMints)}
                title={`${compareReady.left.profile.username ?? compareReady.left.profile.query} graph set`}
              />
              <StackBar
                coins={graphCoins(compareReady.right.coins, compareReady.right.graphMints)}
                title={`${compareReady.right.profile.username ?? compareReady.right.profile.query} graph set`}
              />
            </div>
          </div>
        </section>
      ) : null}

      {!loading && (view.kind === "trader" || view.kind === "detect") && activeTrader ? (
        <div className="space-y-6">
          <ShareActions mode="single" result={activeTrader} shareUrl={shareUrl} />
          <TraderPanel
            key={`${activeTrader.profile.wallet}-${activeTrader.fetchedAt}`}
            result={activeTrader}
            onCheckTiming={openTiming}
          />
        </div>
      ) : null}

      {!loading && (view.kind === "ca" || view.kind === "detect") && activeToken ? (
        <div className="space-y-6">
          <ShareActions mode="token" result={activeToken} shareUrl={shareUrl} />
          <TokenLookupPanel result={activeToken} onOpenTrader={inspect} onCheckTiming={openTiming} />
        </div>
      ) : null}

      {!loading && view.kind === "timing" && timing ? (
        <div className="space-y-6">
          <ShareActions mode="timing" result={timing} shareUrl={shareUrl} />
          <CallTimingPanel result={timing} />
        </div>
      ) : null}

      <footer className="border-t border-slate-800 pt-6 text-xs text-slate-500">
        <p>
          Public data only. Status colors describe price and liquidity, not legal findings. Holding a token does not
          prove a purchase. Market study only.
        </p>
        <p className="mt-2">
          Created by{" "}
          <a href="https://github.com/Trustnoone-cell" target="_blank" rel="noreferrer">
            Trustnoone-cell
          </a>{" "}
          on GitHub ·{" "}
          <a href="https://x.com/bagdolph" target="_blank" rel="noreferrer">
            @bagdolph
          </a>{" "}
          on X
        </p>
      </footer>
    </div>
  );
}
