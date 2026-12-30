import type { WebsitesSettings } from "../settings.ts";

/** The text that sends a business its new site. Code fills the template; nothing is sent from here. */
export function composePitch(s: Pick<WebsitesSettings, "pitchText" | "yourName" | "price">, business: string, link: string): string {
  const me = s.yourName.trim() || "a local web designer";
  return s.pitchText
    .replaceAll("{me}", me)
    .replaceAll("{business}", business)
    .replaceAll("{link}", link)
    .replaceAll("{price}", s.price.toLocaleString("en-US"))
    .trim();
}

export type Invoice = {
  number: string;
  to: string;
  phone?: string;
  item: string;
  amount: number;
  currency: "USD";
  issued: string;
  due: string;
  payWith?: string;
  text: string;
};

/** A simple invoice for one site, and the text that sends it. Nothing is billed or sent from here. */
export function composeInvoice(
  s: Pick<WebsitesSettings, "price" | "paymentLink" | "invoiceDueDays" | "yourName" | "yourBusiness">,
  lead: { name: string; phone?: string | null; link?: string | null },
  number: string,
  today: string,
): Invoice {
  const due = new Date(Date.parse(`${today}T12:00:00Z`) + s.invoiceDueDays * 86_400_000).toISOString().slice(0, 10);
  const item = `Website for ${lead.name}: design, build and set-up on your own web address`;
  const from = [s.yourName.trim(), s.yourBusiness.trim()].filter(Boolean).join(", ");
  const pay = s.paymentLink.trim();
  const text = [
    `Invoice ${number}${from ? ` from ${from}` : ""}`,
    `For: ${lead.name}`,
    `${item}: $${s.price.toLocaleString("en-US")}`,
    `Due: ${due}`,
    pay ? `Pay here: ${pay}` : "",
    lead.link ? `Your site: ${lead.link}` : "",
    "Thank you!",
  ]
    .filter(Boolean)
    .join("\n");
  return {
    number, to: lead.name, ...(lead.phone ? { phone: lead.phone } : {}), item, amount: s.price, currency: "USD", issued: today, due,
    ...(pay ? { payWith: pay } : {}), text,
  };
}
