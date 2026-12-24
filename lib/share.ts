import { normalizeQuery } from "./format";

export const SITE_ORIGIN = "https://kol-accountability-tracker.netlify.app";

export type ShareView =
  | { kind: "home" }
  | { kind: "trader"; query: string }
  | { kind: "compare"; left: string; right: string }
  | { kind: "compare-pick"; left: string };

function firstParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export function parseShareSearch(params: {
  trader?: string | string[] | undefined;
  q?: string | string[] | undefined;
  compare?: string | string[] | undefined;
  left?: string | string[] | undefined;
  right?: string | string[] | undefined;
}): ShareView {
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

  const trader = normalizeQuery(firstParam(params.trader) ?? firstParam(params.q) ?? "");
  if (trader) return { kind: "trader", query: trader };
  return { kind: "home" };
}

export function parseShareSearchParams(searchParams: URLSearchParams): ShareView {
  return parseShareSearch({
    trader: searchParams.get("trader") ?? undefined,
    q: searchParams.get("q") ?? undefined,
    compare: searchParams.get("compare") ?? undefined,
    left: searchParams.get("left") ?? undefined,
    right: searchParams.get("right") ?? undefined,
  });
}

export function traderSharePath(query: string): string {
  return `/?trader=${encodeURIComponent(normalizeQuery(query))}`;
}

export function compareSharePath(left: string, right: string): string {
  return `/?compare=${encodeURIComponent(normalizeQuery(left))},${encodeURIComponent(normalizeQuery(right))}`;
}

export function comparePickPath(left: string): string {
  return `/?compare=${encodeURIComponent(normalizeQuery(left))}`;
}

export function sharePathForView(view: ShareView): string {
  if (view.kind === "trader") return traderSharePath(view.query);
  if (view.kind === "compare") return compareSharePath(view.left, view.right);
  if (view.kind === "compare-pick") return comparePickPath(view.left);
  return "/";
}

export function absoluteShareUrl(path: string, origin = SITE_ORIGIN): string {
  return new URL(path, origin).toString();
}
