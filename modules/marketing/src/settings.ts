import { moduleSettings, type AttentionOSConfig } from "@attentionos/core";
import { z } from "zod";

/** `config.modules.marketing.settings` in the workspace config. */
export const marketingSettingsSchema = z.object({
  /** Products to push each week. */
  productsPerWeek: z.number().int().min(1).max(6).default(3),
  /** Post ideas written for each picked product. */
  ideasPerProduct: z.number().int().min(1).max(4).default(2),
  /** A product featured in the last N weeks waits its turn, unless there is nothing else to pick. */
  restWeeks: z.number().int().min(0).max(12).default(3),
  /** Best sellers are counted over this many days. */
  salesLookbackDays: z.number().int().min(7).max(120).default(30),
  /** Save a promo email for the week in the customer inbox's Drafts (needs the customer email connected). */
  promoEmail: z.boolean().default(true),
  /** Products never picked (exact titles). */
  skipProducts: z.array(z.string().min(1).max(300)).max(200).default([]),
  /** Tell the owner's chat when the week's plan is ready. */
  notify: z.boolean().default(true),
});
export type MarketingSettings = z.output<typeof marketingSettingsSchema>;

export function marketingSettings(config: AttentionOSConfig): MarketingSettings {
  const parsed = marketingSettingsSchema.safeParse(moduleSettings(config, "marketing").settings ?? {});
  return parsed.success ? parsed.data : marketingSettingsSchema.parse({});
}
