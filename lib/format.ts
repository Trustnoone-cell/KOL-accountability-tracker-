export function usd(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "–";
  const abs = Math.abs(n);
  if (abs >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `$${(n / 1e3).toFixed(n >= 1e4 ? 1 : 2)}K`;
  return `$${n.toFixed(2)}`;
}

export function pct(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "–";
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(digits)}%`;
}

export function shortAddr(value: string, size = 4): string {
  if (value.length <= size * 2 + 1) return value;
  return `${value.slice(0, size)}…${value.slice(-size)}`;
}

export function formatUtc(iso: string | null): string {
  if (!iso) return "–";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toISOString().replace("T", " ").slice(0, 16)} UTC`;
}

export function formatCount(n: number | null | undefined): string {
  if (n === null || n === undefined) return "–";
  return n.toLocaleString("en-US");
}

export function parseKabalMoney(text: string): number | null {
  const raw = text.trim();
  if (!raw || raw === "–" || raw === "-" || raw === "—") return null;
  const cleaned = raw.replace(/[$,]/g, "");
  const match = cleaned.match(/^(-?\d+(?:\.\d+)?)([KMB])?$/i);
  if (!match) {
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  const base = Number(match[1]);
  const suffix = match[2]?.toUpperCase();
  if (suffix === "K") return base * 1e3;
  if (suffix === "M") return base * 1e6;
  if (suffix === "B") return base * 1e9;
  return base;
}

const MONTHS: Record<string, number> = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11,
};

export function parseKabalUtc(label: string, now = new Date()): { iso: string; ms: number } | null {
  const cleaned = label.replace(/<!-- -->/g, " ").replace(/\s+/g, " ").trim();
  const match = cleaned.match(
    /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\s+(\d{1,2}):(\d{2})\s+UTC/i,
  );
  if (!match) return null;
  const month = MONTHS[match[1][0].toUpperCase() + match[1].slice(1).toLowerCase()];
  if (month === undefined) return null;
  let year = now.getUTCFullYear();
  const day = Number(match[2]);
  const hour = Number(match[3]);
  const minute = Number(match[4]);
  let ms = Date.UTC(year, month, day, hour, minute);
  if (ms - now.getTime() > 2 * 24 * 60 * 60 * 1000) {
    year -= 1;
    ms = Date.UTC(year, month, day, hour, minute);
  }
  return { iso: new Date(ms).toISOString(), ms };
}

export function isSolanaAddress(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}

export function extractContractAddress(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (isSolanaAddress(value)) return value;

  const patterns = [
    /(?:pump\.fun\/(?:coin|token)\/)([1-9A-HJ-NP-Za-km-z]{32,44})/i,
    /(?:dexscreener\.com\/solana\/)([1-9A-HJ-NP-Za-km-z]{32,44})/i,
    /(?:solscan\.io\/token\/)([1-9A-HJ-NP-Za-km-z]{32,44})/i,
    /(?:birdeye\.so\/token\/)([1-9A-HJ-NP-Za-km-z]{32,44})/i,
  ];
  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (match?.[1] && isSolanaAddress(match[1])) return match[1];
  }
  return null;
}

export function looksLikeContractQuery(raw: string): boolean {
  return extractContractAddress(raw) !== null;
}

export function normalizeQuery(raw: string): string {
  const extracted = extractContractAddress(raw);
  if (extracted) return extracted;
  return raw.trim().replace(/^@/, "");
}
