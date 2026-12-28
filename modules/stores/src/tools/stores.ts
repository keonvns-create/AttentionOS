import { compact, defineTool } from "@attentionos/core";
import { z } from "zod";
import { checkStore, latestSnapshot } from "../lib/check.ts";
import { composeReport } from "../lib/summary.ts";

export const getStoreSummaryTool = defineTool({
  name: "stores_get_summary",
  description:
    "How the owner's online store is doing: today's and this week's orders and sales, orders not shipped on time, orders with a free item, products priced at $0 and low or sold-out stock. " +
    'fresh: true reads the store now; false (default) returns the last evening check. Read only. Numbers are exact; never add numbers that are not here.',
  input: z.object({ fresh: z.boolean().default(false) }),
  annotations: { readOnly: true, idempotent: true, openWorld: true },
  async handler({ ws }, input) {
    const summary = input.fresh ? await checkStore(ws) : (await latestSnapshot(ws)) ?? await checkStore(ws);
    return compact({ summary, markdown: composeReport(summary) });
  },
});

export const listStoreOrdersTool = defineTool({
  name: "stores_list_orders",
  description: "The owner's store orders from the last N days (default 7), newest first: number, date, total, payment and shipping status. Read only.",
  input: z.object({ days: z.number().int().min(1).max(60).default(7), limit: z.number().int().min(1).max(100).default(25) }),
  annotations: { readOnly: true, idempotent: true, openWorld: true },
  async handler({ ws }, input) {
    const store = ws.providers.commerce;
    if (!store) return { orders: [], note: "No store is connected." };
    const since = new Date(ws.now().getTime() - input.days * 86_400_000).toISOString();
    const orders = await store.listOrders({ since, limit: input.limit });
    return { orders: orders.map((o) => compact({ name: o.name, createdAt: o.createdAt, total: o.total, currency: o.currency, payment: o.financialStatus, shipping: o.fulfillmentStatus, cancelled: o.cancelledAt ? true : undefined, freeItems: o.freeItemCount || undefined })) };
  },
});
