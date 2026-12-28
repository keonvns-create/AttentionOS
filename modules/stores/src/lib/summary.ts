import type { StoreInfo, StoreOrder, StoreProduct } from "@attentionos/core";

/** What one evening check found. Deterministic: same orders, products and clock give the same summary. */
export type StoreSummary = {
  store: string;
  currency: string;
  checkedAt: string;
  today: { orders: number; sales: number };
  week: { orders: number; sales: number };
  /** Orders older than `lateAfterDays` that are not fulfilled (cancelled ones left out). */
  late: { name: string; days: number }[];
  /** Orders with a free item: usually a product priced at zero by mistake. */
  freeItemOrders: string[];
  /** Products for sale at a price of zero. */
  zeroPriceProducts: string[];
  /** Tracked products at or below the low-stock line; 0 means sold out. */
  lowStock: { title: string; left: number }[];
  activeProducts: number;
};

const DAY = 86_400_000;
const round2 = (n: number) => Math.round(n * 100) / 100;

export function summarize(
  info: StoreInfo,
  orders: StoreOrder[],
  products: StoreProduct[],
  now: Date,
  opts: { lateAfterDays: number; lowStockAt: number },
): StoreSummary {
  const live = orders.filter((o) => !o.cancelledAt);
  const age = (o: StoreOrder) => (now.getTime() - Date.parse(o.createdAt)) / DAY;
  const within = (days: number) => live.filter((o) => age(o) <= days);
  const sum = (os: StoreOrder[]) => round2(os.reduce((s, o) => s + o.total, 0));
  const shipped = (o: StoreOrder) => /^(FULFILLED|RESTOCKED)$/i.test(o.fulfillmentStatus);
  return {
    store: info.name,
    currency: info.currency,
    checkedAt: now.toISOString(),
    today: { orders: within(1).length, sales: sum(within(1)) },
    week: { orders: within(7).length, sales: sum(within(7)) },
    late: live
      .filter((o) => age(o) > opts.lateAfterDays && !shipped(o))
      .map((o) => ({ name: o.name, days: Math.floor(age(o)) }))
      .sort((a, b) => b.days - a.days),
    freeItemOrders: within(7).filter((o) => o.freeItemCount > 0).map((o) => o.name),
    zeroPriceProducts: products.filter((p) => p.status === "active" && p.price === 0).map((p) => p.title),
    lowStock: products
      .filter((p) => p.status === "active" && p.inventory !== null && p.inventory <= opts.lowStockAt)
      .map((p) => ({ title: p.title, left: Math.max(0, p.inventory ?? 0) }))
      .sort((a, b) => a.left - b.left),
    activeProducts: products.filter((p) => p.status === "active").length,
  };
}

const money = (n: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(n);

const list = (items: string[], max = 5) => items.length <= max ? items.join(", ") : `${items.slice(0, max).join(", ")} and ${items.length - max} more`;

/** The evening report as the owner reads it in chat: plain words, exact numbers, one next step. */
export function composeReport(s: StoreSummary): string {
  const lines = [
    `**${s.store}: evening check**`,
    `Today: ${s.today.orders} ${s.today.orders === 1 ? "order" : "orders"}, ${money(s.today.sales, s.currency)}. This week: ${s.week.orders}, ${money(s.week.sales, s.currency)}.`,
  ];
  const heads: string[] = [];
  if (s.late.length) heads.push(`Not shipped after ${s.late[s.late.length - 1]!.days}+ days: ${list(s.late.map((o) => `${o.name} (${o.days}d)`))}.`);
  if (s.freeItemOrders.length) heads.push(`Orders with a free item: ${list(s.freeItemOrders)}. Check they weren't priced at $0 by mistake.`);
  if (s.zeroPriceProducts.length) heads.push(`For sale at $0: ${list(s.zeroPriceProducts)}.`);
  const out = s.lowStock.filter((p) => p.left === 0), low = s.lowStock.filter((p) => p.left > 0);
  if (out.length) heads.push(`Sold out: ${list(out.map((p) => p.title))}.`);
  if (low.length) heads.push(`Running low: ${list(low.map((p) => `${p.title} (${p.left} left)`))}.`);
  if (heads.length) lines.push("", ...heads);
  else lines.push("", `All clear: ${s.activeProducts} products for sale, nothing late.`);
  const next = s.late[0] ? `Ship ${s.late[0].name} first.`
    : s.zeroPriceProducts[0] ? `Fix the price of ${s.zeroPriceProducts[0]}.`
    : s.freeItemOrders[0] ? `Look at order ${s.freeItemOrders[0]}.`
    : out[0] ? `Restock or hide ${out[0].title}.`
    : null;
  if (next) lines.push("", `Next: ${next}`);
  return lines.join("\n");
}
