import { enqueueRun } from "@attentionos/db";
import { jsonb, type StoreOrder, type WorkspaceContext } from "@attentionos/core";
import { supportSettings } from "../settings.ts";
import { buildDraftPrompt, type DraftItem } from "./prompt.ts";
import { draftProblems, orderFacts, orderNumbers, skipReason, type OrderFact } from "./rules.ts";
import type { ReplyBatch } from "./schema.ts";

export const DRAFT_JOB = "support.draft-replies";
const AGENT = "store_manager";
const BATCH = 10;

type TicketRow = {
  id: string; message_id: string; from_email: string; from_name: string | null; subject: string; received_at: Date;
  body: string; order_info: { numbers: string[]; facts: OrderFact[] } | null; status: string;
};

export type CheckSummary = { read: number; newEmails: number; skipped: number; queued: number };

/** Reads new mail (code only), files it, and queues the emails that need a reply for drafting. Never sends. */
export async function checkInbox(ws: WorkspaceContext, opts: { runId?: string | null } = {}): Promise<CheckSummary> {
  const mailbox = ws.providers.mailbox;
  const out: CheckSummary = { read: 0, newEmails: 0, skipped: 0, queued: 0 };
  if (!mailbox) return out;
  const s = supportSettings(ws.config);
  const [last] = await ws.sql<{ at: Date | null }[]>`select max(received_at) as at from support_tickets where workspace_id = ${ws.id}`;
  const now = ws.now().getTime();
  // Re-read the last hour each time: mail can arrive late. Duplicates are dropped by message id.
  const since = new Date(last?.at ? last.at.getTime() - 3_600_000 : now - s.firstLookbackHours * 3_600_000).toISOString();
  const messages = await mailbox.listMessages({ since, limit: 100 });
  out.read = messages.length;

  let orders: StoreOrder[] | null = null;
  const loadOrders = async () => {
    if (orders) return orders;
    orders = ws.providers.commerce
      ? await ws.providers.commerce.listOrders({ since: new Date(now - 120 * 86_400_000).toISOString(), limit: 500 }).catch(() => [])
      : [];
    return orders;
  };

  for (const m of messages) {
    const skip = skipReason(m, mailbox.address(), s.ignoreSenders);
    const numbers = skip ? [] : orderNumbers(`${m.subject}\n${m.text}`);
    const facts = numbers.length ? orderFacts(numbers, await loadOrders()) : [];
    const rows = await ws.sql`
      insert into support_tickets (workspace_id, message_id, from_email, from_name, subject, received_at, body, order_info, status, note)
      values (${ws.id}, ${m.messageId}, ${m.from}, ${m.fromName ?? null}, ${m.subject}, ${new Date(m.date)}, ${m.text},
              ${numbers.length ? jsonb(ws.sql, { numbers, facts }) : null}, ${skip ? "skipped" : "new"}, ${skip})
      on conflict (workspace_id, message_id) do nothing
      returning id`;
    if (!rows.length) continue;
    out.newEmails++;
    if (skip) out.skipped++;
  }

  const pending = await ws.sql<{ id: string }[]>`
    select id from support_tickets where workspace_id = ${ws.id} and status = 'new' order by received_at asc limit ${s.maxPerCheck}`;
  for (let i = 0; i < pending.length; i += BATCH) {
    const ids = pending.slice(i, i + BATCH).map((r) => r.id);
    const { deduped } = await enqueueRun(ws.sql, {
      workspaceId: ws.id, jobId: DRAFT_JOB, agent: AGENT, trigger: "handoff", input: { ticketIds: ids },
      dedupeKey: `support-draft:${ids.join(",").slice(0, 180)}:${ids.length}`, ...(opts.runId ? { parentRunId: opts.runId } : {}),
    });
    if (!deduped) out.queued += ids.length;
  }
  return out;
}

function brandBits(ws: WorkspaceContext): { store?: string; voice?: string; policies?: string; hosts: string[] } {
  try {
    const kit = ws.brand();
    const hosts = [kit.brand.website, kit.brand.cta.siteUrl].flatMap((u) => { try { return u ? [new URL(u).host.replace(/^www\./, "")] : []; } catch { return []; } });
    return {
      store: `${kit.brand.name}: ${kit.brand.oneLiner}`,
      ...(kit.docs.voice ? { voice: kit.docs.voice } : {}),
      ...(kit.docs.offers ? { policies: kit.docs.offers } : {}),
      hosts,
    };
  } catch {
    return { hosts: [] };
  }
}

