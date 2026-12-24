import { formatCount } from "@/lib/format";
import { traderDescription, truncateBio } from "@/lib/track-record";
import type { LookupResult } from "@/lib/types";

export function TraderOverview({
  result,
  compact = false,
}: {
  result: LookupResult;
  compact?: boolean;
}) {
  const description = traderDescription(result);
  const bio = truncateBio(result.profile.bio, compact ? 140 : 220);

  return (
    <div className={`rounded-2xl border border-slate-800 bg-[#10151f] ${compact ? "p-4" : "p-5"}`}>
      <p className="text-xs uppercase tracking-[0.2em] text-sky-300">Trader overview</p>
      <p className={`mt-2 text-slate-200 ${compact ? "text-sm leading-6" : "text-sm leading-6 md:text-base"}`}>
        {description}
      </p>
      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-500">X handle</dt>
          <dd className="mt-1 text-sm text-slate-200">
            {result.profile.xUsername ? (
              <a href={`https://x.com/${result.profile.xUsername}`} target="_blank" rel="noreferrer">
                @{result.profile.xUsername}
              </a>
            ) : (
              "None linked on pump.fun"
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-500">Followers</dt>
          <dd className="mt-1 text-sm text-slate-200">{formatCount(result.profile.followers)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-500">pump.fun bio</dt>
          <dd className="mt-1 text-sm text-slate-300">{bio ?? "No pump.fun bio listed."}</dd>
        </div>
      </dl>
    </div>
  );
}
