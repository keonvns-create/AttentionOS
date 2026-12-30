import { z } from "zod";
import {
  ProviderError,
  type AttentionOSConfig,
  type Broker,
  type BrokerPosition,
  type Logger,
  type PriceBar,
  type ProviderHealth,
} from "@attentionos/core";
import { HttpClient, type FetchLike } from "@attentionos/provider-shared";

/**
 * Alpaca (alpaca.markets) for the trading desk: account, positions, market clock, daily prices and bracket orders.
 * Paper (practice money) by default, where the desk places an order only after the owner's yes on it. With
 * `ALPACA_ACCOUNT=live` it reads the owner's real account, and `placeBracket` refuses: real-money trades are placed
 * by the owner himself in Alpaca, from the ticket the desk writes.
 *
 * Secrets: `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY`, optional `ALPACA_ACCOUNT` ("live" to read the real account).
 */

export const ALPACA_SECRETS = { keyId: "ALPACA_KEY_ID", secret: "ALPACA_SECRET_KEY", account: "ALPACA_ACCOUNT" } as const;
const PROVIDER = "broker-alpaca";
const PAPER = "https://paper-api.alpaca.markets";
const LIVE = "https://api.alpaca.markets";
const DATA = "https://data.alpaca.markets";

export type BrokerCreateOptions = {
  secret(name: string): string | undefined;
  config: AttentionOSConfig;
  log: Logger;
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
};

const num = z.union([z.number(), z.string()]).transform((v) => Number(v));
const accountSchema = z.looseObject({ equity: num, last_equity: num, cash: num, buying_power: num, status: z.string(), daytrade_count: num.nullish() });
const positionSchema = z.looseObject({ symbol: z.string(), qty: num, avg_entry_price: num, current_price: num.nullish(), market_value: num.nullish(), unrealized_pl: num.nullish() });
const clockSchema = z.looseObject({ is_open: z.boolean(), next_open: z.string(), next_close: z.string() });
const barsSchema = z.looseObject({ bars: z.array(z.looseObject({ t: z.string(), o: z.number(), h: z.number(), l: z.number(), c: z.number(), v: z.number() })).nullish() });
const cryptoBarsSchema = z.looseObject({ bars: z.record(z.string(), z.array(z.looseObject({ t: z.string(), o: z.number(), h: z.number(), l: z.number(), c: z.number(), v: z.number() }))).nullish() });
const orderSchema = z.looseObject({ id: z.string(), status: z.string(), client_order_id: z.string() });

const cents = (n: number) => Math.round(n * 100) / 100;

