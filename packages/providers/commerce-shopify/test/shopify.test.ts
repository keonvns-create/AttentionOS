import { describe, expect, it } from "vitest";
import { ProviderError, parseConfig, silentLogger } from "@attentionos/core";
import { create, normalizeDomain, SHOPIFY_API_VERSION } from "../src/index.ts";
import { fakeFetch, noSleep, type Route } from "./fake-fetch.ts";

const GQL = `/admin/api/${SHOPIFY_API_VERSION}/graphql.json`;
const secrets = { SHOPIFY_STORE_DOMAIN: "https://examplebrand-demo.myshopify.com/admin", SHOPIFY_ADMIN_TOKEN: "shpat_test" };

function setup(routes: Route[], s: Record<string, string> = secrets, commerce: "shopify" | "none" = "shopify") {
  const ff = fakeFetch(routes);
  const provider = create({
    secret: (n) => s[n],
    config: parseConfig({ providers: { commerce } }),
    log: silentLogger,
    fetch: ff.fetch,
    sleep: noSleep().sleep,
  });
  return { provider, calls: ff.calls };
}

const m = (amount: string) => ({ shopMoney: { amount, currencyCode: "USD" } });
const order = (n: number, total: string, lines: [number, string][], extra: Record<string, unknown> = {}) => ({
  id: `gid://shopify/Order/${n}`, name: `#${1000 + n}`, createdAt: "2026-10-12T10:00:00Z", cancelledAt: null,
  displayFinancialStatus: "PAID", displayFulfillmentStatus: "UNFULFILLED", totalPriceSet: m(total),
  lineItems: { nodes: lines.map(([quantity, price]) => ({ quantity, originalUnitPriceSet: m(price) })) }, ...extra,
});

describe("shopify commerce", () => {
  it("is off unless config picks shopify", () => {
    expect(setup([], secrets, "none").provider).toBeUndefined();
    expect(setup([]).provider?.id).toBe("commerce-shopify");
  });

  it("only accepts myshopify.com addresses", () => {
    expect(normalizeDomain("https://Demo-Store.myshopify.com/admin")).toBe("demo-store.myshopify.com");
    expect(normalizeDomain("examplebrand.example")).toBeUndefined();
    expect(normalizeDomain(undefined)).toBeUndefined();
  });

  it("reports missing setup in health without calling Shopify", async () => {
    const { provider, calls } = setup([], {});
    const h = await provider!.health();
    expect(h.ok).toBe(false);
    expect(h.fix).toContain("SHOPIFY_STORE_DOMAIN");
    expect(calls).toHaveLength(0);
  });

  it("reads store info with the token header", async () => {
    const { provider, calls } = setup([{ method: "POST", match: GQL, respond: { body: { data: { shop: { name: "Examplebrand Studio", myshopifyDomain: "examplebrand-demo.myshopify.com", currencyCode: "USD", ianaTimezone: "America/Los_Angeles" } } } } }]);
    const info = await provider!.storeInfo();
    expect(info).toEqual({ name: "Examplebrand Studio", domain: "examplebrand-demo.myshopify.com", currency: "USD", timezone: "America/Los_Angeles" });
    expect(calls[0]!.url).toContain("https://examplebrand-demo.myshopify.com");
    expect(calls[0]!.headers["x-shopify-access-token"]).toBe("shpat_test");
  });

  it("pages through orders and counts free items", async () => {
    const pages = [
      { data: { orders: { nodes: [order(2, "40.11", [[1, "40.11"]]), order(1, "0.00", [[2, "0.00"]])], pageInfo: { hasNextPage: true, endCursor: "c1" } } } },
      { data: { orders: { nodes: [order(0, "25.99", [[1, "25.99"]], { cancelledAt: "2026-10-12T11:00:00Z" })], pageInfo: { hasNextPage: false, endCursor: null } } } },
    ];
    const { provider, calls } = setup([{ method: "POST", match: GQL, respond: pages.map((body) => ({ body })) }]);
    const orders = await provider!.listOrders({ since: "2026-10-01T00:00:00Z" });
    expect(orders.map((o) => o.name)).toEqual(["#1002", "#1001", "#1000"]);
    expect(orders[1]).toMatchObject({ total: 0, freeItemCount: 2, itemCount: 2 });
    expect(orders[2]!.cancelledAt).toBe("2026-10-12T11:00:00Z");
    expect((calls[1]!.body as { variables: { after: string } }).variables.after).toBe("c1");
    expect((calls[0]!.body as { variables: { query: string } }).variables.query).toBe("created_at:>='2026-10-01T00:00:00.000Z'");
  });

  it("marks untracked stock as null", async () => {
    const body = { data: { products: { nodes: [
      { id: "p1", title: "Demo Mug", status: "ACTIVE", tracksInventory: true, totalInventory: 3, priceRangeV2: { minVariantPrice: { amount: "12.50" } } },
      { id: "p2", title: "Demo Print", status: "ACTIVE", tracksInventory: false, totalInventory: 0, priceRangeV2: { minVariantPrice: { amount: "0.0" } } },
    ], pageInfo: { hasNextPage: false, endCursor: null } } } };
    const { provider } = setup([{ method: "POST", match: GQL, respond: { body } }]);
    const products = await provider!.listProducts();
    expect(products).toEqual([
      { id: "p1", title: "Demo Mug", status: "active", price: 12.5, inventory: 3 },
      { id: "p2", title: "Demo Print", status: "active", price: 0, inventory: null },
    ]);
  });

  it("reads product pages, photos and sale prices, and what each order bought", async () => {
    const products = { data: { products: { nodes: [{
      id: "p3", title: "Demo Lamp", status: "ACTIVE", tracksInventory: false, totalInventory: 0, priceRangeV2: { minVariantPrice: { amount: "20.00" } },
      handle: "demo-lamp", onlineStoreUrl: "https://shop.example/products/demo-lamp", productType: "Lighting", description: "A warm lamp.",
      compareAtPriceRange: { minVariantCompareAtPrice: { amount: "30.00" } }, featuredMedia: { preview: { image: { url: "https://cdn.example/lamp.webp" } } },
    }], pageInfo: { hasNextPage: false, endCursor: null } } } };
    const orders = { data: { orders: { nodes: [order(3, "20.00", [], {
      lineItems: { nodes: [{ quantity: 2, title: "Demo Lamp", product: { id: "p3" }, originalUnitPriceSet: m("10.00") }, { quantity: 1, title: "Gone", product: null, originalUnitPriceSet: m("5.00") }] },
    })], pageInfo: { hasNextPage: false, endCursor: null } } } };
    const { provider } = setup([{ method: "POST", match: GQL, respond: [{ body: products }, { body: orders }] }]);
    expect(await provider!.listProducts()).toEqual([{
      id: "p3", title: "Demo Lamp", status: "active", price: 20, inventory: null, handle: "demo-lamp", url: "https://shop.example/products/demo-lamp",
      productType: "Lighting", description: "A warm lamp.", imageUrl: "https://cdn.example/lamp.webp", compareAtPrice: 30,
    }]);
    const [o] = await provider!.listOrders({ since: "2026-10-01T00:00:00Z" });
    expect(o!.lines).toEqual([{ productId: "p3", title: "Demo Lamp", quantity: 2 }, { title: "Gone", quantity: 1 }]);
  });

  it("turns GraphQL errors into provider errors", async () => {
    const { provider } = setup([{ method: "POST", match: GQL, respond: { body: { errors: [{ message: "Access denied for orders field." }] } } }]);
    await expect(provider!.listOrders({ since: "2026-10-01T00:00:00Z" })).rejects.toMatchObject({ code: "auth" });
  });

  it("maps a 401 to an auth error", async () => {
    const { provider } = setup([{ method: "POST", match: GQL, respond: { status: 401, body: { errors: "Invalid API key" } } }]);
    await expect(provider!.storeInfo()).rejects.toBeInstanceOf(ProviderError);
    await expect(provider!.storeInfo()).rejects.toMatchObject({ code: "auth" });
  });
});

