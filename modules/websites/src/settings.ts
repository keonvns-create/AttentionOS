import { moduleSettings, type AttentionOSConfig } from "@attentionos/core";
import { z } from "zod";

export const DEFAULT_PITCH =
  "Hi, this is {me}. I noticed {business} doesn't have a website, so I went ahead and built you one: {link}\n\n" +
  "If you like it, it's yours for ${price}, one time, and I'll put it live on your own web address. If not, no worries at all.\n\n" +
  "Reply STOP and I won't text again.";

/** `config.modules.websites.settings` in the workspace config. */
export const websitesSettingsSchema = z.object({
  /** Where to look, as you'd type it into a map: "Chula Vista, CA". Nothing is searched until this is set. */
  area: z.string().max(120).default(""),
  /** Kinds of business to look for. A few are searched each night, in turn. */
  categories: z
    .array(z.string().min(2).max(60))
    .min(1)
    .max(30)
    .default(["tow truck", "plumber", "locksmith", "mobile mechanic", "landscaper", "house cleaner"]),
  /** Kinds of business searched each night. */
  searchesPerNight: z.number().int().min(1).max(6).default(2),
  /** Sites built each night. */
  sitesPerNight: z.number().int().min(1).max(10).default(3),
  /** Only businesses with real customers: at least this many reviews on the listing. */
  minReviews: z.number().int().min(0).max(1000).default(5),
  /** And at least this rating. */
  minRating: z.number().min(0).max(5).default(4),
  /** Your one-time price for a site, in dollars. */
  price: z.number().int().min(1).max(100_000).default(550),
  /** Your name, as the text signs it. */
  yourName: z.string().max(60).default(""),
  /** Your business name, shown small at the bottom of each site. Leave empty to leave it off. */
  yourBusiness: z.string().max(80).default(""),
  /** The public web address sites go live under, e.g. https://sites.example. The pitch needs it for the link. */
  siteBaseUrl: z.string().max(200).default(""),
  /** How clients pay you (a payment link), put on the invoice. */
  paymentLink: z.string().max(300).default(""),
  /** Days a client has to pay. */
  invoiceDueDays: z.number().int().min(1).max(60).default(7),
  /** The pitch text. {me} {business} {link} {price} are filled in. */
  pitchText: z.string().min(20).max(1000).default(DEFAULT_PITCH),
  /** Tell your chat each morning what was built overnight. */
  notify: z.boolean().default(true),
});
export type WebsitesSettings = z.output<typeof websitesSettingsSchema>;

export function websitesSettings(config: AttentionOSConfig): WebsitesSettings {
  const parsed = websitesSettingsSchema.safeParse(moduleSettings(config, "websites").settings ?? {});
  return parsed.success ? parsed.data : websitesSettingsSchema.parse({});
}
