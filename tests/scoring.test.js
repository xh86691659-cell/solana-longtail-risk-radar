import { test } from "node:test";
import assert from "node:assert/strict";
import {
  piecewise, liquidityRisk, holderRisk, activityRisk, anomalyRisk,
  compositeRisk, grade, scoreToken,
} from "../src/scoring.js";

test("piecewise interpolates and clamps at anchors", () => {
  const a = [[0, 0], [10, 100]];
  assert.equal(piecewise(-5, a), 0);
  assert.equal(piecewise(5, a), 50);
  assert.equal(piecewise(99, a), 100);
  assert.equal(piecewise(null, a), null);
});

test("deep liquidity scores low risk, thin liquidity high", () => {
  const deep = liquidityRisk({ totalReserveUsd: 5_000_000, topPoolShare: 0.4, liquidityToMcap: 0.15 });
  const thin = liquidityRisk({ totalReserveUsd: 800, topPoolShare: 0.98, liquidityToMcap: 0.003 });
  assert.ok(deep < 25, `deep=${deep}`);
  assert.ok(thin > 85, `thin=${thin}`);
});

test("holder concentration dominates holder risk", () => {
  const distributed = holderRisk({ top10Pct: 12, top1Pct: 2, holderCount: 120000 });
  const whale = holderRisk({ top10Pct: 78, top1Pct: 41, holderCount: 300 });
  assert.ok(distributed < 20, `distributed=${distributed}`);
  assert.ok(whale > 80, `whale=${whale}`);
});

test("activity: dead token risky, active token safer, sell pressure adds risk", () => {
  const dead = activityRisk({ uniqueTraders24h: 3, txCount24h: 5, sellShare: 0.5 });
  const active = activityRisk({ uniqueTraders24h: 4000, txCount24h: 20000, sellShare: 0.48 });
  const dumping = activityRisk({ uniqueTraders24h: 4000, txCount24h: 20000, sellShare: 0.9 });
  assert.ok(dead > 75);
  assert.ok(active < 25);
  assert.ok(dumping > active + 10);
});

test("anomaly: fresh pool + violent moves score high", () => {
  const calm = anomalyRisk({ absChange1hPct: 0.5, absChange24hPct: 2, volumeToLiquidity: 0.3, poolAgeDays: 400 });
  const wild = anomalyRisk({ absChange1hPct: 35, absChange24hPct: 180, volumeToLiquidity: 9, poolAgeDays: 0.1 });
  assert.ok(calm < 20);
  assert.ok(wild > 80);
});

test("composite renormalizes when a dimension is missing", () => {
  const full = compositeRisk({ liquidity: 20, holders: 20, activity: 20, anomaly: 20 });
  const partial = compositeRisk({ liquidity: 20, holders: null, activity: 20, anomaly: 20 });
  assert.equal(Math.round(full), 20);
  assert.equal(Math.round(partial), 20);
  assert.equal(compositeRisk({}), null);
});

test("grades map to bands", () => {
  assert.equal(grade(10).letter, "A");
  assert.equal(grade(35).letter, "B");
  assert.equal(grade(55).letter, "C");
  assert.equal(grade(75).letter, "D");
  assert.equal(grade(90).letter, "F");
  assert.equal(grade(null).letter, "?");
});

test("scoreToken end-to-end: BONK-like profile is low-moderate risk", () => {
  const s = {
    totalReserveUsd: 2_400_000, topPoolReserveUsd: 900_000,
    marketCapUsd: 900_000_000, fdvUsd: 950_000_000,
    volume24hUsd: 60_000_000,
    priceChange1hPct: 0.8, priceChange24hPct: 3.2,
    topPoolAgeDays: 700,
    tx24h: { buys: 30000, sells: 28000, uniqueTraders: 9000 },
    holders: { count: 800000, top10Pct: 18, top1Pct: 3 },
  };
  const r = scoreToken(s);
  assert.ok(r.composite < 30, `composite=${r.composite}`);
  assert.ok(["A", "B"].includes(r.grade.letter));
});

test("scoreToken end-to-end: fresh pump-style token is extreme risk with flags", () => {
  const s = {
    totalReserveUsd: 4200, topPoolReserveUsd: 4200,
    marketCapUsd: 180000, fdvUsd: 180000,
    volume24hUsd: 38000,
    priceChange1hPct: -42, priceChange24hPct: 260,
    topPoolAgeDays: 0.3,
    tx24h: { buys: 120, sells: 340, uniqueTraders: 90 },
    holders: { count: 140, top10Pct: 71, top1Pct: 28 },
  };
  const r = scoreToken(s);
  assert.ok(r.composite > 75, `composite=${r.composite}`);
  assert.ok(r.flags.some((f) => f.includes("Top 10")));
  assert.ok(r.flags.some((f) => f.includes("24h old")));
});

test("scoreToken handles missing holder data with flag", () => {
  const s = {
    totalReserveUsd: 500000, topPoolReserveUsd: 200000,
    marketCapUsd: 5000000, volume24hUsd: 200000,
    priceChange1hPct: 1, priceChange24hPct: 5, topPoolAgeDays: 60,
    tx24h: { buys: 500, sells: 480, uniqueTraders: 300 },
    holders: null,
  };
  const r = scoreToken(s);
  assert.equal(r.dims.holders, null);
  assert.ok(r.composite != null);
  assert.ok(r.flags.some((f) => f.includes("Holder data unavailable")));
});
