import { StackBar } from "@/components/charts";
import { usd } from "@/lib/format";
import { STATUS_COLOR, STATUS_LABEL } from "@/lib/status";
import { compareHeadline, computeTrackRecord, type TrackRecord } from "@/lib/track-record";
import type { CoinStatus, LookupResult } from "@/lib/types";

function MetricTile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#10151f] p-3 md:p-4">
      <div className="text-xl font-semibold tracking-tight text-white md:text-2xl">{value}</div>
      <div className="mt-1 text-sm text-slate-300">{label}</div>
      {detail ? <div className="mt-1 text-xs text-slate-500">{detail}</div> : null}
    </div>
  );
}

function StatusCounts({ record }: { record: TrackRecord }) {
  const keys: CoinStatus[] = ["active", "down", "collapsed", "unpriced"];
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {keys.map((key) => (
        <div key={key} className="flex items-center justify-between rounded-lg border border-slate-800 px-3 py-2 text-sm">
          <span className="inline-flex items-center gap-2 text-slate-300">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: STATUS_COLOR[key] }} />
            {STATUS_LABEL[key]}
          </span>
          <span className="font-medium text-white">
            {record.counts[key]} · {record.percents[key].toFixed(0)}%
          </span>
        </div>
      ))}
    </div>
  );
}

export function TrackRecordBreakdown({ result }: { result: LookupResult }) {
  const record = computeTrackRecord(result);
  const barCoins = result.coins;

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5">
      <h3 className="text-lg font-semibold text-white">Track Record Breakdown</h3>
      <p className="mt-1 text-sm text-slate-400">
        Plain-English figures from the {record.total} live coins returned for this lookup. Status colors describe
        current price and liquidity only.
      </p>

      <div className="mt-4">
        <h4 className="text-sm font-semibold text-slate-200">Survival vs. collapse</h4>
        <div className="mt-3">
          <StackBar coins={barCoins} title={`${barCoins.length} live coins`} />
        </div>
        <div className="mt-3">
          <StatusCounts record={record} />
        </div>
      </div>

      <div className="mt-5">
        <h4 className="text-sm font-semibold text-slate-200">Do the coins last?</h4>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MetricTile
            label="Faded within 7 days of launch"
            value={`${record.fadedWithin7d} / ${record.launchedWithin7d}`}
            detail="Collapsed or Down / Low Liq, using pair or buy timestamps"
          />
          <MetricTile
            label="Faded within 24 hours of launch"
            value={`${record.fadedWithin24h} / ${record.launchedWithin24h}`}
            detail="Same status rules, younger coins only"
          />
          <MetricTile
            label="Median vs top market cap"
            value={`${usd(record.medianMc)} / ${usd(record.topMc)}`}
            detail={`${record.pricedCount} priced coins`}
          />
          <MetricTile
            label="Still hold ≥ $10K liquidity"
            value={`${record.liqAtLeast10k} / ${record.total}`}
            detail={`${record.withVolume} coins still show 24h volume`}
          />
        </div>
      </div>

      <div className="mt-5">
        <h4 className="text-sm font-semibold text-slate-200">Plain-English takeaways</h4>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-300">
          {record.takeaways.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function CompareMetricRow({
  label,
  left,
  right,
}: {
  label: string;
  left: string;
  right: string;
}) {
  return (
    <div className="grid grid-cols-1 gap-2 border-t border-slate-800 py-3 sm:grid-cols-[1.2fr_1fr_1fr] sm:items-center">
      <div className="text-sm text-slate-400">{label}</div>
      <div className="text-sm font-medium text-white">{left}</div>
      <div className="text-sm font-medium text-white">{right}</div>
    </div>
  );
}

export function CompareTrackRecord({ left, right }: { left: LookupResult; right: LookupResult }) {
  const a = computeTrackRecord(left);
  const b = computeTrackRecord(right);
  const leftName = left.profile.username ?? "Left trader";
  const rightName = right.profile.username ?? "Right trader";

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5">
      <h3 className="text-lg font-semibold text-white">Track Record Breakdown, side by side</h3>
      <p className="mt-1 text-sm text-slate-400">
        These figures use every live coin returned for each trader, not only the 15-coin graph set.
      </p>
      <p className="mt-2 text-sm leading-6 text-slate-300">{compareHeadline(left, right)}</p>
      <div className="mt-4 hidden text-xs uppercase tracking-wide text-slate-500 sm:grid sm:grid-cols-[1.2fr_1fr_1fr]">
        <div>Metric</div>
        <div>{leftName}</div>
        <div>{rightName}</div>
      </div>
      <CompareMetricRow
        label="Survival rate (Active)"
        left={`${a.counts.active} / ${a.total} · ${a.percents.active.toFixed(0)}%`}
        right={`${b.counts.active} / ${b.total} · ${b.percents.active.toFixed(0)}%`}
      />
      <CompareMetricRow
        label="Collapse rate"
        left={`${a.counts.collapsed} / ${a.total} · ${a.percents.collapsed.toFixed(0)}%`}
        right={`${b.counts.collapsed} / ${b.total} · ${b.percents.collapsed.toFixed(0)}%`}
      />
      <CompareMetricRow
        label="Down / Low Liq"
        left={`${a.counts.down} / ${a.total} · ${a.percents.down.toFixed(0)}%`}
        right={`${b.counts.down} / ${b.total} · ${b.percents.down.toFixed(0)}%`}
      />
      <CompareMetricRow label="Median market cap" left={usd(a.medianMc)} right={usd(b.medianMc)} />
      <CompareMetricRow
        label="Active liquidity ≥ $10K"
        left={`${a.liqAtLeast10k} / ${a.total}`}
        right={`${b.liqAtLeast10k} / ${b.total}`}
      />
      <CompareMetricRow
        label="Faded within 7 days of launch"
        left={`${a.fadedWithin7d} / ${a.launchedWithin7d}`}
        right={`${b.fadedWithin7d} / ${b.launchedWithin7d}`}
      />
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div>
          <h4 className="text-sm font-semibold text-white">{leftName} takeaways</h4>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-300">
            {a.takeaways.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-semibold text-white">{rightName} takeaways</h4>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-300">
            {b.takeaways.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
