import { z } from "zod";
import { defineLlmJob, defineNativeJob } from "@attentionos/core";
import { applySort, SORT_JOB, sortPrompt, startSort, TRASH_JOB, trashStep } from "../lib/desk.ts";
import { sortOutputSchema } from "../lib/schema.ts";

export const morningSortJob = defineNativeJob({
  id: "email.morning-sort",
  kind: "native",
  agent: "email_assistant",
  description: "Reads your new email since the last sort and queues the sorting. Code only; sends nothing and moves nothing.",
  input: z.object({}),
  timeoutMs: 5 * 60_000,
  async run(ctx) {
    const r = await startSort(ctx.ws, { runId: ctx.runId });
    if (r.skipped === "no_mail") await ctx.progress("Your email isn't connected yet");
    else if (r.skipped === "nothing_new") await ctx.progress("No new email since the last sort");
    else await ctx.progress(`Read ${r.read} new email${r.read === 1 ? "" : "s"}; sorting them`);
    return { ...r };
  },
});

export const sortJob = defineLlmJob({
  id: SORT_JOB,
  kind: "llm",
  agent: "email_assistant",
  description: "Sorts the new email into important, needs a reply, just so you know, and junk, with no tools. Code keeps money, accounts, keys and real people off the junk list and hides any code or key.",
  skill: "email-desk",
  input: z.object({ sortId: z.string().uuid() }),
  toolless: true,
  allowedTools: [],
  defaultModel: "sonnet",
  maxTurns: 3,
  budgetUsd: 0.25,
  output: sortOutputSchema,
  async prompt(ctx) {
    return sortPrompt(ctx.ws, ctx.input.sortId);
  },
  async onOutput(ctx, output) {
    const r = await applySort(ctx.ws, ctx.input.sortId, sortOutputSchema.parse(output), { runId: ctx.runId });
    await ctx.progress(
      `Sorted your email: ${r.counts.important} important, ${r.counts.reply} waiting on you` +
        (r.drafts ? ` (${r.drafts} draft${r.drafts === 1 ? "" : "s"} saved)` : "") +
        (r.junk ? `, ${r.junk} junk waiting for your yes` : ""),
    );
  },
});

export const applyTrashJob = defineNativeJob({
  id: TRASH_JOB,
  kind: "native",
  agent: "email_assistant",
  description: "Shows you the junk list and waits for your yes; on yes it moves those emails to Trash (Gmail keeps them 30 days). Never deletes for good.",
  input: z.object({
    sortId: z.string().uuid(),
    approval: z.object({ ref: z.string(), decision: z.string(), note: z.string().nullish() }).nullish(),
  }),
  timeoutMs: 5 * 60_000,
  async run(ctx) {
    const r = await trashStep(ctx.ws, ctx.input.sortId, ctx.input.approval, { runId: ctx.runId });
    if (r.asked) await ctx.progress(`The junk list is waiting for your yes (${r.asked})`);
    else if (r.kept) await ctx.progress("Kept the junk emails, as you said");
    else if (r.trashed !== undefined) await ctx.progress(`Moved ${r.trashed} junk email${r.trashed === 1 ? "" : "s"} to Trash`);
    return { ...r };
  },
});
