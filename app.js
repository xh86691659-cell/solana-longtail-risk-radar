import { fetchTokenSnapshot, searchTokens, trendingPools, fetchWalletHoldings, isSolanaAddress } from "./src/data.js";
import { scoreToken } from "./src/scoring.js";

const $ = (id) => document.getElementById(id);
const fmtUsd = (v) => v == null ? "—" : v >= 1e6 ? `$${(v/1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v/1e3).toFixed(1)}k` : `$${v.toFixed(0)}`;
const fmtNum = (v) => v == null ? "—" : Math.round(v).toLocaleString("en-US");
const fmtPct = (v, d=1) => v == null ? "—" : `${v.toFixed(d)}%`;
const colorFor = (s) => s == null ? "#5b6b8c" : s < 25 ? "#2ee6a8" : s < 45 ? "#a7e635" : s < 65 ? "#ffb703" : s < 82 ? "#fb8500" : "#ef476f";

let lastResult = null;

function setStatus(msg, isError=false) {
  const el = $("status");
  if (!msg) { el.hidden = true; return; }
  el.hidden = false; el.textContent = msg;
  el.className = "status" + (isError ? " error" : "");
}

async function analyze(address) {
  setStatus("Fetching live onchain data…");
  $("result").hidden = true;
  try {
    const snap = await fetchTokenSnapshot(address);
    const r = scoreToken(snap);
    lastResult = { snap, r };
    render(snap, r);
    setStatus("");
    $("result").hidden = false;
    $("result").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) {
    setStatus(`Could not load that token (${e.message}). Check the address and try again.`, true);
  }
}

function render(s, r) {
  $("tok-img").src = s.imageUrl || "";
  $("tok-name").textContent = `${s.name} (${s.symbol})`;
  $("tok-meta").textContent = `${s.address.slice(0,6)}…${s.address.slice(-4)} · Price $${s.priceUsd?.toPrecision(4) ?? "—"} · MCap ${fmtUsd(s.marketCapUsd ?? s.fdvUsd)} · Liquidity ${fmtUsd(s.totalReserveUsd)}`;

  const arc = $("gauge-arc");
  const score = r.composite ?? 0;
  arc.style.stroke = colorFor(score);
  arc.setAttribute("stroke-dashoffset", String(267 - (267 * Math.min(100, score)) / 100));
  $("score-num").textContent = r.composite == null ? "–" : Math.round(r.composite);
  $("score-num").style.color = colorFor(score);
  $("score-grade").textContent = `Grade ${r.grade.letter} — ${r.grade.label}`;
  $("score-grade").style.color = colorFor(score);

  $("flags").innerHTML = r.flags.map((f) => `<div class="flag">⚠ ${f}</div>`).join("");
  $("source-line").textContent = `Source: ${s.source}. Holder data: ${s.holders?.source || "unavailable (add a CoinGecko API key below)"}.`;

  const tx = s.tx24h || {};
  const dims = [
    ["Liquidity depth", r.dims.liquidity, `Reserve ${fmtUsd(s.totalReserveUsd)} · top pool ${fmtPct((r.derived.topPoolShare ?? 0) * 100, 0)} of liquidity · liq/mcap ${fmtPct((r.derived.liquidityToMcap ?? 0) * 100)}`],
    ["Holder concentration", r.dims.holders, s.holders ? `Top 10 hold ${fmtPct(s.holders.top10Pct)}${s.holders.top1Pct != null ? ` · top 1 ${fmtPct(s.holders.top1Pct)}` : ""}${s.holders.count != null ? ` · ${fmtNum(s.holders.count)} holders` : ""}` : "Holder distribution unavailable — add a CoinGecko API key in Methodology"],
    ["Trading activity", r.dims.activity, `${fmtNum(tx.uniqueTraders)} unique traders · ${fmtNum((tx.buys||0)+(tx.sells||0))} txs (24h) · sell share ${fmtPct((r.derived.sellShare ?? 0) * 100, 0)}`],
    ["Anomaly signals", r.dims.anomaly, `1h ${fmtPct(s.priceChange1hPct)} · 24h ${fmtPct(s.priceChange24hPct)} · vol/liq ${r.derived.volumeToLiquidity?.toFixed(2) ?? "—"} · top pool age ${s.topPoolAgeDays != null ? (s.topPoolAgeDays < 1 ? `${(s.topPoolAgeDays*24).toFixed(1)}h` : `${s.topPoolAgeDays.toFixed(1)}d`) : "—"}`],
  ];
  $("dims").innerHTML = dims.map(([name, v, metrics]) => `
    <div class="dim">
      <div class="dim-head"><b>${name}</b><span style="color:${colorFor(v)}">${v == null ? "n/a" : Math.round(v) + " / 100"}</span></div>
      <div class="bar"><i style="width:${v ?? 0}%;background:${colorFor(v)}"></i></div>
      <div class="dim-metrics">${metrics}</div>
    </div>`).join("");

  $("pools-body").innerHTML = s.pools.map((p) =>
    `<tr><td>${p.name}</td><td>${fmtUsd(p.reserveUsd)}</td><td>${fmtUsd(p.volume24hUsd)}</td></tr>`).join("");
}

