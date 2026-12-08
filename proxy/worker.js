// Optional Cloudflare Worker proxy for the CoinGecko Analyst API key.
// Deploy: `npx wrangler deploy` with secret CG_API_KEY set via
// `npx wrangler secret put CG_API_KEY`. Then set window.__CG_PROXY__ in the
// deployed site config to this worker's URL + "/api/v3".
// The key never appears in the repo or in browser-visible code.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/v3/onchain/")) {
      return new Response("Not found", { status: 404 });
    }
    const target = `https://pro-api.coingecko.com${url.pathname}${url.search}`;
    const res = await fetch(target, {
      headers: {
        Accept: "application/json",
        "x-cg-pro-api-key": env.CG_API_KEY,
      },
    });
    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=30",
      },
    });
  },
};
