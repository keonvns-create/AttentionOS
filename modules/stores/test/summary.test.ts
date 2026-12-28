import { describe, expect, it } from "vitest";
import type { StoreOrder, StoreProduct } from "@attentionos/core";
import { composeReport, summarize } from "../src/lib/summary.ts";

const NOW = new Date("2026-10-14T20:00:00Z");
const info = { name: "Examplebrand Studio", domain: "examplebrand-demo.myshopify.com", currency: "USD" };
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const order = (name: string, d: number, total: number, extra: Partial<StoreOrder> = {}): StoreOrder => ({
  id: name, name, createdAt: daysAgo(d), total, currency: "USD", financialStatus: "PAID", fulfillmentStatus: "UNFULFILLED", itemCount: 1, freeItemCount: 0, ...extra,
});
const product = (title: string, price: number, inventory: number | null, status: StoreProduct["status"] = "active"): StoreProduct => ({ id: title, title, status, price, inventory });
const opts = { lateAfterDays: 3, lowStockAt: 5 };

describe("store summary", () => {
  it("counts today and this week, leaving cancelled orders out", () => {
    const s = summarize(info, [
      order("#1005", 0.2, 25.99), order("#1004", 2, 40.11, { fulfillmentStatus: "FULFILLED" }),
      order("#1003", 6, 10, { fulfillmentStatus: "FULFILLED" }), order("#1002", 1, 99, { cancelledAt: daysAgo(0.5) }),
    ], [], NOW, opts);
    expect(s.today).toEqual({ orders: 1, sales: 25.99 });
    expect(s.week).toEqual({ orders: 3, sales: 76.1 });
  });

  it("finds late, free-item, $0 and low-stock problems", () => {
    const s = summarize(info, [
      order("#1010", 5, 30), order("#1011", 9, 20), order("#1012", 4, 15, { fulfillmentStatus: "FULFILLED" }),
      order("#1013", 1, 0, { freeItemCount: 2, fulfillmentStatus: "FULFILLED" }),
    ], [product("Demo Mug", 12, 0), product("Demo Print", 0, null), product("Demo Tote", 20, 4), product("Demo Cap", 15, 40), product("Old Sticker", 0, 0, "draft")], NOW, opts);
    expect(s.late).toEqual([{ name: "#1011", days: 9 }, { name: "#1010", days: 5 }]);
    expect(s.freeItemOrders).toEqual(["#1013"]);
    expect(s.zeroPriceProducts).toEqual(["Demo Print"]);
    expect(s.lowStock).toEqual([{ title: "Demo Mug", left: 0 }, { title: "Demo Tote", left: 4 }]);
    expect(s.activeProducts).toBe(4);
    const text = composeReport(s);
    expect(text).toContain("#1011 (9d)");
    expect(text).toContain("Sold out: Demo Mug");
    expect(text).toContain("Next: Ship #1011 first.");
  });

  it("says all clear when nothing needs the owner", () => {
    const text = composeReport(summarize(info, [order("#1020", 0.1, 12.5, { fulfillmentStatus: "FULFILLED" })], [product("Demo Cap", 15, 40)], NOW, opts));
    expect(text).toContain("Today: 1 order, $12.50");
    expect(text).toContain("All clear: 1 products for sale");
    expect(text).not.toContain("Next:");
  });
});
