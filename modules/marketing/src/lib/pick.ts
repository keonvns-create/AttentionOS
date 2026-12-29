import type { StoreOrder, StoreProduct } from "@attentionos/core";

/** A product chosen for this week, with the plain reasons it was chosen. Every number comes from the store. */
export type Pick = {
  id: string;
  title: string;
  url: string;
  price: number;
  compareAtPrice?: number;
  currency: string;
  imageUrl?: string;
  productType?: string;
  description?: string;
  sold: number;
  reasons: string[];
};

export type PickOptions = { count: number; restIds: ReadonlySet<string>; skipTitles: readonly string[]; week: string; currency: string; lookbackDays: number };

/** Why a product can't be marketed at all (no page to link to, free, sold out, not live). null when it can. */
export function cannotMarket(p: StoreProduct): string | null {
  if (p.status !== "active") return "not live";
  if (!p.url) return "not on the online store";
  if (!(p.price > 0)) return "priced at $0";
  if (p.inventory !== null && p.inventory <= 0) return "sold out";
  return null;
}

/** Units sold per product id over the orders given (cancelled orders left out). */
export function unitsSold(orders: readonly StoreOrder[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const o of orders) {
    if (o.cancelledAt) continue;
    for (const l of o.lines ?? []) if (l.productId) out.set(l.productId, (out.get(l.productId) ?? 0) + l.quantity);
  }
  return out;
}

/** Small stable number per product and week, so ties rotate week to week instead of always picking the same one. */
function spin(id: string, week: string): number {
  let h = 2166136261;
  for (const ch of `${week}:${id}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 2 ** 32;
}

const money = (n: number, currency: string) => (currency === "USD" ? `$${n.toFixed(2)}` : `${n.toFixed(2)} ${currency}`);

/**
 * Picks this week's products. Best sellers first, then products on sale, then the rest in a weekly rotation.
 * Products featured recently rest, unless there aren't enough others. Pure, so the choice is easy to test.
 */
export function pickProducts(products: readonly StoreProduct[], orders: readonly StoreOrder[], opts: PickOptions): Pick[] {
  const sold = unitsSold(orders);
  const skip = new Set(opts.skipTitles.map((t) => t.trim().toLowerCase()));
  const ranked = products
    .filter((p) => !cannotMarket(p) && !skip.has(p.title.trim().toLowerCase()))
    .map((p) => {
      const n = sold.get(p.id) ?? 0;
      const onSale = p.compareAtPrice !== undefined && p.compareAtPrice > p.price;
      const score = n * 10 + (onSale ? 4 : 0) + (p.imageUrl ? 1 : 0) + spin(p.id, opts.week) * 3;
      return { p, n, onSale, score, resting: opts.restIds.has(p.id) };
    })
    .sort((a, b) => Number(a.resting) - Number(b.resting) || b.score - a.score);

  return ranked.slice(0, opts.count).map(({ p, n, onSale, resting }) => {
    const reasons: string[] = [];
    if (n > 0) reasons.push(`${n} sold in the last ${opts.lookbackDays} days`);
    if (onSale) reasons.push(`on sale: ${money(p.price, opts.currency)}, was ${money(p.compareAtPrice!, opts.currency)}`);
    if (!n && !onSale) reasons.push(resting ? "featured recently, but nothing else is ready" : "its turn in the rotation");
    return {
      id: p.id, title: p.title, url: p.url!, price: p.price, currency: opts.currency, sold: n, reasons,
      ...(onSale ? { compareAtPrice: p.compareAtPrice! } : {}),
      ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}),
      ...(p.productType ? { productType: p.productType } : {}),
      ...(p.description ? { description: p.description.slice(0, 400) } : {}),
    };
  });
}
