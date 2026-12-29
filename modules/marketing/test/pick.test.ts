import { describe, expect, it } from "vitest";
import type { StoreOrder, StoreProduct } from "@attentionos/core";
import { cannotMarket, pickProducts, unitsSold } from "../src/lib/pick.ts";
import { copyProblems } from "../src/lib/rules.ts";
import { buildPlanPrompt } from "../src/lib/prompt.ts";
import { composePlanReport, weekOf } from "../src/lib/plan.ts";

const product = (id: string, extra: Partial<StoreProduct> = {}): StoreProduct => ({
  id, title: `Demo ${id}`, status: "active", price: 20, inventory: null, url: `https://shop.example/products/${id}`, ...extra,
});
const order = (lines: { productId?: string; title: string; quantity: number }[], extra: Partial<StoreOrder> = {}): StoreOrder => ({
  id: "o", name: "#1001", createdAt: "2026-12-20T10:00:00Z", total: 20, currency: "USD", financialStatus: "PAID", fulfillmentStatus: "FULFILLED", itemCount: 1, freeItemCount: 0, lines, ...extra,
});
const opts = { count: 2, restIds: new Set<string>(), skipTitles: [], week: "2026-12-28", currency: "USD", lookbackDays: 30 };

describe("picking products", () => {
  it("only markets live, priced, in-stock products with a page", () => {
    expect(cannotMarket(product("a"))).toBeNull();
    expect(cannotMarket(product("b", { url: undefined }))).toBe("not on the online store");
    expect(cannotMarket(product("c", { price: 0 }))).toBe("priced at $0");
    expect(cannotMarket(product("d", { inventory: 0 }))).toBe("sold out");
    expect(cannotMarket(product("e", { status: "draft" }))).toBe("not live");
  });

  it("counts units sold, leaving cancelled orders out", () => {
    const sold = unitsSold([order([{ productId: "a", title: "A", quantity: 2 }]), order([{ productId: "a", title: "A", quantity: 5 }], { cancelledAt: "2026-12-21T00:00:00Z" }), order([{ title: "Gone", quantity: 1 }])]);
    expect(sold.get("a")).toBe(2);
    expect(sold.size).toBe(1);
  });

  it("puts best sellers first, then sales, and says why with the store's own numbers", () => {
    const picks = pickProducts(
      [product("plain"), product("sale", { price: 15, compareAtPrice: 25 }), product("seller")],
      [order([{ productId: "seller", title: "Seller", quantity: 3 }])],
      opts,
    );
    expect(picks.map((p) => p.id)).toEqual(["seller", "sale"]);
    expect(picks[0]!.reasons).toEqual(["3 sold in the last 30 days"]);
    expect(picks[1]!.reasons).toEqual(["on sale: $15.00, was $25.00"]);
  });

  it("rests products featured lately unless nothing else is ready, and skips the owner's list", () => {
    const products = [product("a"), product("b"), product("c")];
    const picks = pickProducts(products, [], { ...opts, count: 2, restIds: new Set(["a", "b"]), skipTitles: ["demo c"] });
    expect(picks.map((p) => p.id).sort()).toEqual(["a", "b"]);
    expect(picks[0]!.reasons[0]).toBe("featured recently, but nothing else is ready");
  });
});

describe("checking marketing copy", () => {
  const [sale] = pickProducts([product("lamp", { price: 15, compareAtPrice: 30 })], [], { ...opts, count: 1 });
  it("passes copy that sticks to the store's facts", () => {
    expect(copyProblems("Only $15.00, 50% off. https://shop.example/products/lamp", [sale!])).toEqual([]);
  });
  it("holds back invented prices, discounts, links and promises", () => {
    const problems = copyProblems("Now $9.99, 70% off with code SAVE. Free shipping! Ends tonight. https://other.example/x", [sale!]);
    expect(problems).toEqual(expect.arrayContaining([
      "a price that isn't in the store ($9.99)", "a discount that isn't real (70% off)", "a link that isn't one of the products' own pages",
      "a discount code", "free shipping", "a deadline or scarcity claim",
    ]));
  });
  it("allows 'best-selling' only for a product that actually sold", () => {
    expect(copyProblems("Our best-selling lamp", [sale!])).toEqual(["a ranking claim"]);
    expect(copyProblems("Our best-selling lamp", [sale!], { bestSellers: ["lamp"] })).toEqual([]);
  });
});

describe("the plan", () => {
  it("starts the week on Monday in the store's time zone", () => {
    expect(weekOf(new Date("2026-12-28T06:00:00Z"), "America/Los_Angeles")).toBe("2026-12-21");
    expect(weekOf(new Date("2026-12-28T18:00:00Z"), "America/Los_Angeles")).toBe("2026-12-28");
    expect(weekOf(new Date("2027-01-03T18:00:00Z"), "UTC")).toBe("2026-12-28");
  });

  it("passes products as data and asks for the promo only when there's an inbox", () => {
    const picks = pickProducts([product("a")], [], { ...opts, count: 1 });
    const withPromo = buildPlanPrompt({ store: "Examplebrand Studio: demo goods", picks, ideasPerProduct: 2, promo: true });
    expect(withPromo).toContain('"id":"a"');
    expect(withPromo).toContain("exactly 2 short-video post ideas");
    expect(withPromo).toContain('"promo":{"subject","body"}');
    expect(buildPlanPrompt({ picks, ideasPerProduct: 1, promo: false })).toContain("Leave out promo.");
  });

  it("tells the owner where the work went, in plain words", () => {
    const picks = pickProducts([product("a")], [], { ...opts, count: 1 });
    const text = composePlanReport(picks, { ideas: 2, contentIds: ["x", "y"], promo: "drafted", held: [] }, "owner@shop.example");
    expect(text).toContain("**Marketing this week:** Demo a.");
    expect(text).toContain("Added 2 post ideas to Scripts.");
    expect(text).toContain("Promo email saved in owner@shop.example's Drafts");
  });
});