// --- Search ------------------------------------------------------------------
$("search-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = $("search-input").value.trim();
  if (!q) return;
  if (isSolanaAddress(q)) { $("search-results").hidden = true; return analyze(q); }
  setStatus("Searching…");
  try {
    const results = await searchTokens(q);
    setStatus("");
    const box = $("search-results");
    if (!results.length) { setStatus("No Solana pools found for that search.", true); return; }
    box.hidden = false;
    box.innerHTML = results.map((r) =>
      `<button data-addr="${r.address}"><span>${r.poolName}</span><span class="muted">liq ${fmtUsd(r.reserveUsd)} · vol ${fmtUsd(r.volume24hUsd)}</span></button>`).join("");
    box.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { box.hidden = true; analyze(b.dataset.addr); }));
  } catch (err) { setStatus(`Search failed (${err.message}).`, true); }
});

document.querySelectorAll(".chip").forEach((c) => c.addEventListener("click", () => analyze(c.dataset.addr)));

// --- Tabs ---------------------------------------------------------------------
$("tab-token").addEventListener("click", () => { $("tab-token").classList.add("active"); $("tab-wallet").classList.remove("active"); $("pane-token").hidden = false; $("pane-wallet").hidden = true; });
$("tab-wallet").addEventListener("click", () => { $("tab-wallet").classList.add("active"); $("tab-token").classList.remove("active"); $("pane-wallet").hidden = false; $("pane-token").hidden = true; });

// --- Wallet -------------------------------------------------------------------
$("wallet-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const w = $("wallet-input").value.trim();
  if (!isSolanaAddress(w)) { setStatus("That does not look like a Solana wallet address.", true); return; }
  setStatus("Scanning wallet holdings (read-only)…");
  const box = $("wallet-results"); box.innerHTML = "";
  try {
    const holdings = await fetchWalletHoldings(w);
    if (!holdings.length) { setStatus("No SPL token holdings found for that wallet.", true); return; }
    setStatus(`Found ${holdings.length} holdings. Scoring the top ${Math.min(8, holdings.length)}…`);
    for (const h of holdings.slice(0, 8)) {
      const row = document.createElement("div"); row.className = "wallet-row";
      row.innerHTML = `<span>${h.symbol || h.address.slice(0,6) + "…" + h.address.slice(-4)}</span><span class="muted">scoring…</span>`;
      box.appendChild(row);
      try {
        const snap = await fetchTokenSnapshot(h.address);
        const r = scoreToken(snap);
        row.innerHTML = `<span><b>${snap.symbol}</b> <span class="muted">${snap.name}</span></span><span style="color:${colorFor(r.composite)}"><b>${r.composite == null ? "n/a" : Math.round(r.composite)}</b> · Grade ${r.grade.letter}</span><button class="btn-secondary">Details</button>`;
        row.querySelector("button").addEventListener("click", () => { lastResult = { snap, r }; render(snap, r); $("result").hidden = false; $("result").scrollIntoView({ behavior: "smooth" }); });
      } catch { row.innerHTML = `<span>${h.address.slice(0,6)}…</span><span class="muted">no pool data</span>`; }
    }
    setStatus("");
  } catch (err) { setStatus(`Wallet scan failed (${err.message}).`, true); }
});

