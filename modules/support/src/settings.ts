import { moduleSettings, type AttentionOSConfig } from "@attentionos/core";
import { z } from "zod";

/** `config.modules.support.settings` in the workspace config. */
export const supportSettingsSchema = z.object({
  /** On the first check, how far back to read. Later checks pick up where the last one stopped. */
  firstLookbackHours: z.number().int().min(1).max(336).default(48),
  /** Senders never answered (exact addresses or "@domain.example"). Automatic and newsletter mail is skipped anyway. */
  ignoreSenders: z.array(z.string().min(3).max(200)).max(200).default([]),
  /** Line the drafts end with, e.g. your first name and the store. */
  signature: z.string().max(300).default(""),
  /** Most emails drafted per check. */
  maxPerCheck: z.number().int().min(1).max(50).default(20),
  /** Ping the owner's chat when drafts are waiting. */
  notify: z.boolean().default(true),
});
export type SupportSettings = z.output<typeof supportSettingsSchema>;

export function supportSettings(config: AttentionOSConfig): SupportSettings {
  const parsed = supportSettingsSchema.safeParse(moduleSettings(config, "support").settings ?? {});
  return parsed.success ? parsed.data : supportSettingsSchema.parse({});
}
