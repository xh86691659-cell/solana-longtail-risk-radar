// Data layer — CoinGecko Onchain API (core) with GeckoTerminal public fallback.
// CoinGecko onchain data is powered by GeckoTerminal; the public GeckoTerminal
// API exposes the same pools/token/search data without a key (rate-limited),
// while holder distribution requires a CoinGecko API key (demo tier returns
// top-10 distribution via token info; Analyst tier adds top_holders detail).
//
// Key handling: the API key is NEVER committed. It is read from
// window.__CG_KEY__ (injected at deploy time) or a user-pasted key in
// localStorage, or routed through the optional proxy (see proxy/worker.js).

const GT_BASE = "https://api.geckoterminal.com/api/v2";
const CG_PRO_BASE = "https://pro-api.coingecko.com/api/v3";
const CG_DEMO_BASE = "https://api.coingecko.com/api/v3";

export function getApiKey() {
  if (typeof window !== "undefined") {
    if (window.__CG_KEY__) return window.__CG_KEY__;
    try { return localStorage.getItem("cg_api_key") || ""; } catch { return ""; }
  }
  return "";
}

export function getProxyBase() {
  if (typeof window !== "undefined" && window.__CG_PROXY__) return window.__CG_PROXY__;
  return "";
}

const cache = new Map();
async function fetchJson(url, headers = {}, ttlMs = 30000) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < ttlMs) return hit.v;
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers: { Accept: "application/json", ...headers } });
    if (res.status === 429) {
      lastErr = new Error(`HTTP 429 for ${url.split("?")[0]}`);
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url.split("?")[0]}`);
    const v = await res.json();
    cache.set(url, { t: Date.now(), v });
    return v;
  }
  throw lastErr;
}

// CoinGecko onchain GET. Uses proxy if configured, else direct with key header
// (pro-api for Analyst keys, demo base for demo keys). Returns null when no
// key/proxy is available so callers can fall back to GeckoTerminal public.
async function cgOnchain(path) {
  const proxy = getProxyBase();
  if (proxy) return fetchJson(`${proxy}${path}`);
  const key = getApiKey();
  if (!key) return null;
  // Hackathon Analyst keys also carry the CG- prefix but use pro-api +
  // x-cg-pro-api-key (per CoinGecko's hackathon email). Try pro first,
  // fall back to the demo base/header on auth failure.
  try {
    return await fetchJson(`${CG_PRO_BASE}${path}`, { "x-cg-pro-api-key": key });
  } catch (e) {
    if (/HTTP (401|403)/.test(e.message)) {
      return fetchJson(`${CG_DEMO_BASE}${path}`, { "x-cg-demo-api-key": key });
    }
    throw e;
  }
}

const num = (v) => (v == null ? null : Number(v));

// --- Token snapshot -----------------------------------------------------------
// Normalized shape consumed by scoring.scoreToken().
export async function fetchTokenSnapshot(address) {
  // Prefer the CoinGecko Pro onchain endpoints when a key/proxy is
  // configured (higher rate limits, same response shape); fall back to
  // the public GeckoTerminal API (CoinGecko's onchain data layer).
  let tokenRes, poolsRes;
  const cgToken = await cgOnchain(`/onchain/networks/solana/tokens/${address}`).catch(() => null);
  if (cgToken?.data?.attributes) {
    tokenRes = cgToken;
    poolsRes = await cgOnchain(`/onchain/networks/solana/tokens/${address}/pools?page=1`);
  } else {
    [tokenRes, poolsRes] = await Promise.all([
      fetchJson(`${GT_BASE}/networks/solana/tokens/${address}`),
      fetchJson(`${GT_BASE}/networks/solana/tokens/${address}/pools?page=1`),
    ]);
  }
  const t = tokenRes.data.attributes;
  const pools = (poolsRes.data || []).map((p) => p.attributes);
  const top = pools[0] || null;

  // Aggregate 24h activity across the token's pools (top page).
  const tx24h = { buys: 0, sells: 0, uniqueTraders: 0 };
  let volume24hUsd = 0;
  for (const p of pools) {
    const tx = p.transactions?.h24 || {};
    tx24h.buys += tx.buys || 0;
    tx24h.sells += tx.sells || 0;
    tx24h.uniqueTraders += tx.unique_traders || 0;
    volume24hUsd += num(p.volume_usd?.h24) || 0;
  }

  // Holder data enriches the score but must never block rendering:
  // give it a 6s budget, then proceed without it (UI flags the gap).
  const holders = await Promise.race([
    fetchHolders(address).catch(() => null),
    new Promise((r) => setTimeout(() => r(null), 6000)),
  ]);

  return {
    address,
    name: t.name,
    symbol: t.symbol,
    imageUrl: t.image_url,
    priceUsd: num(t.price_usd),
    marketCapUsd: num(t.market_cap_usd),
    fdvUsd: num(t.fdv_usd),
    totalReserveUsd: num(t.total_reserve_in_usd),
    volume24hUsd: num(t.volume_usd?.h24) ?? volume24hUsd,
    topPoolReserveUsd: top ? num(top.reserve_in_usd) : null,
    topPoolName: top?.name || null,
    topPoolAgeDays: top?.pool_created_at
      ? (Date.now() - new Date(top.pool_created_at).getTime()) / 86400000
      : null,
    priceChange1hPct: top ? num(top.price_change_percentage?.h1) : null,
    priceChange24hPct: top ? num(top.price_change_percentage?.h24) : null,
    tx24h,
    holders,
    pools: pools.slice(0, 5).map((p) => ({
      name: p.name,
      reserveUsd: num(p.reserve_in_usd),
      volume24hUsd: num(p.volume_usd?.h24),
      dex: p.dex_id || null,
    })),
    source: holders ? "CoinGecko Onchain API" : "GeckoTerminal public API (CoinGecko onchain data)",
  };
}

// Holder distribution: CoinGecko token info (holders.count +
// distribution_percentage.top_10) and, on Analyst tier, top_holders detail.
// Falls back to Solana RPC getTokenLargestAccounts in the browser.
export async function fetchHolders(address) {
  const info = await cgOnchain(`/onchain/networks/solana/tokens/${address}/info`);
  if (info?.data?.attributes?.holders) {
    const h = info.data.attributes.holders;
    let top1Pct = null;
    const top = await cgOnchain(
      `/onchain/networks/solana/tokens/${address}/top_holders?holders=10`
    ).catch(() => null);
    const list = top?.data?.attributes?.holders;
    if (Array.isArray(list) && list.length) top1Pct = num(list[0].percentage);
    return {
      count: h.count ?? null,
      top10Pct: num(h.distribution_percentage?.top_10),
      top1Pct,
      source: "CoinGecko Onchain API (live)",
    };
  }
  const snap = await fetchHoldersSnapshot(address).catch(() => null);
  if (snap) return snap;
  return fetchHoldersViaRpc(address);
}

// Bundled holder snapshot generated from the CoinGecko Analyst API
// (holders-snapshot.json, refreshed at build/submission time). Used when
// no key/proxy is configured in the browser, so the holder dimension
// still renders with real CoinGecko data; the UI labels it with its
// generation date. Live key/proxy data always takes precedence.
let snapshotCache = null;
export async function fetchHoldersSnapshot(address) {
  if (!snapshotCache) {
    const res = await fetch("./holders-snapshot.json");
    if (!res.ok) return null;
    snapshotCache = await res.json();
  }
  const t = snapshotCache.tokens?.[address];
  if (!t) return null;
  return {
    count: t.count ?? null,
    top10Pct: t.top10Pct ?? null,
    top1Pct: t.top1Pct ?? null,
    source: `CoinGecko Onchain API (snapshot ${String(snapshotCache.generated_at || "").slice(0, 10)})`,
  };
}

const RPC_ENDPOINTS = [
  "https://api.mainnet-beta.solana.com",
  "https://solana-rpc.publicnode.com",
  "https://rpc.ankr.com/solana",
];

async function rpcCall(method, params) {
  let lastErr;
  for (const ep of RPC_ENDPOINTS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(ep, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
          signal: AbortSignal.timeout(8000),
        });
        if (res.status === 429) { await new Promise((r) => setTimeout(r, 900)); continue; }
        if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
        const j = await res.json();
        if (j.error) throw new Error(j.error.message || "RPC error");
        return j.result;
      } catch (e) { lastErr = e; }
    }
  }
  throw lastErr || new Error("RPC unavailable");
}

export async function fetchHoldersViaRpc(address) {
  const [largest, supply] = await Promise.all([
    rpcCall("getTokenLargestAccounts", [address]),
    rpcCall("getTokenSupply", [address]),
  ]);
  const total = supply?.value?.uiAmount;
  const accounts = largest?.value || [];
  if (!total || !accounts.length) return null;
  const sorted = [...accounts].sort((a, b) => b.uiAmount - a.uiAmount);
  const top10 = sorted.slice(0, 10).reduce((s, a) => s + a.uiAmount, 0);
  return {
    count: null,
    top10Pct: (top10 / total) * 100,
    top1Pct: (sorted[0].uiAmount / total) * 100,
    source: "Solana RPC getTokenLargestAccounts (fallback)",
  };
}

// --- Discovery -----------------------------------------------------------------
export async function searchTokens(query) {
  const res = await fetchJson(
    `${GT_BASE}/search/pools?query=${encodeURIComponent(query)}&network=solana`
  );
  const seen = new Set();
  const out = [];
  for (const p of res.data || []) {
    const baseId = p.relationships?.base_token?.data?.id || "";
    const addr = baseId.replace("solana_", "");
    if (!addr || seen.has(addr)) continue;
    seen.add(addr);
    out.push({
      address: addr,
      poolName: p.attributes.name,
      reserveUsd: num(p.attributes.reserve_in_usd),
      volume24hUsd: num(p.attributes.volume_usd?.h24),
    });
    if (out.length >= 8) break;
  }
  return out;
}

export async function trendingPools() {
  const res = await fetchJson(`${GT_BASE}/networks/solana/trending_pools?page=1`);
  return (res.data || []).slice(0, 12).map((p) => ({
    address: (p.relationships?.base_token?.data?.id || "").replace("solana_", ""),
    poolName: p.attributes.name,
    reserveUsd: num(p.attributes.reserve_in_usd),
    volume24hUsd: num(p.attributes.volume_usd?.h24),
    change24hPct: num(p.attributes.price_change_percentage?.h24),
  })).filter((x) => x.address);
}

// --- Wallet (read-only) ---------------------------------------------------------
// CoinGecko wallet balances endpoint when key/proxy available; else Solana RPC
// getTokenAccountsByOwner. Read-only: no signing, no transactions.
export async function fetchWalletHoldings(walletAddress) {
  const cg = await cgOnchain(`/onchain/wallets/${walletAddress}/balances`).catch(() => null);
  if (cg?.data?.attributes?.tokens) {
    return cg.data.attributes.tokens
      .filter((t) => t.network === "solana" || t.network_id === "solana")
      .map((t) => ({ address: t.address, symbol: t.symbol || null, balance: num(t.balance) }))
      .filter((t) => t.address);
  }
  const res = await rpcCall("getTokenAccountsByOwner", [
    walletAddress,
    { programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" },
    { encoding: "jsonParsed" },
  ]);
  return (res?.value || [])
    .map((a) => ({
      address: a.account.data.parsed.info.mint,
      balance: a.account.data.parsed.info.tokenAmount.uiAmount,
    }))
    .filter((t) => t.balance > 0);
}

export const isSolanaAddress = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test((s || "").trim());
