import { enqueueRun, requestApproval } from "@attentionos/db";
import { jsonb, type WorkspaceContext } from "@attentionos/core";
import { emailSettings } from "../settings.ts";
import { buildSortPrompt } from "./prompt.ts";
import { redact, settleBucket } from "./rules.ts";
import type { Bucket, SortOutput } from "./schema.ts";

export const SORT_JOB = "email.sort";
export const TRASH_JOB = "email.apply-trash";
export const AGENT = "email_assistant";

export type ItemRow = {
  id: string;
  sort_id: string;
  message_id: string;
  from_addr: string;
  from_name: string | null;
  subject: string;
  received_at: Date;
  bulk: boolean;
  snippet: string;
  references_ids: string[] | null;
  bucket: Bucket | null;
  summary: string | null;
  draft_saved: boolean;
  trashed: boolean;
};

export type SortRow = {
  id: string;
  since: Date;
  started_at: Date;
  status: "reading" | "sorted" | "failed";
  counts: Partial<Record<Bucket, number>> & { drafts?: number };
  trash_status: "none" | "asked" | "trashed" | "kept";
  note: string | null;
};

export type StartResult = { read: number; queued: boolean; skipped?: "no_mail" | "nothing_new" };

/** Reads new email since the last sort (code only) and queues the sorting. Sends nothing, moves nothing. */
export async function startSort(ws: WorkspaceContext, opts: { runId?: string | null } = {}): Promise<StartResult> {
  const mail = ws.providers.personalMail;
  if (!mail) return { read: 0, queued: false, skipped: "no_mail" };
  const s = emailSettings(ws.config);
  const [last] = await ws.sql<{ started_at: Date }[]>`
    select started_at from email_sorts where workspace_id = ${ws.id} and status = 'sorted' order by started_at desc limit 1`;
  const since = last ? new Date(last.started_at.getTime() - 10 * 60_000) : new Date(ws.now().getTime() - 24 * 3_600_000);
  const messages = await mail.listMessages({ since: since.toISOString(), limit: s.maxPerSort });
  const fresh = messages.length
    ? await ws.sql<{ message_id: string }[]>`select message_id from email_items where workspace_id = ${ws.id} and message_id in ${ws.sql(messages.map((m) => m.messageId))}`
    : [];
  const known = new Set(fresh.map((r) => r.message_id));
  const todo = messages.filter((m) => !known.has(m.messageId));
  if (!todo.length) return { read: messages.length, queued: false, skipped: "nothing_new" };

  const [sort] = await ws.sql<{ id: string }[]>`insert into email_sorts (workspace_id, since) values (${ws.id}, ${since}) returning id`;
  for (const m of todo) {
    await ws.sql`
      insert into email_items (workspace_id, sort_id, message_id, from_addr, from_name, subject, received_at, bulk, snippet, references_ids)
      values (${ws.id}, ${sort!.id}, ${m.messageId}, ${m.from}, ${m.fromName ?? null}, ${m.subject || "(no subject)"}, ${m.date}, ${m.bulk},
              ${m.text.replace(/\s+/g, " ").slice(0, 600)}, ${m.references?.length ? jsonb(ws.sql, m.references) : null})
      on conflict (workspace_id, message_id) do nothing`;
  }
  const { deduped } = await enqueueRun(ws.sql, {
    workspaceId: ws.id, jobId: SORT_JOB, agent: AGENT, trigger: "handoff", input: { sortId: sort!.id },
    dedupeKey: `email-sort:${sort!.id}`, ...(opts.runId ? { parentRunId: opts.runId } : {}),
  });
  return { read: todo.length, queued: !deduped };
}

async function items(ws: WorkspaceContext, sortId: string): Promise<ItemRow[]> {
  return ws.sql<ItemRow[]>`select * from email_items where workspace_id = ${ws.id} and sort_id = ${sortId} order by received_at, id`;
}

export async function sortPrompt(ws: WorkspaceContext, sortId: string): Promise<string> {
  const rows = await items(ws, sortId);
  const owner = "the owner";
  return buildSortPrompt(
    rows.map((r, i) => ({ n: i + 1, from: r.from_addr, fromName: r.from_name, subject: r.subject, snippet: r.snippet, bulk: r.bulk })),
    { owner, draftReplies: emailSettings(ws.config).draftReplies },
  );
}

export type SortResult = { counts: Record<Bucket, number>; drafts: number; junk: number; trashAsked: boolean };

/**
 * Applies the sorter's buckets with code's gates (nothing about money, accounts, keys or real people goes on the
 * junk list; keys and codes are hidden), saves reply drafts, queues the junk list for the owner's yes and tells him.
 */
