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
 * Auth, either:
 * - a Dev Dashboard app (stores since 2026): `SHOPIFY_CLIENT_ID` and `SHOPIFY_CLIENT_SECRET`, exchanged for a
 *   24-hour token with the client credentials grant (the app and store must be in the same organization), or
 * - an older admin-created custom app's `SHOPIFY_ADMIN_TOKEN`.
 * Read scopes only: `read_orders`, `read_products`, `read_inventory`. `SHOPIFY_STORE_DOMAIN` is the
 * `<name>.myshopify.com` address.
 */

export const SHOPIFY_API_VERSION = "2026-10";
export const SHOPIFY_SECRETS = { domain: "SHOPIFY_STORE_DOMAIN", token: "SHOPIFY_ADMIN_TOKEN", clientId: "SHOPIFY_CLIENT_ID", clientSecret: "SHOPIFY_CLIENT_SECRET" } as const;

export type ShopifyCreateOptions = {
  secret(name: string): string | undefined;
  config: AttentionOSConfig;
  log: Logger;
  /** Injectable for tests. */
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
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
        nodes: z.array(z.looseObject({
          quantity: z.number(),
          title: z.string().nullish(),
          product: z.looseObject({ id: z.string() }).nullish(),
          originalUnitPriceSet: money,
        })),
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
      handle: z.string().nullish(),
      onlineStoreUrl: z.string().nullish(),
      productType: z.string().nullish(),
      description: z.string().nullish(),
      compareAtPriceRange: z.looseObject({ minVariantCompareAtPrice: z.looseObject({ amount: z.string() }).nullish() }).nullish(),
      featuredMedia: z.looseObject({ preview: z.looseObject({ image: z.looseObject({ url: z.string() }).nullish() }).nullish() }).nullish(),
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
      lineItems(first: 50) { nodes { quantity title product { id } originalUnitPriceSet { shopMoney { amount currencyCode } } } }
    }
    pageInfo { hasNextPage endCursor }
  }
}`;
const PRODUCTS_QUERY = `query Products($first: Int!, $after: String, $query: String) {
  products(first: $first, after: $after, query: $query, sortKey: TITLE) {
    nodes {
      id title status tracksInventory totalInventory handle onlineStoreUrl productType description(truncateAt: 400)
      priceRangeV2 { minVariantPrice { amount } }
      compareAtPriceRange { minVariantCompareAtPrice { amount } }
      featuredMedia { preview { image { url } } }
    }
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
  const staticToken = opts.secret(SHOPIFY_SECRETS.token)?.trim();
  const clientId = opts.secret(SHOPIFY_SECRETS.clientId)?.trim();
  const clientSecret = opts.secret(SHOPIFY_SECRETS.clientSecret)?.trim();
  const useGrant = !staticToken && !!clientId && !!clientSecret;
  const now = opts.now ?? (() => Date.now());
  let granted: { token: string; until: number } | null = null;
  const describeError = (status: number) => ({
    message: status === 401 || status === 403
      ? "Shopify refused the store's credentials. Check the client ID and secret (or access token), and that the app is installed with read scopes."
      : `Shopify returned HTTP ${status}`,
  });
  const auth = new HttpClient({
    provider: PROVIDER,
    baseUrl: `https://${domain ?? "invalid.myshopify.com"}`,
    headers: () => ({}), log: opts.log, fetch: opts.fetch, sleep: opts.sleep, maxRetries: 2, describeError,
  });
  let token = staticToken ?? "";
  const http = new HttpClient({
    provider: PROVIDER,
    baseUrl: `https://${domain ?? "invalid.myshopify.com"}`,
    headers: () => ({ "x-shopify-access-token": token, "content-type": "application/json" }),
    log: opts.log,
    fetch: opts.fetch,
    sleep: opts.sleep,
    maxRetries: 4,
    minSpacingMs: 250,
    describeError,
  });

  function requireSetup(): void {
    if (!domain) throw new ProviderError(PROVIDER, "auth", `Set ${SHOPIFY_SECRETS.domain} to your <name>.myshopify.com address.`);
    if (!staticToken && !useGrant) throw new ProviderError(PROVIDER, "auth", `Set ${SHOPIFY_SECRETS.clientId} and ${SHOPIFY_SECRETS.clientSecret} from your Shopify Dev Dashboard app.`);
  }

  /** Dev Dashboard apps: a fresh 24-hour token from the client credentials grant, kept until an hour before it ends. */
  async function ensureToken(): Promise<void> {
    if (!useGrant) return;
    if (granted && granted.until > now()) {
      token = granted.token;
      return;
    }
    const body = new URLSearchParams({ grant_type: "client_credentials", client_id: clientId!, client_secret: clientSecret! }).toString();
    const raw = await auth.request("POST", "/admin/oauth/access_token", { rawBody: body, headers: { "content-type": "application/x-www-form-urlencoded" } });
    const parsed = z.looseObject({ access_token: z.string().min(1), expires_in: z.number().optional() }).safeParse(raw);
    if (!parsed.success) throw new ProviderError(PROVIDER, "auth", "Shopify didn't return a store token. Check the app is installed on this store.");
    granted = { token: parsed.data.access_token, until: now() + Math.max(60, (parsed.data.expires_in ?? 86_399) - 3600) * 1000 };
    token = granted.token;
  }

  /** Every call is a GraphQL query. Mutations are refused here, before anything leaves the machine. */
  async function query<S extends z.ZodType>(doc: string, variables: Record<string, unknown>, schema: S): Promise<z.output<S>> {
    requireSetup();
    if (/^\s*mutation\b/i.test(doc)) throw new ProviderError(PROVIDER, "invalid_request", "The Stores desk is read only.");
    await ensureToken();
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
      if (!staticToken && !useGrant) return { ok: false, detail: "No store credentials", fix: `Add ${SHOPIFY_SECRETS.clientId} and ${SHOPIFY_SECRETS.clientSecret} from your Shopify Dev Dashboard app (Settings in Studio → Connections)` };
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
            lines: lines.map((l) => ({ ...(l.product?.id ? { productId: l.product.id } : {}), title: l.title ?? "", quantity: l.quantity })),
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
          const price = Number(p.priceRangeV2.minVariantPrice.amount);
          const was = p.compareAtPriceRange?.minVariantCompareAtPrice ? Number(p.compareAtPriceRange.minVariantCompareAtPrice.amount) : undefined;
          out.push({
            id: p.id,
            title: p.title,
            status: s === "draft" || s === "archived" ? s : "active",
            price,
            inventory: p.tracksInventory ? (p.totalInventory ?? 0) : null,
            ...(p.handle ? { handle: p.handle } : {}),
            ...(p.onlineStoreUrl ? { url: p.onlineStoreUrl } : {}),
            ...(p.productType ? { productType: p.productType } : {}),
            ...(p.description ? { description: p.description } : {}),
            ...(p.featuredMedia?.preview?.image?.url ? { imageUrl: p.featuredMedia.preview.image.url } : {}),
            ...(was && was > price ? { compareAtPrice: was } : {}),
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
