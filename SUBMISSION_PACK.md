# Long Tail — Submission Pack (draft, 2026-12-08)

Track: **Analytics, Data & Media**
Project: **Solana Long-Tail Token Risk Radar**
Deadline: 2026-12-15 23:59 UTC (Taipei 12-16 07:59) · internal submit target 2026-12-15 22:00 Taipei

## Links (fill at deploy)
- Live app: https://xh86691659-cell.github.io/solana-longtail-risk-radar/ (re-verified loading 2026-12-09 10:03 Taipei)
- GitHub repo: https://github.com/xh86691659-cell/solana-longtail-risk-radar (public, main branch)
- Demo video (≤3 min): `video/risk-radar-demo.mp4` — verified 2026-12-09: 50.8s, within limit

## Project description (for Earn form)

**Solana Long-Tail Token Risk Radar — a 30-second risk health check before you buy.**

Long-tail Solana tokens are where retail losses concentrate: thin liquidity you can't exit, a handful of wallets controlling supply, pools created hours ago. Price charts hide all of that. The Risk Radar turns live CoinGecko onchain data into one transparent 0–100 risk score with a four-dimension breakdown — liquidity depth, holder concentration, trading activity, anomaly signals — plus plain-language red flags and a shareable risk card. Paste a wallet address to scan all your holdings read-only.

Every score is computed in the browser from live data with a published formula (anchor curves + fixed weights + a weakest-link floor), so any result can be audited and reproduced. Calibration on live data (2026-12-09, holder dimension included): POPCAT grade A (24.5), BONK/JUP/WIF grade B (25.1–31.6, JUP flagged for top-10 >60%), trending long-tail pools B (28.6–44.5).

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
- @xh86691659 (user's X handle, confirmed in memory 2026-12-07; listing only, no posting required)

## Verification log
- Scoring engine: 10/10 unit tests pass (`npm test`).
- Live calibration 2026-12-08 (pre-key, holder dimension excluded): BONK 19.7 A · JUP 19.8 A · POPCAT 15.8 A · WIF 25.4 B.
- Analyst key received 2026-12-08 (Analyst access to 2026-12-31; key held only in env/proxy config, never committed). Live calibration WITH holder dimension, 2026-12-09: BONK 25.1 B (holders dim 39.5; top-10 40.97%, 1,015,305 holders) · JUP 30.6 B (holders 60.2; top-10 64.70% → flag) · POPCAT 24.5 A (holders 44.9; top-10 41.52%) · WIF 31.6 B (holders 46.8; top-10 44.88%) · trending long-tail: CLAUDIA 28.6 B, LIANG 43.0 B, Poppy 44.5 B. Holder data moves majors from A toward the A/B boundary — an honest effect of real top-10 concentration (incl. custodial wallets); anchors kept as published.
- Holder dimension wiring (2026-12-09): live CoinGecko Pro endpoints (token/pools/info/top_holders) when a key or proxy is configured — note Analyst keys carry the CG- prefix but use pro-api + x-cg-pro-api-key, fixed in data.js; bundled `holders-snapshot.json` (12 tokens, generated 2026-12-09 from the Analyst API, labeled with date in UI) when no key is configured; Solana RPC `getTokenLargestAccounts` last-resort fallback (public RPC rate-limits this method — 429 observed). Cloudflare Worker proxy (`proxy/worker.js`) included for key-hiding deployment; live proxy deploy pending a Cloudflare account login (VM-side temporary deploy blocked by network).
- UI verified in headless Chromium with live data (BONK 18/A rendered end-to-end, pre-key).

## Remaining before submit (updated 2026-12-09, key-integration run)
1. ~~GitHub repo + Pages deploy~~ DONE — live URL re-verified 2026-12-09.
2. ~~Analyst key wiring~~ DONE 2026-12-09: key received 2026-12-08 16:59 Taipei; pro-key header fix + CoinGecko-Pro-first data path + bundled holders-snapshot.json (12 tokens) so the deployed default shows the holder dimension without any pasted key; live calibration updated above (BONK 25.1 B, JUP 30.6 B, POPCAT 24.5 A, WIF 31.6 B, trending 28.6–44.5 B). Optional upgrade: Cloudflare Worker proxy deploy for fully-live holder data for every visitor — needs the user's one-time Cloudflare login (VM temporary deploy blocked by network); snapshot refresh on submission day covers freshness meanwhile.
3. Demo video: re-record the holder-dimension segment now that holder data renders by default; frame-verify; upload for the Earn Demo Video field.
4. ~~Team X account handle~~ @xh86691659 (from memory, 2026-12-07) — listing only.
5. Earn submission 2026-12-15 (internal target 22:00 Taipei), read back confirmation. Form alignment: Live Link = Pages URL · Repo Link = GitHub repo · Demo Video = re-recorded video · Team X handles = @xh86691659.

## Judging-criteria audit (CoinGecko reminder email 2026-12-08)
- Usefulness: 30-second pre-buy risk check for long-tail Solana tokens — specific user, specific moment. OK.
- CoinGecko data at work: core data layer is CoinGecko onchain; holder dimension (30% weight) now renders in the deployed default via the bundled Analyst-API snapshot (12 tokens, date-labeled) plus live Pro endpoints when a key/proxy is present — judges need no pasted key. Remaining upgrade: Cloudflare proxy for fully-live holder data (one-time user Cloudflare login).
- Execution: `npm test` 10/10 pass (re-run 2026-12-09); README run path present. OK.
- Solana integration: Solana mainnet onchain data end-to-end + read-only wallet scan + Solana RPC fallbacks (`getTokenLargestAccounts`, `getTokenAccountsByOwner`). Meets "onchain data" examples; a shareable deep-link risk card already exists. Optional strengthening: a Solana Action/Blink endpoint for the risk card — only if time remains after the key wiring.
- Design and demo: live site + 50.8s demo. OK.
- Hard rules: working build only (not a template reskin) ✓; one project one track (Analytics) ✓; "Data by CoinGecko API" attribution on displays ✓; key never committed ✓.
