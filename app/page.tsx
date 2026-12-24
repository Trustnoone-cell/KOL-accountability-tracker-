import { Suspense } from "react";
import { TrackerApp } from "@/components/tracker-app";
import { FEATURED } from "@/data/featured";
import { lookupTrader } from "@/lib/lookup";
import type { CompareResult } from "@/lib/types";

async function loadCompare(): Promise<{ compare: CompareResult | null; error: string | null }> {
  try {
    const [left, right] = await Promise.all([
      lookupTrader(FEATURED.buddhaaaaa.username),
      lookupTrader(FEATURED.mickeymantled.username),
    ]);
    return {
      compare: { fetchedAt: new Date().toISOString(), left, right },
      error: null,
    };
  } catch (error) {
    return {
      compare: null,
      error: error instanceof Error ? error.message : "Compare lookup failed.",
    };
  }
}

async function CompareHome() {
  const { compare, error } = await loadCompare();
  return <TrackerApp initialCompare={compare} initialError={error} />;
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-16 text-slate-300">Fetching live public data…</div>
      }
    >
      <CompareHome />
    </Suspense>
  );
}