describe("shopify dev dashboard app", () => {
  const grantSecrets = { SHOPIFY_STORE_DOMAIN: "examplebrand-demo.myshopify.com", SHOPIFY_CLIENT_ID: "client-demo", SHOPIFY_CLIENT_SECRET: "secret-demo" };
  const shopBody = { body: { data: { shop: { name: "Examplebrand Studio", myshopifyDomain: "examplebrand-demo.myshopify.com", currencyCode: "USD" } } } };

  it("gets a token with the client credentials grant and reuses it", async () => {
    let t = 1_000_000;
    const ff = fakeFetch([
      { method: "POST", match: "/admin/oauth/access_token", respond: { body: { access_token: "tok_1", scope: "read_orders", expires_in: 86399 } } },
      { method: "POST", match: GQL, respond: shopBody },
    ]);
    const provider = create({ secret: (n) => (grantSecrets as Record<string, string>)[n], config: parseConfig({ providers: { commerce: "shopify" } }), log: silentLogger, fetch: ff.fetch, sleep: noSleep().sleep, now: () => t });
    await provider!.storeInfo();
    await provider!.storeInfo();
    const grants = ff.calls.filter((c) => c.url.includes("/admin/oauth/access_token"));
    expect(grants).toHaveLength(1);
    expect(String(grants[0]!.body)).toContain("grant_type=client_credentials");
    expect(ff.calls.filter((c) => c.url.includes("graphql.json")).every((c) => c.headers["x-shopify-access-token"] === "tok_1")).toBe(true);
    t += 86_400_000;
    await provider!.storeInfo();
    expect(ff.calls.filter((c) => c.url.includes("/admin/oauth/access_token"))).toHaveLength(2);
  });

  it("says what's missing without the client secret", async () => {
    const provider = create({ secret: (n) => ({ SHOPIFY_STORE_DOMAIN: "examplebrand-demo.myshopify.com", SHOPIFY_CLIENT_ID: "client-demo" } as Record<string, string>)[n], config: parseConfig({ providers: { commerce: "shopify" } }), log: silentLogger });
    const h = await provider!.health();
    expect(h.ok).toBe(false);
    expect(h.fix).toContain("SHOPIFY_CLIENT_SECRET");
  });
});
