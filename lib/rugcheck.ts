import { fetchJsonAllow404, mapPool } from "./http";
import type { RugCheckSummary } from "./types";

type RugCheckResponse = {
  score?: number;
  score_normalised?: number;
  lpLockedPct?: number;
  risks?: { name?: string; level?: string }[];
};

export async function fetchRugCheckSummaries(
  mints: string[],
): Promise<Map<string, RugCheckSummary>> {
  const unique = [...new Set(mints)].slice(0, 20);
  const out = new Map<string, RugCheckSummary>();

  await mapPool(unique, 4, async (mint) => {
    try {
      const data = await fetchJsonAllow404<RugCheckResponse>(
        `https://api.rugcheck.xyz/v1/tokens/${mint}/report/summary`,
        { timeoutMs: 5000, retries: 0 },
      );
      if (!data) return null;
      out.set(mint, {
        score: typeof data.score === "number" ? data.score : null,
        scoreNormalised: typeof data.score_normalised === "number" ? data.score_normalised : null,
        risks: (data.risks ?? [])
          .map((risk) => risk.name)
          .filter((name): name is string => Boolean(name)),
        lpLockedPct: typeof data.lpLockedPct === "number" ? data.lpLockedPct : null,
      });
    } catch {
      // RugCheck is optional; a timeout or error leaves the field empty.
    }
    return null;
  });

  return out;
}
