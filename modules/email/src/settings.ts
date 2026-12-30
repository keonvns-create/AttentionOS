import { moduleSettings, type AttentionOSConfig } from "@attentionos/core";
import { z } from "zod";

/** `config.modules.email.settings` in the workspace config. */
export const emailSettingsSchema = z.object({
  /** Most emails read in one morning sort. */
  maxPerSort: z.number().int().min(10).max(300).default(150),
  /** Save reply drafts in your Drafts folder for emails that need an answer. */
  draftReplies: z.boolean().default(true),
  /** Most reply drafts saved in one morning. */
  maxDrafts: z.number().int().min(0).max(30).default(8),
  /** Senders whose email is never put on the junk list (addresses or domains, like "bank.example"). */
  keepFrom: z.array(z.string().min(3).max(200)).max(300).default([]),
  /** Send the morning note to your chat. */
  notify: z.boolean().default(true),
});
export type EmailSettings = z.output<typeof emailSettingsSchema>;

export function emailSettings(config: AttentionOSConfig): EmailSettings {
  const parsed = emailSettingsSchema.safeParse(moduleSettings(config, "email").settings ?? {});
  return parsed.success ? parsed.data : emailSettingsSchema.parse({});
}
