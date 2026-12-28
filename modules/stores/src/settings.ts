import { moduleSettings, type AttentionOSConfig } from "@attentionos/core";
import { z } from "zod";

/** `config.modules.stores.settings` in the workspace config. */
export const storesSettingsSchema = z.object({
  /** An order not shipped after this many days is called late. */
  lateAfterDays: z.number().int().min(1).max(30).default(3),
  /** Tracked products at or below this stock are called low. */
  lowStockAt: z.number().int().min(0).max(1000).default(5),
  /** Send the evening report to the owner's chat (Telegram, Discord...). Off still saves it for the brief and tools. */
  notify: z.boolean().default(true),
});
export type StoresSettings = z.output<typeof storesSettingsSchema>;

export function storesSettings(config: AttentionOSConfig): StoresSettings {
  const parsed = storesSettingsSchema.safeParse(moduleSettings(config, "stores").settings ?? {});
  return parsed.success ? parsed.data : storesSettingsSchema.parse({});
}
