import { looksLikeContractQuery, normalizeQuery } from "./format";

export const SITE_ORIGIN = "https://kol-accountability-tracker.netlify.app";

export type ShareView =
  | { kind: "home" }
  | { kind: "trader"; query: string }
  | { kind: "ca"; mint: string }
  | { kind: "detect"; query: string }
  | { kind: "compare"; left: string; right: string }
  | { kind: "compare-pick"; left: string }
  | { kind: "timing"; query: string; mint: string; call: string }
  | { kind: "timing-form"; query: string; mint: string; call: string };

function firstParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export function parseShareSearch(params: {
  trader?: string | string[] | undefined;
  q?: string | string[] | undefined;
  ca?: string | string[] | undefined;
  compare?: string | string[] | undefined;
  left?: string | string[] | undefined;
  right?: string | string[] | undefined;
  timing?: string | string[] | undefined;
  mint?: string | string[] | undefined;
  call?: string | string[] | undefined;
  wallet?: string | string[] | undefined;
}): ShareView {
  const timingQuery = normalizeQuery(firstParam(params.timing) ?? firstParam(params.wallet) ?? "");
  const timingMint = normalizeQuery(firstParam(params.mint) ?? "");
  const timingCall = (firstParam(params.call) ?? "").trim();
  const timingRequested =
    firstParam(params.timing) !== null || Boolean(timingMint && (timingQuery || timingCall));
  if (timingRequested) {
    if (timingQuery && timingMint && timingCall) {
      return { kind: "timing", query: timingQuery, mint: timingMint, call: timingCall };
    }
    return { kind: "timing-form", query: timingQuery, mint: timingMint, call: timingCall };
  }

  const left = normalizeQuery(firstParam(params.left) ?? "");
  const right = normalizeQuery(firstParam(params.right) ?? "");
  if (left && right) return { kind: "compare", left, right };

  const compareRaw = normalizeQuery(firstParam(params.compare) ?? "");
  if (compareRaw) {
    const parts = compareRaw
      .split(",")
      .map((part) => normalizeQuery(part))
      .filter(Boolean);
    if (parts.length >= 2) return { kind: "compare", left: parts[0], right: parts[1] };
    if (parts.length === 1) return { kind: "compare-pick", left: parts[0] };
  }

  const ca = normalizeQuery(firstParam(params.ca) ?? "");
  if (ca) return { kind: "ca", mint: ca };

  const traderParam = normalizeQuery(firstParam(params.trader) ?? "");
  if (traderParam) return { kind: "trader", query: traderParam };

  const q = normalizeQuery(firstParam(params.q) ?? "");
  if (q && looksLikeContractQuery(q)) return { kind: "detect", query: q };
  if (q) return { kind: "trader", query: q };
  return { kind: "home" };
}

export function parseShareSearchParams(searchParams: URLSearchParams): ShareView {
  return parseShareSearch({
    trader: searchParams.get("trader") ?? undefined,
    q: searchParams.get("q") ?? undefined,
    ca: searchParams.get("ca") ?? undefined,
    compare: searchParams.get("compare") ?? undefined,
    left: searchParams.get("left") ?? undefined,
    right: searchParams.get("right") ?? undefined,
    timing: searchParams.get("timing") ?? undefined,
    mint: searchParams.get("mint") ?? undefined,
    call: searchParams.get("call") ?? undefined,
    wallet: searchParams.get("wallet") ?? undefined,
  });
}

export function traderSharePath(query: string): string {
  return `/?trader=${encodeURIComponent(normalizeQuery(query))}`;
}

export function caSharePath(mint: string): string {
  return `/?ca=${encodeURIComponent(normalizeQuery(mint))}`;
}

export function detectSharePath(query: string): string {
  return `/?q=${encodeURIComponent(normalizeQuery(query))}`;
}

export function compareSharePath(left: string, right: string): string {
  return `/?compare=${encodeURIComponent(normalizeQuery(left))},${encodeURIComponent(normalizeQuery(right))}`;
}

export function comparePickPath(left: string): string {
  return `/?compare=${encodeURIComponent(normalizeQuery(left))}`;
}

export function timingSharePath(query: string, mint: string, call: string): string {
  const params = new URLSearchParams();
  params.set("timing", normalizeQuery(query));
  params.set("mint", normalizeQuery(mint));
  params.set("call", call.trim());
  return `/?${params.toString()}`;
}

export function timingFormPath(query = "", mint = "", call = ""): string {
  const params = new URLSearchParams();
  params.set("timing", normalizeQuery(query));
  if (mint) params.set("mint", normalizeQuery(mint));
  if (call) params.set("call", call.trim());
  return `/?${params.toString()}`;
}

export function sharePathForView(view: ShareView): string {
  if (view.kind === "trader") return traderSharePath(view.query);
  if (view.kind === "ca") return caSharePath(view.mint);
  if (view.kind === "detect") return detectSharePath(view.query);
  if (view.kind === "compare") return compareSharePath(view.left, view.right);
  if (view.kind === "compare-pick") return comparePickPath(view.left);
  if (view.kind === "timing") return timingSharePath(view.query, view.mint, view.call);
  if (view.kind === "timing-form") return timingFormPath(view.query, view.mint, view.call);
  return "/";
}

export function absoluteShareUrl(path: string, origin = SITE_ORIGIN): string {
  return new URL(path, origin).toString();
}
