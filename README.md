# KOL Accountability Tracker

**Live demo:** [https://kol-accountability-tracker.netlify.app](https://kol-accountability-tracker.netlify.app)

Open-source web app that maps a pump.fun trader to public coin outcomes and an interactive coin graph. Paste any pump.fun username or Solana wallet address to load a live profile. The home view opens on a side-by-side comparison of `buddhaaaaa` and `mickeymantled`.

This is a market-record tool. It reports public figures. It does not invent scores, accuse anyone of a crime, or give buy or sell advice.

## What it shows

- Live trader profile: pump.fun username, wallet, linked X handle, followers, bio
- Brief trader overview on every lookup, including a generated two-sentence summary for searched handles
- Track Record Breakdown with survival vs. collapse counts, coin-lifespan figures, and plain-English takeaways
- Token outcomes with factual status buckets: `Active`, `Down / Low Liq`, `Collapsed`, `Unpriced`
- Interactive node-link coin graph with a click-through inspector
- Outcome charts and, when Kabal lists them, entry vs current market cap
- Filterable, sortable coin table
- Curated X call receipts for the two featured traders

## How data is sourced

All live lookups run on the server so the browser never has to call third-party APIs directly.

| Source | What it provides | Notes |
| --- | --- | --- |
| [pump.fun frontend API](https://frontend-api-v3.pump.fun/users/) | Username or wallet → profile, followers, linked X handle | Public, no API key. Unofficial and can change. |
| [Kabal trader pages](https://www.kabal.markets/traders) | Buy list, entry MC, MC now, SOL in, hold/sold | Used when the handle is indexed. `mickeymantled` currently returns 404. |
| Solana public RPC `getTokenAccountsByOwner` | SPL and Token-2022 balances | A balance does not prove a buy. Dust and airdrops can appear. |
| [DexScreener](https://api.dexscreener.com/tokens/v1/solana/) | USD market cap, liquidity, 24h volume/change, pair URL | Unpriced pairs stay `Unpriced`. |
| [RugCheck summary](https://api.rugcheck.xyz/) | Score and listed risk names for graph coins | Optional. Timeouts leave the field empty. |

X receipts for the featured traders are a curated capture from 23 Dec 2026. Live X timeline fetch is not included because it needs an X API key.

### Status rules

- **Unpriced** (`#94a3b8`): DexScreener shows no USD market cap.
- **Collapsed** (`#ef4444`): USD market cap is under $3,000.
- **Down / Low Liq** (`#f59e0b`): market cap is $3,000 or more, and liquidity is under $100, 24h change is -50% or worse, market cap is under $5,000, or current MC is at or below half of a recorded entry MC.
- **Active** (`#22c55e`): a USD market cap is present and none of the rules above apply.

These colors describe price and liquidity only.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Useful checks:

```bash
npm run lint
npx tsc --noEmit
npm run build
```

Live API examples:

```bash
curl "http://localhost:3000/api/lookup?q=buddhaaaaa"
curl "http://localhost:3000/api/lookup?q=mickeymantled"
curl "http://localhost:3000/api/lookup?q=cupsey"
curl "http://localhost:3000/api/compare"
```

## Deploy

No API keys are required.

### Vercel

Import the GitHub repository. Vercel detects Next.js and builds with `npm run build`.

### Netlify

Import the repository. [`netlify.toml`](./netlify.toml) sets:

- Build command: `npm run build`
- Publish directory: `.next`
- Node 22

Netlify installs the Next.js runtime automatically. Do not add an SPA catch-all rewrite.

## Limits

- Kabal HTML is parsed from the public trader page. If that markup changes, Kabal coverage can drop until the parser is updated.
- pump.fun's frontend endpoint is public but unofficial.
- Public Solana RPC can rate-limit. The server retries and falls back to a second public RPC.
- Wallets with many holdings are scanned with a cap; pump.fun-suffixed mints are queried first.
- Side wallets and burner wallets are not traced.
- Prices move. Every response includes a fetch timestamp.

## Creator

- GitHub: [Trustnoone-cell](https://github.com/Trustnoone-cell)
- X: [@bagdolph](https://x.com/bagdolph)

## License

[MIT](./LICENSE)
