import { compact, defineTool } from "@attentionos/core";
import { z } from "zod";
import { latestPlan } from "../lib/plan.ts";

export const getMarketingPlanTool = defineTool({
  name: "marketing_get_plan",
  description:
    "This week's (or the latest) store marketing plan: the products picked and why, how many post ideas went to Scripts, and whether the promo email draft was saved or held back. Read only.",
  input: z.object({}),
  annotations: { readOnly: true, idempotent: true, openWorld: false },
  async handler({ ws }) {
    const plan = await latestPlan(ws);
    if (!plan) return { plan: null, note: "No marketing plan yet. It runs on Mondays, or now from the Marketer's page." };
    return compact({
      week: typeof plan.week === "string" ? plan.week : plan.week.toISOString().slice(0, 10),
      status: plan.status,
      products: plan.picks.map((p) => compact({ title: p.title, price: p.price, wasPrice: p.compareAtPrice, url: p.url, why: p.reasons })),
      postIdeas: plan.written?.ideas,
      promoEmail: plan.written?.promo,
      heldBack: plan.written?.held.length ? plan.written.held : undefined,
      note: plan.note ?? undefined,
    });
  },
});
