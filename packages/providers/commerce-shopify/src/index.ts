import { z } from "zod";
import {
  ProviderError,
  type AttentionOSConfig,
  type Commerce,
  type Logger,
  type ProviderHealth,
  type StoreOrder,
  type StoreProduct,
} from "@attentionos/core";
import { HttpClient, type FetchLike } from "@attentionos/provider-shared";

/**
 * Shopify, read only. The Stores desk looks at the store; it never changes it.
 *
 * Auth: a custom app's Admin API access token (Shopify admin → Settings → Apps and sales channels → Develop apps),
 * with the read scopes `read_orders`, `read_products` and `read_inventory`. Secrets live in the workspace `.env`:
 * `SHOPIFY_STORE_DOMAIN` (the `<name>.myshopify.com` address) and `SHOPIFY_ADMIN_TOKEN`.
 */

export const SHOPIFY_API_VERSION = "2026-10";
export const SHOPIFY_SECRETS = { domain: "SHOPIFY_STORE_DOMAIN", token: "SHOPIFY_ADMIN_TOKEN" } as const;

export type ShopifyCreateOptions = {
  secret(name: string): string | undefined;
  config: AttentionOSConfig;
  log: Logger;
  /** Injectable for tests. */
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
};

const PROVIDER = "commerce-shopify";
const PAGE = 100;

const money = z.looseObject({ shopMoney: z.looseObject({ amount: z.string(), currencyCode: z.string() }) });
const pageInfo = z.looseObject({ hasNextPage: z.boolean(), endCursor: z.string().nullable() });
const gqlError = z.looseObject({ message: z.string() });

const shopData = z.looseObject({
  shop: z.looseObject({ name: z.string(), myshopifyDomain: z.string(), currencyCode: z.string(), ianaTimezone: z.string().nullish() }),
});
const ordersData = z.looseObject({
  orders: z.looseObject({
    nodes: z.array(z.looseObject({
      id: z.string(),
      name: z.string(),
      createdAt: z.string(),
      cancelledAt: z.string().nullish(),
      displayFinancialStatus: z.string().nullish(),
      displayFulfillmentStatus: z.string().nullish(),
      totalPriceSet: money,
      lineItems: z.looseObject({
        nodes: z.array(z.looseObject({ quantity: z.number(), originalUnitPriceSet: money })),
      }),
    })),
    pageInfo,
  }),
});
const productsData = z.looseObject({
  products: z.looseObject({
    nodes: z.array(z.looseObject({
      id: z.string(),
      title: z.string(),
      status: z.string(),
      tracksInventory: z.boolean().nullish(),
      totalInventory: z.number().nullish(),
      priceRangeV2: z.looseObject({ minVariantPrice: z.looseObject({ amount: z.string() }) }),
    })),
    pageInfo,
  }),
});