export function createAlpaca(opts: BrokerCreateOptions): Broker {
  const keyId = opts.secret(ALPACA_SECRETS.keyId)?.trim();
  const secret = opts.secret(ALPACA_SECRETS.secret)?.trim();
  const live = opts.secret(ALPACA_SECRETS.account)?.trim().toLowerCase() === "live";
  const common = {
    provider: PROVIDER, log: opts.log, fetch: opts.fetch, sleep: opts.sleep, maxRetries: 2, minSpacingMs: 150,
    headers: () => ({ "APCA-API-KEY-ID": keyId ?? "", "APCA-API-SECRET-KEY": secret ?? "", "content-type": "application/json" }),
    describeError: (status: number, body: unknown) => {
      const msg = body && typeof body === "object" && "message" in body ? String((body as { message: unknown }).message) : undefined;
      if (status === 401 || status === 403) return { code: "auth" as const, message: "Alpaca refused the keys. Check ALPACA_KEY_ID and ALPACA_SECRET_KEY (paper keys for paper trading)." };
      return msg ? { message: msg } : {};
    },
  };
  const trade = new HttpClient({ ...common, baseUrl: live ? LIVE : PAPER });
  const data = new HttpClient({ ...common, baseUrl: DATA });
  const need = () => {
    if (!keyId || !secret) throw new ProviderError(PROVIDER, "auth", `No Alpaca keys. Add ${ALPACA_SECRETS.keyId} and ${ALPACA_SECRETS.secret} in Studio → Settings → Connections.`);
  };

  return {
    id: "alpaca",

    async account() {
      need();
      const a = await trade.request("GET", "/v2/account", { schema: accountSchema });
      return { equity: a.equity, lastEquity: a.last_equity, cash: a.cash, buyingPower: a.buying_power, paper: !live, status: a.status, dayTrades: a.daytrade_count ?? 0 };
    },

    async positions() {
      need();
      const rows = await trade.request("GET", "/v2/positions", { schema: z.array(positionSchema) });
      return rows.map((p): BrokerPosition => ({
        symbol: p.symbol, qty: p.qty, avgPrice: p.avg_entry_price, price: p.current_price ?? p.avg_entry_price,
        value: p.market_value ?? p.qty * (p.current_price ?? p.avg_entry_price), unrealized: p.unrealized_pl ?? 0,
      }));
    },

    async clock() {
      need();
      const c = await trade.request("GET", "/v2/clock", { schema: clockSchema });
      return { isOpen: c.is_open, nextOpen: c.next_open, nextClose: c.next_close };
    },

    async dailyBars(symbol, limit) {
      need();
      const n = Math.min(200, Math.max(1, Math.round(limit)));
      const start = new Date(Date.now() - Math.ceil(n * 1.6 + 10) * 86_400_000).toISOString().slice(0, 10);
      if (symbol.includes("/")) {
        // Crypto (BTC/USD) trades every day; its prices come from Alpaca's crypto feed.
        const pair = symbol.toUpperCase();
        const c = await data.request("GET", "/v1beta3/crypto/us/bars", { query: { symbols: pair, timeframe: "1Day", start, limit: 1000 }, schema: cryptoBarsSchema });
        return ((c.bars?.[pair] ?? []) as PriceBar[]).slice(-n);
      }
      const r = await data.request("GET", `/v2/stocks/${encodeURIComponent(symbol.toUpperCase())}/bars`, {
        query: { timeframe: "1Day", start, limit: 1000, adjustment: "split", feed: "iex" }, schema: barsSchema,
      });
      return ((r.bars ?? []) as PriceBar[]).slice(-n);
    },

    async placeBracket(o) {
      need();
      if (live) throw new ProviderError(PROVIDER, "invalid_request", "Real-money trades aren't placed from here: place it yourself in Alpaca from the ticket.");
      if (o.symbol.includes("/")) throw new ProviderError(PROVIDER, "invalid_request", "Crypto orders aren't placed from here: place it yourself.");
      if (!(o.qty >= 1) || !Number.isInteger(o.qty)) throw new ProviderError(PROVIDER, "invalid_request", "An order needs a whole number of shares.");
      if (!(o.stop < o.limit && o.limit < o.target)) throw new ProviderError(PROVIDER, "invalid_request", "The stop must be below the buy price and the target above it.");
      const r = await trade.request("POST", "/v2/orders", {
        body: {
          symbol: o.symbol.toUpperCase(), qty: String(o.qty), side: "buy", type: "limit", time_in_force: "day", limit_price: cents(o.limit).toFixed(2),
          order_class: "bracket", take_profit: { limit_price: cents(o.target).toFixed(2) }, stop_loss: { stop_price: cents(o.stop).toFixed(2) },
          client_order_id: o.clientId,
        },
        schema: orderSchema,
        retry: "rate_limited",
      });
      return { id: r.id, status: r.status, clientId: r.client_order_id };
    },

    async health(): Promise<ProviderHealth> {
      if (!keyId || !secret) return { ok: false, detail: "No Alpaca keys", fix: `Add ${ALPACA_SECRETS.keyId} and ${ALPACA_SECRETS.secret} from alpaca.markets (Paper Trading → API Keys)` };
      try {
        const a = await this.account();
        return { ok: true, detail: a.paper ? "Practice account connected" : "Real account connected (read only: you place trades yourself)" };
      } catch (err) {
        return { ok: false, detail: (err as Error).message, fix: "Make new paper keys at alpaca.markets" };
      }
    },
  };
}

/** Picks the adapter from `config.providers.broker`. */
export function create(opts: BrokerCreateOptions): Broker | undefined {
  return opts.config.providers.broker === "alpaca" ? createAlpaca(opts) : undefined;
}
export const createBroker = create;
