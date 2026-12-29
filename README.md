# KOL Accountability Tracker

**Live app:** [https://kol-accountability-tracker.netlify.app](https://kol-accountability-tracker.netlify.app)

Open-source web app that maps a pump.fun trader to public coin outcomes. Paste any pump.fun username or Solana wallet to load a live profile, paste a Solana token contract address to load a live token receipt, or start from the Featured KOLs board on the home view.

This is a market-record tool. It reports public figures. It does not invent scores, accuse anyone of a crime, or give buy or sell advice.

## Core features

- **Featured KOL board** on the home view, with Inspect and Compare actions and live-loaded coin counts
- **Contract address lookup** for a Solana mint: live token card, status badge, and which tracked KOLs currently hold the token or have it in tracked history
- **Call Timing Check** for Buy-Before-Call / Sell-After-Call: resolve a KOL handle or wallet, decode an X post timestamp from the Snowflake status ID, and read public Solana trades for that mint
- **Live track-record breakdowns**: survival vs. collapse counts, lifespan figures, median vs. top market cap, and plain-English takeaways
- **Side-by-side comparison** of any two handles or wallets
- **Shareable URLs** that reopen the same single-trader, compare, or token view
- **Downloadable X receipt cards** (1200×675 PNG) generated in the browser, plus Copy Share Link
- Interactive coin graph, outcome charts, and a filterable coin table
- Token outcomes in factual status buckets: `Active`, `Down / Low Liq`, `Collapsed`, `Unpriced`
- **Private wallet reports** at `/report`: visitors can submit a suspected scam wallet, coin contract, verified Solana transactions, optional screenshots, and what they were promised. Reports stay off the public site.

### Shareable views

| View | URL |
| --- | --- |
| Home / Featured KOLs | `https://kol-accountability-tracker.netlify.app/` |
| Single trader | `https://kol-accountability-tracker.netlify.app/?trader=cupsey` |
| Compare | `https://kol-accountability-tracker.netlify.app/?compare=buddhaaaaa,mickeymantled` |
| Token CA | `https://kol-accountability-tracker.netlify.app/?ca=5kMez1eEsZ8FVTaukwrn2vyuGLEXGBCpfK5SRkqPpump` |
| Report a wallet | `https://kol-accountability-tracker.netlify.app/report` |
| Owner review | `https://kol-accountability-tracker.netlify.app/admin` |
| Call Timing | `https://kol-accountability-tracker.netlify.app/?timing=buddhaaaaa&mint=3X1Ht7pFwyFnPpZ9eftXrzscnCJ5HcUj63emegkMpump&call=https://x.com/mofo_chad/status/2135770778163712422` |

`?q=` is accepted as an alias for `?trader=`. When `q` is a 32–44 character Solana address, the app detects whether it is a token mint or a wallet.

## How the live data pipeline works

All live lookups run on the server so the browser never has to call third-party APIs directly.

1. Resolve the query through the public pump.fun user endpoint, with the public profile page as a fallback.
2. If Kabal has a trader page for that handle, parse the public buy list.
3. Otherwise read current SPL / Token-2022 balances from public Solana RPC. A balance does not prove a buy.
4. Price mapped mints on DexScreener and classify each coin with the status rules below.
5. Optionally attach RugCheck summaries for the graph set.

Contract lookups run on `/api/ca?address=<mint>`. The server loads DexScreener pair data, pump.fun metadata when available, classifies the token with the same status rules, then checks each featured KOL in parallel for a current mint balance, Kabal history, and curated X receipts. Holding a token does not prove a purchase or endorsement.

Call Timing lookups run on `/api/timing?q=<handle-or-wallet>&mint=<mint>&call=<x-url-or-utc>`. The server resolves the wallet, decodes the call timestamp from an X Snowflake ID when a post URL is pasted, then reads public Solana token-account history for that wallet and mint.

| Source | What it provides | Notes |
| --- | --- | --- |
| [pump.fun frontend API](https://frontend-api-v3.pump.fun/users/) | Username or wallet → profile, followers, linked X handle | Public, no API key. Unofficial and can change. |
| [Kabal trader pages](https://www.kabal.markets/traders) | Buy list, entry MC, MC now, SOL in, hold/sold | Used when the handle is indexed. |
| Solana public RPC `getTokenAccountsByOwner` | SPL and Token-2022 balances | Dust and airdrops can appear. |
| [DexScreener](https://api.dexscreener.com/tokens/v1/solana/) | USD market cap, liquidity, 24h volume/change, pair URL | Unpriced pairs stay `Unpriced`. |
| [RugCheck summary](https://api.rugcheck.xyz/) | Score and listed risk names for graph coins | Optional. Timeouts leave the field empty. |

X receipts for `buddhaaaaa` and `mickeymantled` are a curated capture from 23 Dec 2026. Live X timeline fetch is not included because it needs an X API key.

### Status rules

- **Unpriced** (`#94a3b8`): DexScreener shows no USD market cap.
- **Collapsed** (`#ef4444`): USD market cap is under $3,000.
- **Down / Low Liq** (`#f59e0b`): market cap is $3,000 or more, and liquidity is under $100, 24h change is -50% or worse, market cap is under $5,000, or current MC is at or below half of a recorded entry MC.
- **Active** (`#22c55e`): a USD market cap is present and none of the rules above apply.

These colors describe price and liquidity only.

## Private wallet reports

`/report` collects complaints privately. The public tracker never shows report counts, wallet labels, or screenshots. The site never emails or files anything with the FBI or anyone else.

Each accepted report must include:

- a Solana wallet address
- a coin contract address
- one or more real Solana transactions that succeeded and involve the coin. A victim purchase through pump.fun or a DEX is accepted even when the reported wallet is not in that transaction. The private review shows whether the reported wallet was directly involved.
- a description of what the person was promised
- a checkbox agreeing the report may be shared with authorities

The form warns people not to submit private keys or seed phrases, and the server rejects text that looks like wallet secrets. Screenshots are optional JPEG, PNG, or WebP files.

Reports are grouped by wallet. A wallet is flagged for owner review when **five distinct reporter groups** have submitted verified complaints. A group is not proof of five different people: reports are counted together when they share a hashed network connection or a hashed transaction signer. Repeat reports are kept for the owner to review. Raw IP addresses are not stored. The owner can still open and export a wallet before that threshold.

`/admin` is the private review area. It fails closed: if `REPORT_ADMIN_PASSWORD` or `REPORT_ADMIN_SESSION_SECRET` is missing or too short, sign-in and every admin API return an error. There is no default password. From review, the owner can download a ZIP of evidence for **manual** submission at [https://www.ic3.gov/](https://www.ic3.gov/).

### Storage and setup

On Netlify, reports and screenshots are stored in Netlify Blobs. That is included with the existing site and does not need a paid database. Local `next dev` writes to `.data/reports`, which is gitignored.

Set these environment variables in the Netlify UI (**not** in `netlify.toml`). Scope them to **Functions** and **Builds**, mark the secrets, then redeploy:

| Variable | Purpose |
| --- | --- |
| `REPORT_FINGERPRINT_SECRET` | At least 32 characters. Used to hash network connections and transaction signers for the review count, without storing raw IP addresses. Required before the public form will accept reports. |
| `REPORT_ADMIN_PASSWORD` | At least 12 characters. Owner review password. No default. |
| `REPORT_ADMIN_SESSION_SECRET` | At least 32 characters. Signs the admin session cookie. |

Preview deploys use a separate blob store from production, so a Deploy Preview cannot read or overwrite live reports.

Copy [`.env.example`](./.env.example) to `.env.local` for local testing.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Useful checks:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

Live API examples:

```bash
curl "http://localhost:3000/api/lookup?q=buddhaaaaa"
curl "http://localhost:3000/api/lookup?q=cupsey"
curl "http://localhost:3000/api/ca?address=5kMez1eEsZ8FVTaukwrn2vyuGLEXGBCpfK5SRkqPpump"
curl "http://localhost:3000/api/compare"
curl "http://localhost:3000/api/compare?left=cupsey&right=slingoor"
curl "http://localhost:3000/api/timing?q=buddhaaaaa&mint=3X1Ht7pFwyFnPpZ9eftXrzscnCJ5HcUj63emegkMpump&call=https://x.com/mofo_chad/status/2135770778163712422"
```

## Deploy

The public tracker still needs no API keys. Private wallet reporting needs the three `REPORT_*` environment variables above before it can go live.

### Netlify

Import the repository. [`netlify.toml`](./netlify.toml) sets:

- Build command: `npm run build`
- Publish directory: `.next`
- Node 22

Netlify installs the Next.js runtime automatically. Do not add an SPA catch-all rewrite.

### Vercel

Import the GitHub repository. Vercel detects Next.js and builds with `npm run build`.

## Limits

- Kabal HTML is parsed from the public trader page. If that markup changes, Kabal coverage can drop until the parser is updated.
- pump.fun's frontend endpoint is public but unofficial.
- Public Solana RPC can rate-limit. The server retries and falls back to a second public RPC.
- Wallets with many holdings are scanned with a cap; pump.fun-suffixed mints are queried first.
- Side wallets and burner wallets are not traced.
- Prices move. Every response includes a fetch timestamp.
- Featured board handles were checked live against pump.fun and this app's lookup pipeline. A later lookup can still fail if a public source is down.

## Creator

- GitHub: [Trustnoone-cell](https://github.com/Trustnoone-cell)
- X: [@bagdolph](https://x.com/bagdolph)

## License

[MIT](./LICENSE)
