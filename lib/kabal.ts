import { fetchText, HttpError } from "./http";
import { parseKabalMoney, parseKabalUtc } from "./format";
import type { KabalStats } from "./types";

export type KabalCoin = {
  mint: string;
  symbol: string;
  boughtLabel: string;
  boughtAt: string | null;
  boughtAtMs: number | null;
  position: "sold" | "holding";
  entryMcText: string;
  entryMc: number | null;
  mcNowText: string;
  mcNow: number | null;
  solIn: string;
};

export type KabalTrader = {
  stats: KabalStats;
  coins: KabalCoin[];
};

function decode(html: string): string {
  return html
    .replace(/<!-- -->/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"');
}

function num(text: string | undefined): number | null {
  if (!text) return null;
  const n = Number(text.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function parseKabalHtml(html: string, handle: string): KabalTrader {
  const text = decode(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const coinsFollowed = num(text.match(/bought\s+([\d,]+)\s+coins we still follow/i)?.[1]);
  const doubled = num(text.match(/([\d.]+)% of their coins did 2x before halving/i)?.[1]);
  const average = num(text.match(/average:\s*([\d.]+)%/i)?.[1]);
  const onRecord = num(text.match(/([\d,]+)\s+coins on record/i)?.[1]);
  const perDay = num(text.match(/([\d.]+)\s+a day/i)?.[1]);
  const medianSol = num(text.match(/median\s+([\d.]+)\s+SOL/i)?.[1]);
  const firstSell = num(text.match(/first sell after\s+(\d+)s/i)?.[1]);
  const holdingNow = num(text.match(/Holding now\s+(\d+)/i)?.[1]);

  const rowRe =
    /href="\/wallets\/([^"]+)">\$?(?:<!-- -->)?([^<]+)<\/a><span class="[^"]*">([\s\S]*?)<\/span><\/span><span class="text-right[^"]*">([^<]*)<\/span><span class="text-right[^"]*">([^<]*)<\/span><span class="text-right[^"]*">([^<]*)<\/span>/g;

  const coins: KabalCoin[] = [];
  let match: RegExpExecArray | null;
  while ((match = rowRe.exec(html)) !== null) {
    const mint = match[1];
    const symbol = decode(match[2]).trim();
    const meta = decode(match[3]).replace(/\s+/g, " ").trim();
    const position = meta.includes("holding") ? "holding" : "sold";
    const parsedTime = parseKabalUtc(meta);
    coins.push({
      mint,
      symbol,
      boughtLabel: meta,
      boughtAt: parsedTime?.iso ?? null,
      boughtAtMs: parsedTime?.ms ?? null,
      position,
      entryMcText: decode(match[4]).trim(),
      entryMc: parseKabalMoney(decode(match[4])),
      mcNowText: decode(match[5]).trim(),
      mcNow: parseKabalMoney(decode(match[5])),
      solIn: decode(match[6]).trim(),
    });
  }

  return {
    stats: {
      indexed: true,
      url: `https://www.kabal.markets/trader/${encodeURIComponent(handle)}`,
      coinsFollowed,
      coinsOnRecord: onRecord,
      coinsPerDay: perDay,
      medianSol,
      medianFirstSellSeconds: firstSell,
      doubledBeforeHalvingPct: doubled,
      kabalAveragePct: average,
      holdingNow,
    },
    coins,
  };
}

export async function fetchKabalTrader(handle: string): Promise<KabalTrader | null> {
  const url = `https://www.kabal.markets/trader/${encodeURIComponent(handle)}`;
  try {
    const html = await fetchText(url, {
      timeoutMs: 12000,
      retries: 1,
      accept: "text/html",
    });
    return parseKabalHtml(html, handle);
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return null;
    throw error;
  }
}

export function emptyKabal(handle: string | null): KabalStats {
  return {
    indexed: false,
    url: handle
      ? `https://www.kabal.markets/trader/${encodeURIComponent(handle)}`
      : "https://www.kabal.markets/traders",
    coinsFollowed: null,
    coinsOnRecord: null,
    coinsPerDay: null,
    medianSol: null,
    medianFirstSellSeconds: null,
    doubledBeforeHalvingPct: null,
    kabalAveragePct: null,
    holdingNow: null,
  };
}
