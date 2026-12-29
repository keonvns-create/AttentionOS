import { z } from "zod";
import { defineLlmJob, defineNativeJob } from "@attentionos/core";
import { applyPlan, planInput, startPlan, WRITE_JOB } from "../lib/plan.ts";
import { planOutputSchema } from "../lib/schema.ts";

export const weeklyPlanJob = defineNativeJob({
  id: "marketing.weekly-plan",
  kind: "native",
  agent: "marketer",
  description: "Reads the store, picks this week's products to push (best sellers, sales, then a rotation) and queues the writing. Never changes the store.",
  input: z.object({ again: z.boolean().default(false) }),
  timeoutMs: 5 * 60_000,
  async run(ctx) {
    const r = await startPlan(ctx.ws, { runId: ctx.runId, again: ctx.input.again });
    if (r.skipped === "no_store") await ctx.progress("No store connected yet");
    else if (r.skipped === "already_planned") await ctx.progress(`This week's marketing is already planned: ${r.picks.map((p) => p.title).join(", ")}`);
    else if (r.skipped === "no_products") await ctx.progress("No products ready to market: each needs a price, stock and a page on the online store");
    else await ctx.progress(`Picked ${r.picks.length} product${r.picks.length === 1 ? "" : "s"} to push: ${r.picks.map((p) => p.title).join(", ")}`);
    return { week: r.week, picks: r.picks.map((p) => p.title), queued: r.queued, ...(r.skipped ? { skipped: r.skipped } : {}) };
  },
});

export const writePlanJob = defineLlmJob({
  id: WRITE_JOB,
  kind: "llm",
  agent: "marketer",
  description: "Writes post ideas for this week's products and a promo email. Runs with no tools; every price, discount and link is checked against the store before anything is saved.",
  skill: "marketing-desk",
  input: z.object({ planId: z.string().uuid() }),
  toolless: true,
  allowedTools: [],
  defaultModel: "sonnet",
  maxTurns: 3,
  budgetUsd: 0.3,
  output: planOutputSchema,
  async prompt(ctx) {
    return planInput(ctx.ws, ctx.input.planId);
  },
  async onOutput(ctx, output) {
    const w = await applyPlan(ctx.ws, ctx.input.planId, planOutputSchema.parse(output));
    await ctx.progress(
      `Marketing: ${w.ideas} post idea${w.ideas === 1 ? "" : "s"} added to Scripts` +
        (w.promo === "drafted" ? ", promo email saved in Drafts" : w.promo === "held" ? ", promo email held back" : "") +
        (w.held.length ? `, ${w.held.length} held back` : ""),
    );
  },
});
