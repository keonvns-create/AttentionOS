import { describe, expect, it } from "vitest";
import { ProviderError, parseConfig, silentLogger } from "@attentionos/core";
import { create } from "../src/index.ts";
import { fakeFetch, noSleep, type Route } from "./fake-fetch.ts";

function setup(routes: Route[], keys = true) {
  const ff = fakeFetch(routes);
  const secrets: Record<string, string> = keys ? { ALPACA_KEY_ID: "demo-key", ALPACA_SECRET_KEY: "demo-secret" } : {};
  const broker = create({ secret: (n) => secrets[n], config: parseConfig({ providers: { broker: "alpaca" } }), log: silentLogger, fetch: ff.fetch, sleep: noSleep().sleep });
  return { broker: broker!, calls: ff.calls };
}

describe("Alpaca paper trading", () => {
  it("is off unless chosen", () => {
    expect(create({ secret: () => undefined, config: parseConfig({}), log: silentLogger })).toBeUndefined();
  });

  it("reads the account from the paper address with the keys", async () => {
    const { broker, calls } = setup([{ method: "GET", match: "/v2/account", respond: { body: { equity: "100250.5", last_equity: "100000", cash: "50000", buying_power: "200000", status: "ACTIVE", daytrade_count: 1 } } }]);
    expect(await broker.account()).toEqual({ equity: 100250.5, lastEquity: 100000, cash: 50000, buyingPower: 200000, paper: true, status: "ACTIVE", dayTrades: 1 });
    expect(calls[0]!.url).toMatch(/^https:\/\/paper-api\.alpaca\.markets\/v2\/account/);
    expect(calls[0]!.headers["apca-api-key-id"]).toBe("demo-key");
  });

  it("reads positions and daily bars", async () => {
    const { broker, calls } = setup([
      { method: "GET", match: "/v2/positions", respond: { body: [{ symbol: "DEMO", qty: "10", avg_entry_price: "20", current_price: "21", market_value: "210", unrealized_pl: "10" }] } },
      { method: "GET", match: "/v2/stocks/DEMO/bars", respond: { body: { bars: [1, 2, 3].map((i) => ({ t: `2026-12-2${i}T05:00:00Z`, o: i, h: i + 1, l: i - 0.5, c: i + 0.5, v: 1000 })) } } },
    ]);
    expect(await broker.positions()).toEqual([{ symbol: "DEMO", qty: 10, avgPrice: 20, price: 21, value: 210, unrealized: 10 }]);
    expect((await broker.dailyBars("demo", 2)).map((b) => b.c)).toEqual([2.5, 3.5]);
    expect(new URL(calls[1]!.url).searchParams.get("feed")).toBe("iex");
  });

  it("sends a bracket order with cents and refuses a bad one", async () => {
    const { broker, calls } = setup([{ method: "POST", match: "/v2/orders", respond: { body: { id: "o1", status: "accepted", client_order_id: "aos-1" } } }]);
    expect(await broker.placeBracket({ symbol: "demo", qty: 5, limit: 20.004, stop: 19.1, target: 21.9, clientId: "aos-1" })).toEqual({ id: "o1", status: "accepted", clientId: "aos-1" });
    expect(calls[0]!.url).toMatch(/^https:\/\/paper-api\.alpaca\.markets/);
    expect(calls[0]!.body).toMatchObject({ symbol: "DEMO", qty: "5", side: "buy", type: "limit", limit_price: "20.00", order_class: "bracket", take_profit: { limit_price: "21.90" }, stop_loss: { stop_price: "19.10" } });
    await expect(broker.placeBracket({ symbol: "DEMO", qty: 5, limit: 20, stop: 21, target: 22, clientId: "x" })).rejects.toBeInstanceOf(ProviderError);
    await expect(broker.placeBracket({ symbol: "DEMO", qty: 0.5, limit: 20, stop: 19, target: 22, clientId: "x" })).rejects.toBeInstanceOf(ProviderError);
  });

  it("reads a real account but never places on it", async () => {
    const ff = fakeFetch([{ method: "GET", match: "/v2/account", respond: { body: { equity: "500", last_equity: "500", cash: "500", buying_power: "500", status: "ACTIVE" } } }]);
    const secrets: Record<string, string> = { ALPACA_KEY_ID: "k", ALPACA_SECRET_KEY: "s", ALPACA_ACCOUNT: "live" };
    const broker = create({ secret: (n) => secrets[n], config: parseConfig({ providers: { broker: "alpaca" } }), log: silentLogger, fetch: ff.fetch, sleep: noSleep().sleep })!;
    expect((await broker.account()).paper).toBe(false);
    expect(ff.calls[0]!.url).toMatch(/^https:\/\/api\.alpaca\.markets/);
    await expect(broker.placeBracket({ symbol: "DEMO", qty: 1, limit: 20, stop: 19, target: 22, clientId: "x" })).rejects.toThrow(/yourself/);
    expect(ff.calls).toHaveLength(1);
  });

  it("reads crypto prices from the crypto feed and never places a crypto order", async () => {
    const { broker, calls } = setup([{ method: "GET", match: "/v1beta3/crypto/us/bars", respond: { body: { bars: { "DEMO/USD": [{ t: "2026-12-29T00:00:00Z", o: 1, h: 2, l: 0.5, c: 1.5, v: 10 }] } } } }]);
    expect((await broker.dailyBars("demo/usd", 5)).map((b) => b.c)).toEqual([1.5]);
    expect(new URL(calls[0]!.url).searchParams.get("symbols")).toBe("DEMO/USD");
    await expect(broker.placeBracket({ symbol: "DEMO/USD", qty: 1, limit: 2, stop: 1, target: 3, clientId: "x" })).rejects.toThrow(/yourself/);
  });

  it("explains missing keys", async () => {
    const { broker } = setup([], false);
    await expect(broker.account()).rejects.toThrow(/ALPACA_KEY_ID/);
    expect((await broker.health()).ok).toBe(false);
  });
});
