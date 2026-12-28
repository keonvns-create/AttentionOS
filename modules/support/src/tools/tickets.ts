import { compact, defineTool } from "@attentionos/core";
import { z } from "zod";

export const listTicketsTool = defineTool({
  name: "support_list_emails",
  description:
    "Customer emails the customer service desk has read: who wrote, when, what they want, the order they mentioned, and whether a reply draft is waiting in the inbox (drafted), needed no reply (skipped), is still being drafted (new) or was held back (failed, with why). Read only.",
  input: z.object({
    status: z.enum(["new", "drafted", "skipped", "failed", "all"]).default("all"),
    days: z.number().int().min(1).max(60).default(7),
    limit: z.number().int().min(1).max(100).default(25),
  }),
  annotations: { readOnly: true, idempotent: true },
  async handler({ ws }, input) {
    const since = new Date(ws.now().getTime() - input.days * 86_400_000);
    const rows = await ws.sql<{ from_email: string; from_name: string | null; subject: string; received_at: Date; status: string; note: string | null; verdict: { summary?: string; category?: string; sensitive?: boolean } | null; order_info: { numbers?: string[] } | null }[]>`
      select from_email, from_name, subject, received_at, status, note, verdict, order_info from support_tickets
       where workspace_id = ${ws.id} and received_at >= ${since}
         and (${input.status} = 'all' or status = ${input.status})
       order by received_at desc limit ${input.limit}`;
    return {
      emails: rows.map((r) => compact({
        from: r.from_name ? `${r.from_name} <${r.from_email}>` : r.from_email,
        subject: r.subject,
        received: r.received_at.toISOString(),
        status: r.status,
        note: r.note ?? undefined,
        wants: r.verdict?.summary,
        category: r.verdict?.category,
        sensitive: r.verdict?.sensitive || undefined,
        orders: r.order_info?.numbers,
      })),
    };
  },
});
