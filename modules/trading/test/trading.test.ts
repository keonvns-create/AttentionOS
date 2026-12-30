import { describe, expect, it } from "vitest";
import type { BrokerAccount, PriceBar } from "@attentionos/core";
import { atr, bestPlans, planFor, riskProblems } from "../src/lib/plan.ts";

const rules = { maxLossPerTrade: 50, maxPositionUsd: 2000, rewardRisk: 2 };
function bars(closes: number[]): PriceBar[] {
  return closes.map((c, i) => ({ t: `2026-10-${String((i % 28) + 1).padStart(2, "0")}`, o: c, h: c + 0.5, l: c - 0.5, c, v: 1000 }));
}
const flat = Array.from({ length: 55 }, () => 20);

describe("trade ideas", () => {
  it("finds a breakout above the 20-day high and sizes it to the loss limit", () => {
    const p = planFor("demo", bars([...flat, 21]), rules)!;
    expect(p.symbol).toBe("DEMO");
    expect(p.setup).toBe("breakout");
    expect(p.stop).toBeLessThan(p.entry);
    expect(p.target).toBeCloseTo(p.entry + 2 * (p.entry - p.stop), 1);
    expect(p.qty * (p.entry - p.stop)).toBeLessThanOrEqual(50.01);
    expect(p.qty * p.entry).toBeLessThanOrEqual(2000.01);
  });

  it("finds nothing in a flat market or with too little history", () => {
    expect(planFor("DEMO", bars([...flat, 20]), rules)).toBeNull();
    expect(planFor("DEMO", bars([20, 21]), rules)).toBeNull();
  });

  it("keeps the strongest ideas", () => {
    const a = planFor("AAA", bars([...flat, 21]), rules);
    const b = planFor("BBB", bars([...flat, 22]), rules);
    expect(bestPlans([a, null, b], 1).map((p) => p.symbol)).toEqual(["BBB"]);
  });

  it("sizes crypto in fractions", () => {
    const coin = (c: number) => Array.from({ length: 55 }, () => c);
    const p = planFor("DEMO/USD", bars([...coin(20), 21]).map((b) => ({ ...b, h: b.c * 1.02, l: b.c * 0.98 })), { ...rules, maxLossPerTrade: 5 })!;
    expect(p.symbol).toBe("DEMO/USD");
    expect(Number.isInteger(p.qty)).toBe(false);
    expect(p.qty * (p.entry - p.stop)).toBeLessThanOrEqual(5.01);
  });

  it("measures the average daily range", () => {
    expect(atr(bars(flat))).toBeCloseTo(1, 5);
  });
});

describe("risk checks before a trade goes", () => {
  const account: BrokerAccount = { equity: 100_000, lastEquity: 100_000, cash: 50_000, buyingPower: 100_000, paper: true, status: "ACTIVE", dayTrades: 0 };
  const plan = { symbol: "DEMO", entry: 20, stop: 19, target: 22, qty: 50, day: "2026-12-29" };
  const s = { maxLossPerTrade: 50, dailyLossLimit: 150, maxPositionUsd: 2000, maxTradesPerDay: 3 };
  const base = { plan, account, positions: [], tradesToday: 0, today: "2026-12-30", s };

  it("passes a trade inside every limit", () => {
    expect(riskProblems(base)).toEqual([]);
  });

  it("stops at the daily loss limit, the trade count, a holding, size and a live account", () => {
    expect(riskProblems({ ...base, account: { ...account, equity: 99_800 } }).join(" ")).toMatch(/daily limit/);
    expect(riskProblems({ ...base, tradesToday: 3 }).join(" ")).toMatch(/trades today/);
    expect(riskProblems({ ...base, positions: [{ symbol: "demo", qty: 1, avgPrice: 1, price: 1, value: 1, unrealized: 0 }] }).join(" ")).toMatch(/already hold/);
    expect(riskProblems({ ...base, plan: { ...plan, qty: 200 } }).join(" ")).toMatch(/per trade/);
    expect(riskProblems({ ...base, account: { ...account, paper: false } }).join(" ")).toMatch(/practice account/);
    expect(riskProblems({ ...base, today: "2027-01-08" }).join(" ")).toMatch(/too old/);
  });
});
