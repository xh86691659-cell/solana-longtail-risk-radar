# Long Tail — Submission Pack (draft, 2026-12-08)

Track: **Analytics, Data & Media**
Project: **Solana Long-Tail Token Risk Radar**
Deadline: 2026-12-15 23:59 UTC (Taipei 12-16 07:59) · internal submit target 2026-12-15 22:00 Taipei

## Links (fill at deploy)
- Live app: _pending GitHub repo + Pages deploy_
- GitHub repo: _pending approval to create `solana-longtail-risk-radar` under xh18505886588_
- Demo video (≤3 min): `video/risk-radar-demo.mp4` (in progress)

## Project description (for Earn form)

**Solana Long-Tail Token Risk Radar — a 30-second risk health check before you buy.**

Long-tail Solana tokens are where retail losses concentrate: thin liquidity you can't exit, a handful of wallets controlling supply, pools created hours ago. Price charts hide all of that. The Risk Radar turns live CoinGecko onchain data into one transparent 0–100 risk score with a four-dimension breakdown — liquidity depth, holder concentration, trading activity, anomaly signals — plus plain-language red flags and a shareable risk card. Paste a wallet address to scan all your holdings read-only.

Every score is computed in the browser from live data with a published formula (anchor curves + fixed weights + a weakest-link floor), so any result can be audited and reproduced. Calibration on live data: BONK/JUP/POPCAT grade A, trending long-tail pools B–C before holder data.

## CoinGecko API role (required field)

CoinGecko onchain data is the product's core — every number on screen comes from it:
- Token price/mcap/reserve/volume: `/onchain/networks/solana/tokens/{address}`
- Pool liquidity, per-pool volume, buys/sells, unique traders, price-change windows, pool age: `/onchain/networks/solana/tokens/{address}/pools`
- Holder count + top-10 distribution: `/onchain/networks/solana/tokens/{address}/info`
- Top holder detail (Analyst): `/onchain/networks/solana/tokens/{address}/top_holders`
- Search: `/onchain/search/pools?network=solana` · Trending: `/onchain/networks/solana/trending_pools`
- Wallet holdings: `/onchain/wallets/{address}/balances`

Keyless mode uses CoinGecko's onchain data layer (GeckoTerminal public API) for pools/price/activity; a CoinGecko API key (demo or hackathon Analyst) enables holder distribution. The key is never committed — in-browser setting, deploy-time injection, or the included Cloudflare Worker proxy. All displays carry "Data by CoinGecko API".

## Solana usage (required field)

- Solana onchain DEX data end-to-end (network `solana`): every token, pool and trade metric is Solana mainnet data.
- Read-only wallet holdings scan (CoinGecko wallet balances; Solana RPC `getTokenAccountsByOwner` fallback). No signing, no transactions.
- Holder-concentration fallback via Solana RPC `getTokenLargestAccounts` + `getTokenSupply` when no API key is configured.

## Team X account
- _fill at submission (listing only, no posting required — re-verify at registration)_

## Verification log
- Scoring engine: 10/10 unit tests pass (`npm test`).
- Live calibration 2026-12-08: BONK 19.7 A · JUP 19.8 A · POPCAT 15.8 A · WIF 25.4 B · trending long-tail 42–53 B–C (holder dimension pending key).
- UI verified in headless Chromium with live data (BONK 18/A rendered end-to-end).
- Holder dimension: CoinGecko token-info holders (demo+) / top_holders (Analyst); Solana RPC fallback implemented (public RPC rate-limits `getTokenLargestAccounts` — 429 observed; retry + render deadline in place).

## Remaining before submit
1. GitHub repo creation (one approval click) → push → GitHub Pages deploy → verify live URL.
2. Analyst key (parent: Earn registration + Tally application) → wire via proxy or deploy injection → re-verify holder dimension live.
3. Demo video final + frame verification.
4. Earn submission by parent 2026-12-15, read back confirmation.
