import { z } from "zod";
import { defineNativeJob } from "@attentionos/core";
import { morningBrief, PLACE_JOB, placeStep, planTrades } from "../lib/desk.ts";

export const planJob = defineNativeJob({
  id: "trading.plan",
  kind: "native",
  agent: "trader",
  description: "After the close, reads daily prices for your watchlist, finds setups and writes up each trade with its stop, target and size. Code only; places nothing.",
  input: z.object({}),
  timeoutMs: 5 * 60_000,
  async run(ctx) {
    const r = await planTrades(ctx.ws, { runId: ctx.runId });
    if (r.skipped) await ctx.progress("No brokerage connected yet");
    else await ctx.progress(r.plans.length ? `Found ${r.plans.length} trade idea${r.plans.length === 1 ? "" : "s"} on ${r.looked} symbols: ${r.plans.map((p) => p.symbol).join(", ")}` : `No setups on ${r.looked} symbols today`);
    return { day: r.day, looked: r.looked, plans: r.plans.map((p) => p.symbol) };
  },
});

export const placeJob = defineNativeJob({
  id: PLACE_JOB,
  kind: "native",
  agent: "trader",
  description: "Checks one trade against your loss limits and waits for your yes; on yes it checks again and places it on your Alpaca practice account. It can't trade real money.",
  input: z.object({
    planId: z.string().uuid(),
    approval: z.object({ ref: z.string(), decision: z.string(), note: z.string().nullish() }).nullish(),
  }),
  timeoutMs: 2 * 60_000,
  async run(ctx) {
    const r = await placeStep(ctx.ws, ctx.input.planId, ctx.input.approval, { runId: ctx.runId });
    if (r.asked) await ctx.progress(`A trade is waiting for your yes (${r.asked})`);
    else if (r.placed) await ctx.progress("Placed the practice trade");
    else if (r.refused) await ctx.progress(`Didn't place it: ${r.refused[0]}`);
    else if (r.skipped) await ctx.progress("Skipped the trade, as you said");
    return { ...r };
  },
});

export const morningJob = defineNativeJob({
  id: "trading.morning",
  kind: "native",
  agent: "trader",
  description: "Before the open, sends you the practice account, what you hold and what's waiting for your yes.",
  input: z.object({}),
  timeoutMs: 60_000,
  async run(ctx) {
    const sent = await morningBrief(ctx.ws);
    await ctx.progress(sent ? "Sent the morning trading brief" : "No brokerage connected yet");
    return { sent };
  },
});
