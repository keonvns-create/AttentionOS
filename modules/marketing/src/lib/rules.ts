import type { Pick } from "./pick.ts";

/** Words that promise something the store data can't back up. The owner adds these himself if they're true. */
const PROMISES: readonly [RegExp, string][] = [
  [/\b(coupons?|promo ?codes?|discount codes?|(?:use|with|enter|apply)\s+(?:the\s+|my\s+|our\s+)?code)\b/i, "a discount code"],
  [/\bfree shipping\b/i, "free shipping"],
  [/\b(guarantee|guaranteed|money[- ]back)\b/i, "a guarantee"],
  [/\b(limited time|ends (tonight|today|soon|sunday|monday|tomorrow)|last chance|only \d+ left)\b/i, "a deadline or scarcity claim"],
  [/\b(best[- ]selling|#1|number one|award[- ]winning)\b/i, "a ranking claim"],
  [/\b(cures?|heals?|treats?|clinically|doctor[- ]recommended|fda)\b/i, "a health claim"],
];

const LINK = /https?:\/\/[^\s)>\]]+/gi;
const AMOUNT = /(?:\$\s?(\d+(?:[.,]\d{1,2})?))|(\d+(?:[.,]\d{1,2})?)\s?(?:usd|dollars)/gi;
const PERCENT = /(\d{1,3})\s?%\s?off/gi;

/**
 * What's wrong with a piece of marketing copy, checked against the products it may talk about. Empty when it's fine.
 * Prices must be the store's own, "% off" must match a real sale, links must be the products' own pages, and no
 * promises the data can't back (codes, free shipping, guarantees, deadlines, rankings, health claims).
 */
export function copyProblems(text: string, products: readonly Pick[], opts: { bestSellers?: readonly string[] } = {}): string[] {
  const out = new Set<string>();
  const prices = new Set(products.flatMap((p) => [p.price, ...(p.compareAtPrice !== undefined ? [p.compareAtPrice] : [])]).map((n) => n.toFixed(2)));
  for (const m of text.matchAll(AMOUNT)) {
    const n = Number((m[1] ?? m[2] ?? "").replace(",", "."));
    if (Number.isFinite(n) && !prices.has(n.toFixed(2))) out.add(`a price that isn't in the store ($${n.toFixed(2)})`);
  }
  const sales = new Set(products.filter((p) => p.compareAtPrice).map((p) => Math.round((1 - p.price / p.compareAtPrice!) * 100)));
  for (const m of text.matchAll(PERCENT)) {
    const pct = Number(m[1]);
    if (![...sales].some((s) => Math.abs(s - pct) <= 1)) out.add(`a discount that isn't real (${pct}% off)`);
  }
  const urls = new Set(products.map((p) => p.url.replace(/\/$/, "")));
  for (const m of text.matchAll(LINK)) if (!urls.has(m[0].replace(/[.,;:!?]+$/, "").replace(/\/$/, ""))) out.add("a link that isn't one of the products' own pages");
  for (const [re, what] of PROMISES) {
    if (what === "a ranking claim" && opts.bestSellers?.length && /best[- ]selling/i.test(text)) continue;
    if (re.test(text)) out.add(what);
  }
  return [...out];
}
