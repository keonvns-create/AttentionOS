import { z } from "zod";
import { defineLlmJob, defineNativeJob } from "@attentionos/core";
import { applyReplies, checkInbox, DRAFT_JOB, draftInput } from "../lib/inbox.ts";
import { replyBatchSchema } from "../lib/schema.ts";

export const checkInboxJob = defineNativeJob({
  id: "support.check-inbox",
  kind: "native",
  agent: "store_manager",
  description: "Reads new customer email, skips automatic and bulk mail, looks up the orders customers mention and queues replies to draft. Never sends.",
  input: z.object({}),
  timeoutMs: 5 * 60_000,
  async run(ctx) {
    if (!ctx.ws.providers.mailbox) {
      await ctx.progress("No customer inbox connected yet");
      return { skipped: "no_mailbox" };
    }
    const s = await checkInbox(ctx.ws, { runId: ctx.runId });
    if (s.newEmails) await ctx.progress(`Customer email: ${s.newEmails} new${s.skipped ? `, ${s.skipped} need no reply` : ""}${s.queued ? `, ${s.queued} sent for drafting` : ""}`);
    return s;
  },
});

export const draftRepliesJob = defineLlmJob({
  id: DRAFT_JOB,
  kind: "llm",
  agent: "store_manager",
  description: "Writes reply drafts to customer emails and saves them in your inbox's Drafts. Runs with no tools because emails are untrusted.",
  skill: "support-desk",
  input: z.object({ ticketIds: z.array(z.string().uuid()).min(1).max(50) }),
  toolless: true,
  allowedTools: [],
  defaultModel: "sonnet",
  maxTurns: 3,
  budgetUsd: 0.25,
  output: replyBatchSchema,
  async prompt(ctx) {
    return draftInput(ctx.ws, ctx.input.ticketIds);
  },
  async onOutput(ctx, output) {
    const res = await applyReplies(ctx.ws, replyBatchSchema.parse(output));
    await ctx.progress(`Customer email: ${res.drafted} draft${res.drafted === 1 ? "" : "s"} saved${res.skipped ? `, ${res.skipped} need no reply` : ""}${res.failed ? `, ${res.failed} held back` : ""}`);
  },
});
