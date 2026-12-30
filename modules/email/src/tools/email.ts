import { compact, defineTool } from "@attentionos/core";
import { z } from "zod";
import { latestSort } from "../lib/desk.ts";

export const getEmailSortTool = defineTool({
  name: "email_get_sort",
  description:
    "The latest morning sort of the owner's own email: what's important, who is waiting on a reply (and whether a draft is in his Drafts), what's just to know, and the junk list waiting for his yes or already moved to Trash. Keys and codes are hidden. Read only.",
  input: z.object({ bucket: z.enum(["all", "important", "reply", "fyi", "junk"]).default("all") }),
  annotations: { readOnly: true, idempotent: true, openWorld: false },
  async handler({ ws }, input) {
    const r = await latestSort(ws);
    if (!r) return { sort: null, note: ws.providers.personalMail ? "No sort yet. It runs every morning." : "His email isn't connected yet (Settings → Connections → Personal email)." };
    const pick = r.items.filter((i) => input.bucket === "all" || i.bucket === input.bucket);
    return compact({
      sortedAt: r.sort.started_at.toISOString(),
      status: r.sort.status,
      counts: r.sort.counts,
      junkList: r.sort.trash_status === "asked" ? "waiting for his yes in Approvals" : r.sort.trash_status === "trashed" ? "moved to Trash" : r.sort.trash_status === "kept" ? "he kept them" : undefined,
      emails: pick.slice(0, 60).map((i) => compact({ from: i.from_name ?? i.from_addr, subject: i.subject, bucket: i.bucket ?? undefined, summary: i.summary ?? undefined, draft: i.draft_saved || undefined, trashed: i.trashed || undefined })),
    });
  },
});
