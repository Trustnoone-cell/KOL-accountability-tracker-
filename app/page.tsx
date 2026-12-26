import { Suspense } from "react";
import type { Metadata } from "next";
import { TrackerApp } from "@/components/tracker-app";
import { parseShareSearch } from "@/lib/share";

type HomeProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata({ searchParams }: HomeProps): Promise<Metadata> {
  const view = parseShareSearch(await searchParams);
  if (view.kind === "trader") {
    const title = `${view.query} track record · KOL Accountability Tracker`;
    const description = `Live pump.fun track record for ${view.query}: coin outcomes, survival vs. collapse counts, and a downloadable receipt card.`;
    const path = `/?trader=${encodeURIComponent(view.query)}`;
    return {
      title,
      description,
      alternates: { canonical: path },
      openGraph: { title, description, url: path },
      twitter: { card: "summary_large_image", title, description },
    };
  }
  if (view.kind === "ca" || view.kind === "detect") {
    const mint = view.kind === "ca" ? view.mint : view.query;
    const title = `${mint} token lookup · KOL Accountability Tracker`;
    const description = `Live Solana token figures for ${mint}, plus which tracked KOLs currently hold the mint or have it in tracked history.`;
    const path = view.kind === "ca" ? `/?ca=${encodeURIComponent(mint)}` : `/?q=${encodeURIComponent(mint)}`;
    return {
      title,
      description,
      alternates: { canonical: path },
      openGraph: { title, description, url: path },
      twitter: { card: "summary_large_image", title, description },
    };
  }
  if (view.kind === "timing" || view.kind === "timing-form") {
    const label = view.query || "Call timing";
    const title = `${label} call timing · KOL Accountability Tracker`;
    const description = `Check whether ${label} bought a Solana token before a public call and sold after it, using on-chain wallet history.`;
    const path =
      view.kind === "timing"
        ? `/?timing=${encodeURIComponent(view.query)}&mint=${encodeURIComponent(view.mint)}&call=${encodeURIComponent(view.call)}`
        : `/?timing=${encodeURIComponent(view.query)}`;
    return {
      title,
      description,
      alternates: { canonical: path },
      openGraph: { title, description, url: path },
      twitter: { card: "summary_large_image", title, description },
    };
  }
  if (view.kind === "compare" || view.kind === "compare-pick") {
    const pair = view.kind === "compare" ? `${view.left} vs ${view.right}` : view.left;
    const title = `${pair} · KOL Accountability Tracker`;
    const description = `Live side-by-side pump.fun track records for ${pair}.`;
    const path =
      view.kind === "compare"
        ? `/?compare=${encodeURIComponent(view.left)},${encodeURIComponent(view.right)}`
        : `/?compare=${encodeURIComponent(view.left)}`;
    return {
      title,
      description,
      alternates: { canonical: path },
      openGraph: { title, description, url: path },
      twitter: { card: "summary_large_image", title, description },
    };
  }
  return {};
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-16 text-slate-300">Loading the tracker…</div>
      }
    >
      <TrackerApp />
    </Suspense>
  );
}
