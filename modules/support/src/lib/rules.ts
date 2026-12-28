import type { MailMessage, StoreOrder } from "@attentionos/core";

const AUTOMATED = /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster|bounce[s]?|notifications?|alerts?|news(letter)?|info-noreply)([+.\-_].*)?@/i;
const PLATFORM_DOMAINS = /@([a-z0-9-]+\.)*(shopify\.com|paypal\.com|stripe\.com|google\.com|facebookmail\.com|instagram\.com|tiktok\.com|amazonses\.com)$/i;

/** Why a message needs no reply, or null when it should get a draft. Code only, no model. */
export function skipReason(m: MailMessage, own: string, ignore: string[]): string | null {
  const from = m.from.toLowerCase();
  if (from === own.toLowerCase()) return "sent by you";
  if (ignore.some((i) => (i.startsWith("@") ? from.endsWith(i.toLowerCase()) : from === i.toLowerCase()))) return "on your ignore list";
  if (m.bulk) return "newsletter or bulk mail";
  if (AUTOMATED.test(from)) return "automatic email";
  if (PLATFORM_DOMAINS.test(from)) return "from a platform, not a customer";
  if (!m.text.trim() && !m.subject.trim()) return "empty";
  return null;
}

/** Order numbers a customer mentions: "#1042", "order 1042", "order no. 1042". */
export function orderNumbers(text: string): string[] {
  const out = new Set<string>();
  for (const re of [/#\s?(\d{3,7})\b/g, /\border(?:\s+(?:no\.?|number|num|#))?\s*:?\s*#?(\d{3,7})\b/gi]) {
    for (const m of text.matchAll(re)) out.add(`#${m[1]}`);
  }
  return [...out].slice(0, 3);
}

export type OrderFact = { name: string; placed: string; total: string; payment: string; shipping: string; cancelled?: true };

/** The order facts the draft may use, from the store itself (trusted), never from the email. */
export function orderFacts(numbers: string[], orders: StoreOrder[]): OrderFact[] {
  return numbers.flatMap((n) => {
    const o = orders.find((x) => x.name === n);
    if (!o) return [];
    return [{
      name: o.name,
      placed: o.createdAt.slice(0, 10),
      total: `${o.total.toFixed(2)} ${o.currency}`,
      payment: o.financialStatus.toLowerCase().replace(/_/g, " "),
      shipping: o.fulfillmentStatus.toLowerCase().replace(/_/g, " "),
      ...(o.cancelledAt ? { cancelled: true as const } : {}),
    }];
  });
}

/** Checks a model-written draft before it is saved. Returns the problems; empty means it can be saved. */
export function draftProblems(draft: string, allowedHosts: string[]): string[] {
  const p: string[] = [];
  if (draft.length < 10) p.push("too short");
  if (draft.length > 2000) p.push("too long");
  for (const m of draft.matchAll(/https?:\/\/([^/\s)]+)/gi)) {
    const host = m[1]!.toLowerCase().replace(/^www\./, "");
    if (!allowedHosts.some((h) => host === h || host.endsWith(`.${h}`))) p.push(`link to ${host}`);
  }
  if (/\b(card number|cvv|security code|password|social security|bank login)\b/i.test(draft)) p.push("asks for private details");
  return p;
}
