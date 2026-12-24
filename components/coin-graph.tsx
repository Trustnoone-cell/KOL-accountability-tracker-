"use client";

import { STATUS_COLOR } from "@/lib/status";
import { usd } from "@/lib/format";
import type { CoinRecord, CoinStatus } from "@/lib/types";

export function CoinGraph({
  handle,
  coins,
  selected,
  filter,
  onSelect,
}: {
  handle: string;
  coins: CoinRecord[];
  selected: string | null;
  filter: "all" | CoinStatus;
  onSelect: (mint: string) => void;
}) {
  const width = 1100;
  const height = 720;
  const cx = width / 2;
  const cy = height / 2;
  const rx = 420;
  const ry = 285;
  const n = Math.max(coins.length, 1);

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-[#0b1018]">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full min-w-[720px]"
        role="img"
        aria-label={`Coin graph for ${handle}`}
      >
        {coins.map((coin, index) => {
          const angle = -Math.PI / 2 + (index * 2 * Math.PI) / n;
          const x = cx + rx * Math.cos(angle);
          const y = cy + ry * Math.sin(angle);
          const dim = filter !== "all" && filter !== coin.status;
          return (
            <line
              key={`line-${coin.mint}`}
              x1={cx}
              y1={cy}
              x2={x}
              y2={y}
              stroke={STATUS_COLOR[coin.status]}
              strokeWidth={selected === coin.mint ? 3 : 1.5}
              strokeDasharray={coin.status === "unpriced" ? "6 5" : undefined}
              opacity={dim ? 0.15 : 0.7}
            />
          );
        })}
        {coins.map((coin, index) => {
          const angle = -Math.PI / 2 + (index * 2 * Math.PI) / n;
          const x = cx + rx * Math.cos(angle);
          const y = cy + ry * Math.sin(angle);
          const dim = filter !== "all" && filter !== coin.status;
          const right = Math.cos(angle) >= -0.05;
          const lx = x + (right ? 34 : -34);
          const anchor = Math.abs(Math.cos(angle)) < 0.05 ? "middle" : right ? "start" : "end";
          const ly = Math.abs(Math.cos(angle)) < 0.05 ? y + (Math.sin(angle) < 0 ? -36 : 46) : y + 5;
          return (
            <g
              key={coin.mint}
              onClick={() => onSelect(coin.mint)}
              className="cursor-pointer"
              opacity={dim ? 0.2 : 1}
            >
              <circle
                cx={x}
                cy={y}
                r={selected === coin.mint ? 28 : 24}
                fill={STATUS_COLOR[coin.status]}
                stroke={selected === coin.mint ? "#f8fafc" : "#0b1018"}
                strokeWidth={selected === coin.mint ? 3 : 2}
              />
              <text
                x={lx}
                y={ly}
                textAnchor={anchor}
                fontSize={17}
                fill="#f8fafc"
                fontWeight={selected === coin.mint ? 700 : 500}
              >
                ${coin.symbol}
              </text>
              <text x={lx} y={ly + 19} textAnchor={anchor} fontSize={14} fill="#94a3b8">
                {coin.mc === null ? "unpriced" : usd(coin.mc)}
              </text>
            </g>
          );
        })}
        <circle cx={cx} cy={cy} r={78} fill="#121826" stroke="#334155" strokeWidth={2} />
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize={20} fontWeight={700} fill="#f8fafc">
          {handle}
        </text>
        <text x={cx} y={cy + 22} textAnchor="middle" fontSize={14} fill="#94a3b8">
          pump.fun
        </text>
      </svg>
    </div>
  );
}
