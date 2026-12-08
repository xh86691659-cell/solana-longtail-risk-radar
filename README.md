# Solana Long-Tail Token Risk Radar

**A 30-second risk health check before you buy a Solana long-tail token.**

Paste any Solana token address (or search by name) and get a transparent
0–100 risk score with a four-dimension breakdown — liquidity depth, holder
concentration, trading activity, anomaly signals — plus plain-language red
flags and a shareable risk card. Paste a wallet address to scan all your
holdings read-only.

Built for the **Superteam × CoinGecko "Long Tail" hackathon**
(Analytics, Data & Media track), December 2026. This project was built
entirely during the hackathon window (2026-12-01 – 2026-12-15).

## Why

Long-tail Solana tokens are where most retail losses happen: thin liquidity
you can't exit, a handful of wallets controlling supply, pools created hours
ago. Price charts don't show any of that. The Risk Radar compresses the
onchain facts that actually predict "can I get out, and who can dump on me"
into one auditable score — computed live in the browser, with the full
formula published below.

## CoinGecko API role (core data source)

CoinGecko onchain data is the product's core — every number on screen comes
from it:

| Feature | CoinGecko onchain endpoint |
|---|---|
| Token price, market cap, total reserve, 24h volume | `GET /onchain/networks/solana/tokens/{address}` |
| Pool liquidity, per-pool volume, buys/sells, unique traders, price-change windows, pool age | `GET /onchain/networks/solana/tokens/{address}/pools` |
| Holder count + top-10 distribution | `GET /onchain/networks/solana/tokens/{address}/info` (`holders`) |
| Top holder detail (Analyst tier) | `GET /onchain/networks/solana/tokens/{address}/top_holders` |
| Token search | `GET /onchain/search/pools?network=solana` |
| Trending watchlist | `GET /onchain/networks/solana/trending_pools` |
| Wallet holdings scan | `GET /onchain/wallets/{address}/balances` |

The app runs keyless against CoinGecko's onchain data layer
(GeckoTerminal public API, which powers CoinGecko onchain) for pools, price
and activity, and uses a CoinGecko API key (free demo key or the hackathon
Analyst key) for holder distribution. The key is never committed: it is
supplied via an in-browser setting, deploy-time injection, or the included
Cloudflare Worker proxy (`proxy/worker.js`) that keeps the Analyst key
server-side. All data displays carry the "Data by CoinGecko API"
attribution.

## Solana usage

- **Solana onchain DEX data end-to-end**: every token, pool and trade metric
  is Solana mainnet data (network `solana`).
- **Read-only wallet scan**: paste any Solana wallet to score its SPL
  holdings (CoinGecko wallet balances, with a Solana RPC
  `getTokenAccountsByOwner` fallback). No signing, no transactions, ever.
- **Holder fallback via Solana RPC**: when no CoinGecko key is configured,
  holder concentration is derived from `getTokenLargestAccounts` +
  `getTokenSupply` on Solana mainnet.

## Scoring methodology (transparent & reproducible)

Each dimension maps raw metrics to 0–100 risk (higher = riskier) via
piecewise-linear anchor curves defined in `src/scoring.js`:

- **Liquidity (30%)** — total reserve depth on a log scale ($1k→88,
  $100k→42, $1M→18), top-pool share of liquidity, liquidity/market-cap
  ratio.
- **Holder concentration (30%)** — top-10 holder share (15%→14, 40%→48,
  70%→80), top-1 share, holder count (log scale).
- **Activity (20%)** — 24h unique traders and transaction count (log
  scales; dead tokens are risky because exit liquidity vanishes), sell
  pressure share.
- **Anomaly (20%)** — |1h| and |24h| price-move magnitude, volume/liquidity
  churn, top-pool age (a pool under 24h old scores ~90+).

Composite = weighted mean (weights renormalize if a dimension's data is
unavailable, and the UI says so), with a **weakest-link floor**: three
dimensions ≥70 force the composite to at least 82; two force at least 70.
Grades: A <25 Low · B <45 Moderate · C <65 Elevated · D <82 High ·
F ≥82 Extreme.

Calibration (2026-12-08, live data): BONK 19.7 A · JUP 19.8 A · POPCAT
15.8 A · WIF 25.4 B; trending long-tail pools scored 42–53 (B–C) before
holder data, which typically pushes fresh concentrated tokens higher.

Scores are a screening aid, not financial advice.

## Run locally

```bash
npm test        # scoring-engine unit tests (node:test, no dependencies)
npm run serve   # http://localhost:8080
```

No build step, no dependencies: plain HTML/CSS/ES modules.

## Deploy

Static site — GitHub Pages / Cloudflare Pages / Vercel all work as-is.
Optional: deploy `proxy/worker.js` to Cloudflare Workers with the
`CG_API_KEY` secret and set `window.__CG_PROXY__` to the worker URL so the
Analyst key stays server-side.

## Project structure

```
index.html      UI shell
styles.css      styling
app.js          UI logic, share-card rendering
src/data.js     CoinGecko onchain data layer (+ GeckoTerminal public fallback, Solana RPC fallback)
src/scoring.js  pure scoring engine (documented anchor curves)
tests/          node:test unit tests for the scoring engine
proxy/worker.js optional key-hiding proxy
```

## License

MIT. Data by CoinGecko API.
