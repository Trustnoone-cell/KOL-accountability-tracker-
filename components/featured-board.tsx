"use client";

import { useEffect, useState } from "react";
import { FEATURED_BOARD } from "@/data/featured";
import { usd } from "@/lib/format";
import { computeTrackRecord } from "@/lib/track-record";
import type { LookupResult } from "@/lib/types";

type CardState =
  | { status: "loading" }
  | { status: "ready"; result: LookupResult }
  | { status: "error"; message: string };

async function mapPool<T>(items: T[], concurrency: number, worker: (item: T) => Promise<void>) {
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next;
      next += 1;
      await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => run()));
}

export function FeaturedBoard({
  comparePick,
  onInspect,
  onCompare,
}: {
  comparePick: string | null;
  onInspect: (handle: string) => void;
  onCompare: (handle: string) => void;
}) {
  const [cards, setCards] = useState<Record<string, CardState>>(() =>
    Object.fromEntries(FEATURED_BOARD.map((entry) => [entry.username, { status: "loading" }])),
  );

  useEffect(() => {
    let cancelled = false;
    void mapPool(FEATURED_BOARD, 2, async (entry) => {
      try {
        const response = await fetch(`/api/lookup?q=${encodeURIComponent(entry.username)}`, { cache: "no-store" });
        const data = (await response.json()) as LookupResult & { error?: string };
        if (!response.ok) throw new Error(data.error ?? "Lookup failed.");
        if (!cancelled) {
          setCards((current) => ({ ...current, [entry.username]: { status: "ready", result: data } }));
        }
      } catch (error) {
        if (!cancelled) {
          setCards((current) => ({
            ...current,
            [entry.username]: {
              status: "error",
              message: error instanceof Error ? error.message : "Live figures unavailable.",
            },
          }));
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="space-y-4">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-sky-300">Featured KOLs</p>
        <h2 className="mt-2 text-2xl font-semibold text-white">Inspect a live track record</h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-400">
          These handles resolved on pump.fun and returned live coin history through this app. Figures load after the
          page renders and can change as prices move.
        </p>
        {comparePick ? (
          <p className="mt-3 rounded-xl border border-sky-400/40 bg-sky-400/10 px-4 py-3 text-sm text-sky-100">
            Comparing {comparePick}. Choose a second trader with Compare, or search any handle above.
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {FEATURED_BOARD.map((entry) => {
          const state = cards[entry.username] ?? { status: "loading" };
          const record = state.status === "ready" ? computeTrackRecord(state.result) : null;
          return (
            <article key={entry.username} className="flex h-full flex-col rounded-2xl border border-slate-800 bg-[#0d121b] p-4">
              <h3 className="text-xl font-semibold text-white">{entry.username}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">{entry.description}</p>
              <div className="mt-4 min-h-[5.5rem] text-sm text-slate-300">
                {state.status === "loading" ? <p className="text-slate-500">Loading live coin counts…</p> : null}
                {state.status === "error" ? <p className="text-amber-200">{state.message}</p> : null}
                {record ? (
                  <ul className="space-y-1">
                    <li>{record.total} tracked coins</li>
                    <li>
                      {record.counts.active} Active · {record.counts.collapsed} Collapsed
                    </li>
                    <li>
                      Survival {record.total ? `${record.percents.active.toFixed(0)}%` : "–"} · median MC {usd(record.medianMc)}
                    </li>
                  </ul>
                ) : null}
              </div>
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => onInspect(entry.username)}
                  className="rounded-full bg-sky-400 px-3 py-1.5 text-sm font-semibold text-slate-950 hover:bg-sky-300"
                >
                  Inspect
                </button>
                <button
                  type="button"
                  onClick={() => onCompare(entry.username)}
                  className="rounded-full border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:border-sky-400"
                >
                  Compare
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <p className="rounded-xl border border-slate-800 bg-[#10151f] px-4 py-3 text-sm text-slate-400">
        Search any pump.fun handle, Solana wallet, or token contract address above. To suggest another public trader, open a{" "}
        <a href="https://github.com/Trustnoone-cell/KOL-accountability-tracker-/issues" target="_blank" rel="noreferrer">
          GitHub issue
        </a>
        .
      </p>
    </section>
  );
}
