import { compact, defineTool } from "@attentionos/core";
import { z } from "zod";
import { readDesk } from "../lib/desk.ts";
import { tradingSettings } from "../settings.ts";

export const getTradingDeskTool = defineTool({
  name: "trading_get_desk",
  description:
    "The trading room: the Alpaca practice account (value, today's change, cash), what's held, the latest trade ideas with their stop, target, size and status, and the owner's risk rules. Read only; it can't place anything.",
  input: z.object({}),
  annotations: { readOnly: true, idempotent: true, openWorld: false },
  async handler({ ws }) {
    const d = await readDesk(ws);
    const s = tradingSettings(ws.config);
    return compact({
      practiceMoney: true,
      account: d.account,
      holding: d.positions,
      ideas: d.plans.map((p) => compact({ symbol: p.symbol, setup: p.setup, buyUpTo: Number(p.entry), stop: Number(p.stop), target: Number(p.target), shares: Number(p.qty), risk: Number(p.risk_usd), status: p.status, note: p.note ?? undefined })),
      rules: { maxLossPerTrade: s.maxLossPerTrade, dailyLossLimit: s.dailyLossLimit, maxPerTrade: s.maxPositionUsd, maxTradesPerDay: s.maxTradesPerDay, watchlist: s.watchlist },
      note: d.error,
    });
  },
});