export async function applySort(ws: WorkspaceContext, sortId: string, out: SortOutput, opts: { runId?: string | null } = {}): Promise<SortResult> {
  const s = emailSettings(ws.config);
  const rows = await items(ws, sortId);
  const byN = new Map(out.emails.map((e) => [e.n, e]));
  const counts: Record<Bucket, number> = { important: 0, reply: 0, fyi: 0, junk: 0 };
  let drafts = 0;
  for (const [i, r] of rows.entries()) {
    const e = byN.get(i + 1);
    const facts = { from: r.from_addr, subject: r.subject, snippet: r.snippet, bulk: r.bulk };
    const bucket = settleBucket(e?.bucket ?? "fyi", facts, s.keepFrom);
    const summary = redact((e?.summary ?? r.subject).replace(/\s+/g, " ").trim()).slice(0, 160);
    let draftSaved = false;
    if (bucket === "reply" && e?.reply && s.draftReplies && drafts < s.maxDrafts && !r.bulk && ws.providers.personalMail) {
      try {
        await ws.providers.personalMail.saveDraft({
          to: r.from_addr, subject: r.subject, text: e.reply.trim(), inReplyTo: r.message_id, ...(r.references_ids?.length ? { references: r.references_ids } : {}),
        });
        draftSaved = true;
        drafts++;
      } catch {
        /* the sort still counts without the draft */
      }
    }
    counts[bucket]++;
    await ws.sql`update email_items set bucket = ${bucket}, summary = ${summary}, draft_saved = ${draftSaved} where id = ${r.id}`;
  }

  const trashAsked = counts.junk > 0;
  await ws.sql`
    update email_sorts set status = 'sorted', counts = ${jsonb(ws.sql, { ...counts, drafts })}, trash_status = ${trashAsked ? "asked" : "none"}
     where id = ${sortId} and workspace_id = ${ws.id}`;
  if (trashAsked)
    await enqueueRun(ws.sql, {
      workspaceId: ws.id, jobId: TRASH_JOB, agent: AGENT, trigger: "handoff", input: { sortId },
      dedupeKey: `email-trash:${sortId}`, ...(opts.runId ? { parentRunId: opts.runId } : {}),
    });
  if (s.notify) {
    const text = await morningNote(ws, sortId);
    await ws.sql`
      insert into messages (workspace_id, channel, direction, dedupe_key, ref, body, status)
      values (${ws.id}, ${ws.config.providers.notifier}, 'out', ${`email:sort:${sortId}`}, ${null},
              ${jsonb(ws.sql, { text, format: "markdown", priority: counts.important ? "high" : "normal" })}, 'queued')
      on conflict do nothing`;
  }
  return { counts, drafts, junk: counts.junk, trashAsked };
}

const who = (r: ItemRow) => (r.from_name?.trim() || r.from_addr).slice(0, 40);

/** The morning note: what matters, what needs a reply (with drafts waiting), and the junk waiting for a yes. */
export async function morningNote(ws: WorkspaceContext, sortId: string): Promise<string> {
  const rows = await items(ws, sortId);
  const of = (b: Bucket) => rows.filter((r) => r.bucket === b);
  const important = of("important");
  const reply = of("reply");
  const fyi = of("fyi");
  const junk = of("junk");
  const lines = [`*Your email this morning* (${rows.length} new)`];
  if (important.length) {
    lines.push("", "*Important*");
    for (const r of important.slice(0, 10)) lines.push(`• ${who(r)}: ${r.summary ?? r.subject}`);
  }
  if (reply.length) {
    lines.push("", "*Waiting on your reply*");
    for (const r of reply.slice(0, 10)) lines.push(`• ${who(r)}: ${r.summary ?? r.subject}${r.draft_saved ? " (draft in your Drafts)" : ""}`);
  }
  if (fyi.length) lines.push("", `${fyi.length} more just to know about.`);
  if (junk.length) lines.push("", `${junk.length} junk email${junk.length === 1 ? "" : "s"} ready to move to Trash. Tap Approve on the list to move them, or Reject to keep them. Nothing moves until you say yes.`);
  if (!important.length && !reply.length && !junk.length) lines.push("Nothing that needs you today.");
  return lines.join("\n");
}

export type TrashStep = { asked?: string; trashed?: number; kept?: boolean; nothing?: boolean };

/** The junk list waits for the owner's yes; on yes the emails move to Trash (kept 30 days by Gmail), never deleted for good. */
export async function trashStep(
  ws: WorkspaceContext,
  sortId: string,
  approval: { ref: string; decision: string } | null | undefined,
  opts: { runId?: string | null } = {},
): Promise<TrashStep> {
  const junk = (await items(ws, sortId)).filter((r) => r.bucket === "junk" && !r.trashed);
  if (!junk.length) return { nothing: true };
  if (!approval) {
    const { approval: ap } = await requestApproval(ws.sql, ws.id, {
      kind: "other", subjectType: "email_trash", subjectId: sortId, agent: AGENT, runId: opts.runId ?? null,
      summary: `Move ${junk.length} junk email${junk.length === 1 ? "" : "s"} to Trash`,
      preview: {
        text: junk.slice(0, 60).map((r) => `• ${who(r)}: ${r.subject.slice(0, 90)}`).join("\n") + (junk.length > 60 ? `\n…and ${junk.length - 60} more` : ""),
        howItWorks: "They go to your Gmail Trash, which keeps them 30 days, so you can move any back. Nothing is deleted for good.",
      },
    });
    return { asked: ap.ref };
  }
  if (approval.decision !== "approved") {
    await ws.sql`update email_sorts set trash_status = 'kept' where id = ${sortId} and workspace_id = ${ws.id}`;
    return { kept: true };
  }
  const mail = ws.providers.personalMail;
  if (!mail?.trash) throw new Error("Your email connection can't move mail to Trash.");
  const r = await mail.trash(junk.map((j) => j.message_id));
  await ws.sql`update email_items set trashed = true where id in ${ws.sql(junk.map((j) => j.id))}`;
  await ws.sql`update email_sorts set trash_status = 'trashed' where id = ${sortId} and workspace_id = ${ws.id}`;
  return { trashed: r.trashed };
}

export async function latestSort(ws: WorkspaceContext): Promise<{ sort: SortRow; items: ItemRow[] } | null> {
  const [sort] = await ws.sql<SortRow[]>`select * from email_sorts where workspace_id = ${ws.id} order by started_at desc limit 1`;
  if (!sort) return null;
  return { sort, items: await items(ws, sort.id) };
}
