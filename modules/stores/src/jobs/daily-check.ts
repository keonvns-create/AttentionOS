import { defineNativeJob } from "@attentionos/core";
import { z } from "zod";
import { checkStore, queueReport, saveSnapshot } from "../lib/check.ts";
import { composeReport } from "../lib/summary.ts";
import { storesSettings } from "../settings.ts";

export const dailyCheckJob = defineNativeJob({
  id: "stores.daily-check",
  kind: "native",
  agent: "chief_of_staff",
  description: "Checks your online store: today's and this week's orders and sales, late shipments, free-item orders and low stock.",
  input: z.object({ notify: z.boolean().optional() }),
  timeoutMs: 120_000,
  async run(ctx) {
    const { ws } = ctx;
    if (!ws.providers.commerce) {
      await ctx.progress("No store connected yet, so there was nothing to check");
      return { skipped: "no_store" };
    }
    await ctx.progress("Reading your store");
    const summary = await checkStore(ws);
    await saveSnapshot(ws, summary);
    const report = composeReport(summary);
    const notify = ctx.input.notify ?? storesSettings(ws.config).notify;
    const sent = notify ? await queueReport(ws, report, `stores:daily:${summary.checkedAt.slice(0, 10)}`) : false;
    await ctx.progress(`Checked ${summary.store}: ${summary.week.orders} orders this week${summary.late.length ? `, ${summary.late.length} not shipped` : ""}`);
    return { store: summary.store, weekOrders: summary.week.orders, late: summary.late.length, sent };
  },
});
