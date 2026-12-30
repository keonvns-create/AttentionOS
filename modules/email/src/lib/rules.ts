import type { Bucket } from "./schema.ts";

/**
 * Email that never goes on the junk list, whatever the sorter says: money, orders, accounts, keys and codes, legal,
 * health, work. Code holds this line; the sorter is told the same.
 */
const KEEP = new RegExp(
  [
    "invoice", "receipt", "payment", "paid", "refund", "charge", "bill\\b", "due\\b", "overdue", "statement", "bank", "tax", "irs",
    "order", "shipp", "deliver", "tracking", "return",
    "security", "verif", "code", "password", "passcode", "sign[- ]?in", "log[- ]?in", "account", "api key", "\\bkey\\b", "token", "2fa", "alert",
    "court", "legal", "lawyer", "notice", "contract", "lease", "insurance", "claim",
    "doctor", "appointment", "pharmacy", "prescription", "medical",
    "interview", "offer", "job", "payroll", "shopify", "stripe", "paypal", "domain", "renew",
  ].join("|"),
  "i",
);

/** Senders that send mass mail: newsletters, promos, notifications. */
const MASS_SENDER = /(no-?reply|newsletter|news@|marketing|promo|deals|offers|hello@|info@|updates?@|mailer|notifications?@|team@)/i;

export type Facts = { from: string; subject: string; snippet: string; bulk: boolean };

/** Whether an email must stay out of the junk list: it looks like money, an account, a key, or a real person. */
export function mustKeep(e: Facts, keepFrom: string[] = []): boolean {
  const from = e.from.toLowerCase();
  if (keepFrom.some((k) => from === k.toLowerCase() || from.endsWith(`@${k.toLowerCase()}`) || from.endsWith(`.${k.toLowerCase()}`))) return true;
  if (KEEP.test(e.subject) || KEEP.test(e.snippet.slice(0, 400))) return true;
  // A person writing, not a mailing: never junk.
  if (!e.bulk && !MASS_SENDER.test(from)) return true;
  return false;
}

/** The bucket code allows: junk becomes fyi when the email must be kept. */
export function settleBucket(asked: Bucket, e: Facts, keepFrom: string[] = []): Bucket {
  return asked === "junk" && mustKeep(e, keepFrom) ? "fyi" : asked;
}

/** Hides anything that could be a key, password or code before it reaches a summary or a chat message. */
export function redact(text: string): string {
  return text
    .replace(/[A-Za-z0-9_\-+/=]{24,}/g, "[hidden]")
    .replace(/\b\d{4,8}\b/g, (m, offset: number, all: string) => (/(code|pin|otp|password|verification)/i.test(all.slice(Math.max(0, offset - 40), offset)) ? "[hidden]" : m));
}
