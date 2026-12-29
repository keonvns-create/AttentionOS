import { enqueueRun } from "@attentionos/db";
import { jsonb, type WorkspaceContext } from "@attentionos/core";
import { marketingSettings } from "../settings.ts";
import { pickProducts, type Pick } from "./pick.ts";
import { buildPlanPrompt } from "./prompt.ts";
import { copyProblems } from "./rules.ts";
import type { Idea, PlanOutput } from "./schema.ts";

export const WRITE_JOB = "marketing.write-plan";
const AGENT = "marketer";

type PlanRow = { id: string; week: Date | string; status: string; picks: Pick[]; written: Written | null; note: string | null; updated_at: Date };
export type Written = { ideas: number; contentIds: string[]; promo: "drafted" | "held" | "skipped" | "no_inbox"; held: string[] };

/** The Monday that starts the week holding `now`, in the workspace's time zone (YYYY-MM-DD). */
export function weekOf(now: Date, timeZone: string): string {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const d = new Date(`${day}T12:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - back * 86_400_000).toISOString().slice(0, 10);
}

const iso = (d: Date | string) => (typeof d === "string" ? d : d.toISOString().slice(0, 10));

export type PlanStart = { week: string; picks: Pick[]; queued: boolean; skipped?: string };

/** Reads the store (code only), picks this week's products and queues the writing. Never changes the store. */
export async function startPlan(ws: WorkspaceContext, opts: { runId?: string | null; again?: boolean } = {}): Promise<PlanStart> {
  const store = ws.providers.commerce;
  const s = marketingSettings(ws.config);
  const week = weekOf(ws.now(), ws.config.workspace.timezone);
  if (!store) return { week, picks: [], queued: false, skipped: "no_store" };

  const [existing] = await ws.sql<PlanRow[]>`select * from marketing_plans where workspace_id = ${ws.id} and week = ${week}`;
  if (existing && existing.status === "written" && !opts.again) return { week, picks: existing.picks, queued: false, skipped: "already_planned" };

  const now = ws.now().getTime();
  const [info, products, orders] = await Promise.all([
    store.storeInfo(),
    store.listProducts({ status: "active", limit: 250 }),
    store.listOrders({ since: new Date(now - s.salesLookbackDays * 86_400_000).toISOString(), limit: 500 }),
  ]);
  const recent = await ws.sql<{ picks: Pick[] }[]>`
    select picks from marketing_plans where workspace_id = ${ws.id} and week < ${week} and week >= ${week}::date - ${s.restWeeks * 7}::int`;
  const restIds = new Set(recent.flatMap((r) => r.picks.map((p) => p.id)));
  const picks = pickProducts(products, orders, {
    count: s.productsPerWeek, restIds, skipTitles: s.skipProducts, week, currency: info.currency, lookbackDays: s.salesLookbackDays,
  });
  if (!picks.length) {
    await ws.sql`
      insert into marketing_plans (workspace_id, week, status, picks, note) values (${ws.id}, ${week}, 'failed', ${jsonb(ws.sql, [])}, 'no products ready to market')
      on conflict (workspace_id, week) do update set status = 'failed', picks = excluded.picks, note = excluded.note, updated_at = now()`;
    return { week, picks, queued: false, skipped: "no_products" };
  }
  const [row] = await ws.sql<{ id: string }[]>`
    insert into marketing_plans (workspace_id, week, status, picks) values (${ws.id}, ${week}, 'picked', ${jsonb(ws.sql, picks)})
    on conflict (workspace_id, week) do update set status = 'picked', picks = excluded.picks, written = null, note = null, updated_at = now()
    returning id`;
  const { deduped } = await enqueueRun(ws.sql, {
    workspaceId: ws.id, jobId: WRITE_JOB, agent: AGENT, trigger: "handoff", input: { planId: row!.id },
    dedupeKey: `marketing-write:${row!.id}:${picks.map((p) => p.id).join(",").slice(0, 150)}`, ...(opts.runId ? { parentRunId: opts.runId } : {}),
  });
  return { week, picks, queued: !deduped };
}

function brandBits(ws: WorkspaceContext): { store?: string; voice?: string; audience?: string } {
  try {
    const kit = ws.brand();
    return {
      store: `${kit.brand.name}: ${kit.brand.oneLiner}`,
      ...(kit.docs.voice ? { voice: kit.docs.voice } : {}),
      ...(kit.docs.icp ? { audience: kit.docs.icp } : {}),
    };
  } catch {
    return {};
  }
}

async function loadPlan(ws: WorkspaceContext, planId: string): Promise<PlanRow | undefined> {
  const [row] = await ws.sql<PlanRow[]>`select * from marketing_plans where workspace_id = ${ws.id} and id = ${planId}`;
  return row;
}

export async function planInput(ws: WorkspaceContext, planId: string): Promise<string> {
  const plan = await loadPlan(ws, planId);
  if (!plan) throw new Error("That marketing plan is gone.");
  const s = marketingSettings(ws.config);
  return buildPlanPrompt({ ...brandBits(ws), picks: plan.picks, ideasPerProduct: s.ideasPerProduct, promo: s.promoEmail && Boolean(ws.providers.mailbox) });
}

const ideaText = (i: Idea) => [i.title, i.hook, i.shots, i.caption].join("\n");

/**
 * Checks what was written against the store data, adds the good post ideas to Scripts (status idea), and saves the
 * promo email as a draft addressed to the owner's own inbox. Nothing is posted or sent.
 */
export async function applyPlan(ws: WorkspaceContext, planId: string, out: PlanOutput): Promise<Written> {
  const plan = await loadPlan(ws, planId);
  const written: Written = { ideas: 0, contentIds: [], promo: "skipped", held: [] };
  if (!plan) return written;
  const byId = new Map(plan.picks.map((p) => [p.id, p]));
  const bestSellers = plan.picks.filter((p) => p.sold > 0).map((p) => p.id);

  await ws.sql.begin(async (tx) => {
    for (const entry of out.products) {
      const pick = byId.get(entry.id);
      if (!pick) continue;
      for (const idea of entry.ideas) {
        const problems = copyProblems(ideaText(idea), [pick], { bestSellers: pick.sold > 0 ? bestSellers : [] });
        if (problems.length) {
          written.held.push(`${idea.title}: ${problems.join(", ")}`);
          continue;
        }
        const brief = {
          kind: "product",
          source: "marketing",
          week: iso(plan.week),
          why: `${pick.title}: ${pick.reasons.join("; ")}.`,
          notes: [`Hook: ${idea.hook}`, `Shots:\n${idea.shots}`, `Caption: ${idea.caption}`, `Product page: ${pick.url}`].join("\n\n"),
          hook: idea.hook,
          shots: idea.shots,
          caption: idea.caption,
          product: { id: pick.id, title: pick.title, url: pick.url, price: pick.price, currency: pick.currency, ...(pick.imageUrl ? { imageUrl: pick.imageUrl } : {}) },
        };
        const [c] = await tx<{ id: string }[]>`
          insert into content (workspace_id, title, status, kind, lane, pillar, funnel_stage, angle, cta_type, source_refs, brief, created_by)
          values (${ws.id}, ${idea.title}, 'idea', 'reel', 'store', 'Store products', 'bofu', ${idea.hook}, 'link_in_bio',
                  ${jsonb(tx, [{ type: "product", id: pick.id, url: pick.url }])}, ${jsonb(tx, brief)}, 'agent:marketer')
          returning id`;
        written.contentIds.push(c!.id);
        written.ideas++;
      }
    }
  });

  const mailbox = ws.providers.mailbox;
  if (out.promo && marketingSettings(ws.config).promoEmail) {
    const problems = copyProblems(`${out.promo.subject}\n${out.promo.body}`, plan.picks, { bestSellers });
    if (problems.length) {
      written.promo = "held";
      written.held.push(`Promo email: ${problems.join(", ")}`);
    } else if (!mailbox) {
      written.promo = "no_inbox";
    } else {
      await mailbox.saveDraft({ to: mailbox.address(), subject: out.promo.subject, text: out.promo.body });
      written.promo = "drafted";
    }
  }

  const status = written.ideas || written.promo === "drafted" ? "written" : "failed";
  await ws.sql`
    update marketing_plans set status = ${status}, written = ${jsonb(ws.sql, written)},
           note = ${status === "failed" ? "nothing passed the checks" : null}, updated_at = now()
     where id = ${plan.id}`;

  if (marketingSettings(ws.config).notify) {
    await ws.sql`
      insert into messages (workspace_id, channel, direction, dedupe_key, ref, body, status)
      values (${ws.id}, ${ws.config.providers.notifier}, 'out', ${`marketing:plan:${plan.id}:${written.contentIds.length}`}, ${null},
              ${jsonb(ws.sql, { text: composePlanReport(plan.picks, written, mailbox?.address()), format: "markdown", priority: "normal" })}, 'queued')
      on conflict do nothing`;
  }
  return written;
}

/** The owner's note for the week. Plain words, the work not the wiring. */
export function composePlanReport(picks: readonly Pick[], w: Written, inbox?: string): string {
  const lines = [`**Marketing this week:** ${picks.map((p) => p.title).join(", ")}.`];
  for (const p of picks) lines.push(`- ${p.title}: ${p.reasons.join("; ")}`);
  lines.push(w.ideas ? `Added ${w.ideas} post idea${w.ideas === 1 ? "" : "s"} to Scripts.` : "No post ideas passed the checks this time.");
  if (w.promo === "drafted") lines.push(`Promo email saved in ${inbox ?? "your inbox"}'s Drafts, addressed to you. Read it, then send it to your customers from your store's email tool.`);
  if (w.promo === "held") lines.push("The promo email was held back: it promised something the store data doesn't show.");
  if (w.held.length) lines.push(`Held back: ${w.held.length} (${w.held.slice(0, 3).join("; ")}).`);
  return lines.join("\n");
}

export async function latestPlan(ws: WorkspaceContext): Promise<PlanRow | undefined> {
  const [row] = await ws.sql<PlanRow[]>`select * from marketing_plans where workspace_id = ${ws.id} order by week desc limit 1`;
  return row;
}