export async function draftInput(ws: WorkspaceContext, ticketIds: string[]): Promise<string> {
  const rows = await ws.sql<TicketRow[]>`select * from support_tickets where workspace_id = ${ws.id} and id = any(${ticketIds}) and status = 'new' order by received_at`;
  const items: DraftItem[] = rows.map((r) => ({
    id: r.id,
    ...(r.from_name ? { fromName: r.from_name } : {}),
    subject: r.subject,
    message: r.body,
    orders: r.order_info?.facts ?? [],
    mentionedOrders: r.order_info?.numbers ?? [],
  }));
  const b = brandBits(ws);
  return buildDraftPrompt({ ...b, signature: supportSettings(ws.config).signature, items });
}

export type ApplySummary = { drafted: number; skipped: number; failed: number; sensitive: string[] };

/** Saves validated drafts into the customer inbox's Drafts folder and records them. Never sends. */
export async function applyReplies(ws: WorkspaceContext, batch: ReplyBatch): Promise<ApplySummary> {
  const out: ApplySummary = { drafted: 0, skipped: 0, failed: 0, sensitive: [] };
  const mailbox = ws.providers.mailbox;
  const hosts = brandBits(ws).hosts;
  for (const r of batch.replies) {
    const [row] = await ws.sql<TicketRow[]>`select * from support_tickets where workspace_id = ${ws.id} and id = ${r.id}`;
    if (!row || row.status !== "new") continue;
    const verdict = { category: r.category, sensitive: r.sensitive, summary: r.summary };
    if (!r.needsReply || !r.draftReply) {
      await ws.sql`update support_tickets set status = 'skipped', note = 'needs no reply', verdict = ${jsonb(ws.sql, verdict)}, updated_at = now() where id = ${row.id}`;
      out.skipped++;
      continue;
    }
    const problems = draftProblems(r.draftReply, hosts);
    if (problems.length || !mailbox) {
      const note = !mailbox ? "inbox not connected" : `draft held back: ${problems.join(", ")}`;
      await ws.sql`update support_tickets set status = 'failed', note = ${note}, verdict = ${jsonb(ws.sql, verdict)}, draft = ${r.draftReply}, updated_at = now() where id = ${row.id}`;
      out.failed++;
      continue;
    }
    try {
      await mailbox.saveDraft({ to: row.from_email, subject: row.subject || "Your order", text: r.draftReply, inReplyTo: row.message_id });
      await ws.sql`update support_tickets set status = 'drafted', note = null, verdict = ${jsonb(ws.sql, verdict)}, draft = ${r.draftReply}, updated_at = now() where id = ${row.id}`;
      out.drafted++;
      if (r.sensitive) out.sensitive.push(row.from_name || row.from_email);
    } catch (err) {
      await ws.sql`update support_tickets set status = 'failed', note = ${(err as Error).message.slice(0, 300)}, draft = ${r.draftReply}, updated_at = now() where id = ${row.id}`;
      out.failed++;
    }
  }
  if (out.drafted && supportSettings(ws.config).notify) {
    const n = out.drafted;
    const text = [
      `**Customer emails:** ${n} repl${n === 1 ? "y" : "ies"} drafted in ${mailbox?.address() || "your inbox"}'s Drafts. Check and send when you're happy.`,
      ...(out.sensitive.length ? [`Handle with care: ${out.sensitive.join(", ")}.`] : []),
    ].join("\n");
    await ws.sql`
      insert into messages (workspace_id, channel, direction, dedupe_key, ref, body, status)
      values (${ws.id}, ${ws.config.providers.notifier}, 'out', ${`support:drafts:${batch.replies.map((x) => x.id).join(",").slice(0, 150)}`}, ${null},
              ${jsonb(ws.sql, { text, format: "markdown", priority: out.sensitive.length ? "high" : "normal" })}, 'queued')
      on conflict do nothing`;
  }
  return out;
}