const SHOP_QUERY = `query { shop { name myshopifyDomain currencyCode ianaTimezone } }`;
const ORDERS_QUERY = `query Orders($first: Int!, $after: String, $query: String) {
  orders(first: $first, after: $after, query: $query, sortKey: CREATED_AT, reverse: true) {
    nodes {
      id name createdAt cancelledAt displayFinancialStatus displayFulfillmentStatus
      totalPriceSet { shopMoney { amount currencyCode } }
      lineItems(first: 50) { nodes { quantity originalUnitPriceSet { shopMoney { amount currencyCode } } } }
    }
    pageInfo { hasNextPage endCursor }
  }
}`;
const PRODUCTS_QUERY = `query Products($first: Int!, $after: String, $query: String) {
  products(first: $first, after: $after, query: $query, sortKey: TITLE) {
    nodes { id title status tracksInventory totalInventory priceRangeV2 { minVariantPrice { amount } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

/** Only `.myshopify.com` addresses are accepted, so the token is never sent anywhere else. */
export function normalizeDomain(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const host = raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  return /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(host) ? host : undefined;
}

export function createShopifyCommerce(opts: ShopifyCreateOptions): Commerce {
  const domain = normalizeDomain(opts.secret(SHOPIFY_SECRETS.domain));
  const token = opts.secret(SHOPIFY_SECRETS.token);
  const http = new HttpClient({
    provider: PROVIDER,
    baseUrl: `https://${domain ?? "invalid.myshopify.com"}`,
    headers: () => ({ "x-shopify-access-token": token ?? "", "content-type": "application/json" }),
    log: opts.log,
    fetch: opts.fetch,
    sleep: opts.sleep,
    maxRetries: 4,
    minSpacingMs: 250,
    describeError: (status) => ({
      message: status === 401 || status === 403
        ? "Shopify refused the access token. Check SHOPIFY_ADMIN_TOKEN and the app's read scopes."
        : `Shopify returned HTTP ${status}`,
    }),
  });

  function requireSetup(): void {
    if (!domain) throw new ProviderError(PROVIDER, "auth", `Set ${SHOPIFY_SECRETS.domain} to your <name>.myshopify.com address.`);
    if (!token) throw new ProviderError(PROVIDER, "auth", `Set ${SHOPIFY_SECRETS.token} to your Shopify app's Admin API access token.`);
  }

  /** Every call is a GraphQL query. Mutations are refused here, before anything leaves the machine. */
  async function query<S extends z.ZodType>(doc: string, variables: Record<string, unknown>, schema: S): Promise<z.output<S>> {
    requireSetup();
    if (/^\s*mutation\b/i.test(doc)) throw new ProviderError(PROVIDER, "invalid_request", "The Stores desk is read only.");
    const body = await http.request("POST", `/admin/api/${SHOPIFY_API_VERSION}/graphql.json`, { body: { query: doc, variables } });
    const parsed = z.looseObject({ data: z.unknown().optional(), errors: z.array(gqlError).optional() }).parse(body);
    if (parsed.errors?.length) {
      const msg = parsed.errors.map((e) => e.message).join("; ");
      const code = /throttled/i.test(msg) ? "rate_limited" : /access denied|scope/i.test(msg) ? "auth" : "invalid_request";
      throw new ProviderError(PROVIDER, code, `Shopify: ${msg}`);
    }
    const data = schema.safeParse(parsed.data);
    if (!data.success) throw new ProviderError(PROVIDER, "upstream", "Shopify sent an answer in an unexpected shape.");
    return data.data;
  }

  return {
    id: PROVIDER,

    async health(): Promise<ProviderHealth> {
      if (!domain) return { ok: false, detail: "No store address", fix: `Add ${SHOPIFY_SECRETS.domain}=<name>.myshopify.com to .env` };
      if (!token) return { ok: false, detail: "No access token", fix: `Add ${SHOPIFY_SECRETS.token} to .env (Shopify admin → Develop apps → your app → API credentials)` };
      try {
        const { shop } = await query(SHOP_QUERY, {}, shopData);
        return { ok: true, detail: `Connected to ${shop.name}` };
      } catch (err) {
        return { ok: false, detail: (err as Error).message, fix: "Check the store address and the token's read scopes" };
      }
    },

    async storeInfo() {
      const { shop } = await query(SHOP_QUERY, {}, shopData);
      return { name: shop.name, domain: shop.myshopifyDomain, currency: shop.currencyCode, ...(shop.ianaTimezone ? { timezone: shop.ianaTimezone } : {}) };
    },

    async listOrders({ since, limit = 250 }) {
      const out: StoreOrder[] = [];
      let after: string | null = null;
      const filter = `created_at:>='${new Date(since).toISOString()}'`;
      do {
        const first = Math.min(PAGE, limit - out.length);
        const { orders }: z.output<typeof ordersData> = await query(ORDERS_QUERY, { first, after, query: filter }, ordersData);
        for (const o of orders.nodes) {
          const lines = o.lineItems.nodes;
          out.push({
            id: o.id,
            name: o.name,
            createdAt: o.createdAt,
            ...(o.cancelledAt ? { cancelledAt: o.cancelledAt } : {}),
            total: Number(o.totalPriceSet.shopMoney.amount),
            currency: o.totalPriceSet.shopMoney.currencyCode,
            financialStatus: o.displayFinancialStatus ?? "UNKNOWN",
            fulfillmentStatus: o.displayFulfillmentStatus ?? "UNKNOWN",
            itemCount: lines.reduce((n, l) => n + l.quantity, 0),
            freeItemCount: lines.filter((l) => Number(l.originalUnitPriceSet.shopMoney.amount) === 0).reduce((n, l) => n + l.quantity, 0),
          });
        }
        after = orders.pageInfo.hasNextPage ? orders.pageInfo.endCursor : null;
      } while (after && out.length < limit);
      return out;
    },

    async listProducts({ status = "active", limit = 250 } = {}) {
      const out: StoreProduct[] = [];
      let after: string | null = null;
      do {
        const first = Math.min(PAGE, limit - out.length);
        const { products }: z.output<typeof productsData> = await query(PRODUCTS_QUERY, { first, after, query: `status:${status}` }, productsData);
        for (const p of products.nodes) {
          const s = p.status.toLowerCase();
          out.push({
            id: p.id,
            title: p.title,
            status: s === "draft" || s === "archived" ? s : "active",
            price: Number(p.priceRangeV2.minVariantPrice.amount),
            inventory: p.tracksInventory ? (p.totalInventory ?? 0) : null,
          });
        }
        after = products.pageInfo.hasNextPage ? products.pageInfo.endCursor : null;
      } while (after && out.length < limit);
      return out;
    },
  };
}

/** Picks the adapter from `config.providers.commerce`; `none` means no store is connected. */
export function create(opts: ShopifyCreateOptions): Commerce | undefined {
  return opts.config.providers.commerce === "shopify" ? createShopifyCommerce(opts) : undefined;
}
export const createCommerce = create;