// --- Share card ---------------------------------------------------------------
$("btn-share").addEventListener("click", () => {
  if (!lastResult) return;
  const { snap: s, r } = lastResult;
  const c = $("share-canvas"); const x = c.getContext("2d");
  x.fillStyle = "#0a0f1c"; x.fillRect(0, 0, 1200, 630);
  x.strokeStyle = "#22304f"; x.lineWidth = 3; x.strokeRect(24, 24, 1152, 582);
  x.fillStyle = "#e8eefc"; x.font = "700 52px system-ui, sans-serif";
  x.fillText(`${s.symbol} — Risk Radar`, 60, 110);
  x.font = "400 28px system-ui, sans-serif"; x.fillStyle = "#93a4c4";
  x.fillText(`${s.name} · Solana · Liquidity ${fmtUsd(s.totalReserveUsd)} · MCap ${fmtUsd(s.marketCapUsd ?? s.fdvUsd)}`, 60, 158);
  const col = colorFor(r.composite);
  x.fillStyle = col; x.font = "800 190px system-ui, sans-serif";
  x.fillText(r.composite == null ? "–" : String(Math.round(r.composite)), 60, 400);
  x.font = "700 44px system-ui, sans-serif";
  // Grade line sits below the dimension block: the longest grade text
  // ("Grade ? — Insufficient data") extends past x=560, so it must clear
  // the Anomaly bar vertically (bar bottom = 228 + 3*57 + 26 = 425).
  x.fillText(`Grade ${r.grade.letter} — ${r.grade.label}`, 60, 492);
  const dims = [["Liquidity", r.dims.liquidity], ["Holders", r.dims.holders], ["Activity", r.dims.activity], ["Anomaly", r.dims.anomaly]];
  x.font = "600 30px system-ui, sans-serif";
  dims.forEach(([n, v], i) => {
    const y = 228 + i * 57;
    x.fillStyle = "#93a4c4"; x.fillText(n, 560, y);
    x.fillStyle = "#12203f"; x.fillRect(560, y + 10, 520, 16);
    x.fillStyle = colorFor(v); if (v != null) x.fillRect(560, y + 10, (520 * v) / 100, 16);
    x.fillStyle = "#e8eefc"; x.fillText(v == null ? "n/a" : String(Math.round(v)), 1090, y);
  });
  x.fillStyle = "#93a4c4"; x.font = "400 24px system-ui, sans-serif";
  x.fillText("Data by CoinGecko API · Long-Tail Token Risk Radar · Not financial advice", 60, 566);
  const a = document.createElement("a");
  a.download = `${s.symbol}-risk-card.png`; a.href = c.toDataURL("image/png"); a.click();
});

$("btn-copy").addEventListener("click", async () => {
  if (!lastResult) return;
  const { snap: s, r } = lastResult;
  const txt = `${s.symbol} (${s.name}) — Risk Score ${r.composite == null ? "n/a" : Math.round(r.composite)}/100, Grade ${r.grade.letter} (${r.grade.label}). Liquidity ${fmtUsd(s.totalReserveUsd)}, 24h volume ${fmtUsd(s.volume24hUsd)}${s.holders?.top10Pct != null ? `, top-10 holders ${fmtPct(s.holders.top10Pct)}` : ""}. Data by CoinGecko API. Not financial advice.`;
  await navigator.clipboard.writeText(txt).catch(() => {});
  setStatus("Summary copied to clipboard.");
});

// --- API key ------------------------------------------------------------------
$("key-save").addEventListener("click", () => {
  const k = $("key-input").value.trim();
  if (k) { localStorage.setItem("cg_api_key", k); $("key-status").textContent = "Key saved in this browser. Holder distribution is now enabled — re-run a check."; }
  else { localStorage.removeItem("cg_api_key"); $("key-status").textContent = "Key cleared."; }
});
if (localStorage.getItem("cg_api_key")) $("key-status").textContent = "A CoinGecko API key is saved in this browser (holder distribution enabled).";

// --- Trending -----------------------------------------------------------------
(async () => {
  try {
    const items = await trendingPools();
    $("trending").innerHTML = items.map((t) => `
      <button class="trend-item" data-addr="${t.address}">
        <div class="nm">${t.poolName}</div>
        <div class="mt">liq ${fmtUsd(t.reserveUsd)} · vol ${fmtUsd(t.volume24hUsd)} · 24h <span class="${(t.change24hPct ?? 0) >= 0 ? "pos" : "neg"}">${fmtPct(t.change24hPct)}</span></div>
      </button>`).join("");
    document.querySelectorAll(".trend-item").forEach((b) => b.addEventListener("click", () => analyze(b.dataset.addr)));
  } catch { $("trending").textContent = "Trending data temporarily unavailable."; }
})();

// Deep link: ?token=ADDRESS
const deep = new URLSearchParams(location.search).get("token");
if (deep && isSolanaAddress(deep)) analyze(deep);
