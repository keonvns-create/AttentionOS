import { z } from "zod";
import { defineLlmJob, defineNativeJob } from "@attentionos/core";
import { applySite, BUILD_JOB, findTonight, sendMorningNote, sitePrompt } from "../lib/desk.ts";
import { siteCopySchema } from "../lib/schema.ts";

export const findJob = defineNativeJob({
  id: "websites.find",
  kind: "native",
  agent: "web_builder",
  description: "Searches map listings for tonight's kinds of business, keeps the ones with no website of their own and queues a site for each. Code only; contacts no one.",
  input: z.object({}),
  timeoutMs: 5 * 60_000,
  async run(ctx) {
    const r = await findTonight(ctx.ws, { runId: ctx.runId });
    if (r.skipped === "no_places") await ctx.progress("No map listings connected yet");
    else if (r.skipped === "no_area") await ctx.progress("Set the area to search in Settings → Websites");
    else
      await ctx.progress(
        `Searched ${r.searched.join(" and ")}: ${r.listings} listing${r.listings === 1 ? "" : "s"}, ` +
          (r.found ? `${r.found} with no website, building ${r.queued} site${r.queued === 1 ? "" : "s"}` : "none new without a website"),
      );
    return { ...r };
  },
});

export const buildSiteJob = defineLlmJob({
  id: BUILD_JOB,
  kind: "llm",
  agent: "web_builder",
  description: "Writes the words for one business's site with no tools; code checks every claim, builds the page and drafts the pitch text for your yes.",
  skill: "website-desk",
  input: z.object({ leadId: z.string().uuid() }),
  toolless: true,
  allowedTools: [],
  defaultModel: "sonnet",
  maxTurns: 3,
  budgetUsd: 0.2,
  output: siteCopySchema,
  async prompt(ctx) {
    return sitePrompt(ctx.ws, ctx.input.leadId);
  },
  async onOutput(ctx, output) {
    const r = await applySite(ctx.ws, ctx.input.leadId, siteCopySchema.parse(output), { runId: ctx.runId });
    await ctx.progress(
      r.status === "held"
        ? `Held back the site for ${r.name}: ${r.problems[0]}`
        : r.approval
          ? `Built a site for ${r.name}; the text is waiting for your yes (${r.approval})`
          : `Built a site for ${r.name}`,
    );
  },
});

export const morningJob = defineNativeJob({
  id: "websites.morning",
  kind: "native",
  agent: "web_builder",
  description: "Tells your chat what was built overnight and which texts wait for your yes. Texts no business.",
  input: z.object({}),
  timeoutMs: 60_000,
  async run(ctx) {
    const sent = await sendMorningNote(ctx.ws);
    await ctx.progress(sent ? "Sent the morning website note" : "Nothing new on the website desk");
    return { sent };
  },
});
