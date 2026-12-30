import { moduleSettings, type AttentionOSConfig } from "@attentionos/core";
import { z } from "zod";

/** `config.modules.trading.settings` in the workspace config. Dollar amounts are practice money on the paper account. */
export const tradingSettingsSchema = z.object({
  /** Stock and fund symbols, and crypto as BTC/USD, to look at after each close. */
  watchlist: z.preprocess(
    (v) => (typeof v === "string" ? v.split(/[\s,]+/).filter(Boolean).map((x) => x.toUpperCase()) : v),
    z.array(z.string().regex(/^([A-Z.]{1,6}|[A-Z]{2,6}\/USD)$/)).min(1).max(40),
  ).default(["SPY", "QQQ", "IWM", "DIA"]),
  /** Most you can lose on one trade if its stop is hit, in dollars. Sets the size of every trade. */
  maxLossPerTrade: z.number().min(1).max(100_000).default(50),
  /** Stop new trades for the day once the account is down this much since yesterday's close, in dollars. */
  dailyLossLimit: z.number().min(1).max(1_000_000).default(150),
  /** Most money in one trade, in dollars. */
  maxPositionUsd: z.number().min(10).max(10_000_000).default(2000),
  /** Most trades placed in one day. */
  maxTradesPerDay: z.number().int().min(1).max(20).default(3),
  /** How far the target is, in units of the risk: 2 means the target is twice as far as the stop. */
  rewardRisk: z.number().min(1).max(6).default(2),
  /** Most trade ideas written up after each close. */
  plansPerDay: z.number().int().min(1).max(10).default(3),
  /** Send the after-close ideas and the morning brief to your chat. */
  notify: z.boolean().default(true),
});
export type TradingSettings = z.output<typeof tradingSettingsSchema>;

export function tradingSettings(config: AttentionOSConfig): TradingSettings {
  const parsed = tradingSettingsSchema.safeParse(moduleSettings(config, "trading").settings ?? {});
  return parsed.success ? parsed.data : tradingSettingsSchema.parse({});
}
