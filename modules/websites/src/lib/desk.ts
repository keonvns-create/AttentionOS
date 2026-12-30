import { enqueueRun, listApprovals, requestApproval } from "@attentionos/db";
import { jsonb, type PlaceListing, type WorkspaceContext } from "@attentionos/core";
import { websitesSettings, type WebsitesSettings } from "../settings.ts";
import { categoriesForNight, pickLeads, slugFor } from "./find.ts";
import { composeInvoice, composePitch, type Invoice } from "./pitch.ts";
import { buildSitePrompt } from "./prompt.ts";
import { copyProblems } from "./rules.ts";
import type { SiteCopy } from "./schema.ts";
import { renderSite } from "./site.ts";

export const BUILD_JOB = "websites.build-site";
export const AGENT = "web_builder";

export const LEAD_STATUSES = ["found", "built", "held", "pitch_ready", "texted", "said_yes", "invoiced", "paid", "passed", "not_interested"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export type LeadRow = {
  id: string;
  place_id: string;
  name: string;
  search: string;
  category: string | null;
  phone: string | null;
  address: string | null;
  maps_url: string | null;
  rating: string | number | null;
  review_count: number | null;
  why: string;
  listing: PlaceListing;
  status: LeadStatus;
  slug: string | null;
  copy: SiteCopy | null;
  site_html: string | null;
  pitch: string | null;
  invoice: Invoice | null;
  invoice_no: number | null;
  note: string | null;
  found_at: Date;
  built_at: Date | null;
  updated_at: Date;
};

export function localDay(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The public address of a built site, when the owner has set where sites go live. */
export function siteLink(s: Pick<WebsitesSettings, "siteBaseUrl">, slug: string | null, domain?: string): string | null {
  const own = domain?.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const base = (s.siteBaseUrl.trim() || (own ? `https://${own}` : "")).replace(/\/+$/, "");
  return base && slug ? `${base}/${slug}` : null;
}

export type NightResult = { day: string; searched: string[]; listings: number; found: number; queued: number; skipped?: "no_area" | "no_places" };

/** Searches tonight's kinds of business, keeps the ones with no website and queues a site for each. Code only. */
export async function findTonight(ws: WorkspaceContext, opts: { runId?: string | null } = {}): Promise<NightResult> {
  const s = websitesSettings(ws.config);
  const day = localDay(ws.now(), ws.config.workspace.timezone);
  if (!ws.providers.places) return { day, searched: [], listings: 0, found: 0, queued: 0, skipped: "no_places" };
  if (!s.area.trim()) return { day, searched: [], listings: 0, found: 0, queued: 0, skipped: "no_area" };

  const searched = categoriesForNight(s.categories, s.searchesPerNight, day);
  const found: { search: string; listings: PlaceListing[] }[] = [];
  for (const cat of searched) found.push({ search: cat, listings: await ws.providers.places.search(`${cat} in ${s.area.trim()}`, { limit: 40 }) });
  const ids = found.flatMap((f) => f.listings.map((l) => l.id));
  const known = new Set(
    ids.length ? (await ws.sql<{ place_id: string }[]>`select place_id from web_leads where workspace_id = ${ws.id} and place_id in ${ws.sql(ids)}`).map((r) => r.place_id) : [],
  );
  const picks = pickLeads(found, { minReviews: s.minReviews, minRating: s.minRating, known, limit: s.sitesPerNight });

  let queued = 0;
  for (const c of picks) {
    const l = c.listing;
    const [row] = await ws.sql<{ id: string }[]>`
      insert into web_leads (workspace_id, place_id, name, search, category, phone, address, maps_url, rating, review_count, why, listing)
      values (${ws.id}, ${l.id}, ${l.name}, ${c.search}, ${l.category ?? null}, ${l.phone ?? null}, ${l.address ?? null}, ${l.mapsUrl ?? null},
              ${l.rating ?? null}, ${l.reviewCount ?? null}, ${c.why}, ${jsonb(ws.sql, l)})
      on conflict (workspace_id, place_id) do nothing
      returning id`;
    if (!row) continue;
    const { deduped } = await enqueueRun(ws.sql, {
      workspaceId: ws.id, jobId: BUILD_JOB, agent: AGENT, trigger: "handoff", input: { leadId: row.id },
      dedupeKey: `websites-build:${row.id}`, ...(opts.runId ? { parentRunId: opts.runId } : {}),
    });
    if (!deduped) queued++;
  }
  return { day, searched, listings: found.reduce((n, f) => n + f.listings.length, 0), found: picks.length, queued };
}

export async function loadLead(ws: WorkspaceContext, idOrSlug: string): Promise<LeadRow | undefined> {
  const byId = /^[0-9a-f-]{36}$/i.test(idOrSlug);
  const [row] = await ws.sql<LeadRow[]>`
    select * from web_leads where workspace_id = ${ws.id} and ${byId ? ws.sql`id = ${idOrSlug}` : ws.sql`slug = ${idOrSlug.toLowerCase()}`}`;
  return row;
}

/** The writer's prompt for one business. */
export async function sitePrompt(ws: WorkspaceContext, leadId: string): Promise<string> {
  const lead = await loadLead(ws, leadId);
  if (!lead) throw new Error(`No business ${leadId} on the website desk.`);
  return buildSitePrompt(lead.listing, lead.search, websitesSettings(ws.config).area);
}

export type BuildResult = { name: string; status: LeadStatus; problems: string[]; link: string | null; approval?: string };

/**
 * Checks the writer's words, builds the page in code and, when sites have a public address, drafts the pitch text
 * and puts it in Approvals. Nothing is texted: after the owner's yes he sends it from his phone.
 */
export async function applySite(ws: WorkspaceContext, leadId: string, copy: SiteCopy, opts: { runId?: string | null } = {}): Promise<BuildResult> {
  const s = websitesSettings(ws.config);
  const lead = await loadLead(ws, leadId);
  if (!lead) throw new Error(`No business ${leadId} on the website desk.`);
  const problems = copyProblems(copy);
  if (problems.length) {
    await ws.sql`
      update web_leads set status = 'held', copy = ${jsonb(ws.sql, copy)}, note = ${`Site held back: ${problems.join("; ")}`}, updated_at = now()
       where id = ${lead.id} and workspace_id = ${ws.id}`;
    return { name: lead.name, status: "held", problems, link: null };
  }

  const taken = new Set((await ws.sql<{ slug: string }[]>`select slug from web_leads where workspace_id = ${ws.id} and slug is not null and id <> ${lead.id}`).map((r) => r.slug));
  const slug = lead.slug ?? slugFor(lead.name, s.area, taken);
  const year = Number(localDay(ws.now(), ws.config.workspace.timezone).slice(0, 4));
  const html = renderSite(copy, lead.listing, { kind: lead.search, area: s.area, year, ...(s.yourBusiness.trim() ? { madeBy: s.yourBusiness.trim() } : {}) });
  const link = siteLink(s, slug, ws.secret("SITES_DOMAIN"));
  const pitch = link ? composePitch(s, lead.name, link) : null;
  const status: LeadStatus = pitch ? "pitch_ready" : "built";
  await ws.sql`
    update web_leads set status = ${status}, slug = ${slug}, copy = ${jsonb(ws.sql, copy)}, site_html = ${html}, pitch = ${pitch},
           note = ${pitch ? null : "Built. The pitch is drafted once sites have a public web address (Settings → Websites)."},
           built_at = now(), updated_at = now()
     where id = ${lead.id} and workspace_id = ${ws.id}`;
  if (!pitch) return { name: lead.name, status, problems: [], link };

  const { approval } = await requestApproval(ws.sql, ws.id, {
    kind: "other", subjectType: "web_pitch", subjectId: lead.id, agent: AGENT, runId: opts.runId ?? null,
    summary: `Text ${lead.name} their new website ($${s.price.toLocaleString("en-US")})`,
    preview: {
      to: lead.name, phone: lead.phone, text: pitch, site: link, preview: `/api/websites/${slug}`,
      found: `${lead.search}: ${lead.rating ?? "?"}★ from ${lead.review_count ?? 0} reviews. ${lead.why}.`,
      howToSend: "After your yes, send this text yourself from your phone. Nothing is sent for you.",
    },
  });
  return { name: lead.name, status, problems: [], link, approval: approval.ref };
}

export class LeadError extends Error {}

/** Whether the owner said yes to this lead's pitch or invoice in Approvals. */
async function approved(ws: WorkspaceContext, leadId: string, subjectType: "web_pitch" | "web_invoice"): Promise<boolean> {
  const [row] = await ws.sql<{ n: number }[]>`
    select count(*)::int as n from approvals
     where workspace_id = ${ws.id} and subject_type = ${subjectType} and subject_id = ${leadId} and status = 'approved'`;
  return (row?.n ?? 0) > 0;
}

/**
 * Moves a business along: texted → said yes (drafts the invoice for the owner's yes) → invoiced → paid, or passed /
 * not interested. Code holds the gates: no "texted" before the pitch was approved, no "invoiced" before the invoice was.
 */
export async function updateLead(
  ws: WorkspaceContext,
  idOrSlug: string,
  to: "texted" | "said_yes" | "invoiced" | "paid" | "passed" | "not_interested",
  opts: { note?: string; runId?: string | null } = {},
): Promise<{ lead: LeadRow; approval?: string }> {
  const s = websitesSettings(ws.config);
  const lead = await loadLead(ws, idOrSlug);
  if (!lead) throw new LeadError(`No business called ${idOrSlug} on the website desk.`);
  if (to === "texted" && !(await approved(ws, lead.id, "web_pitch")))
    throw new LeadError(`The text to ${lead.name} isn't approved yet. Approve it in Studio → Approvals first.`);
  if (to === "invoiced" && !(await approved(ws, lead.id, "web_invoice")))
    throw new LeadError(`The invoice for ${lead.name} isn't approved yet. Approve it in Studio → Approvals first.`);
  if (to === "said_yes" && !["texted", "pitch_ready", "built", "said_yes"].includes(lead.status))
    throw new LeadError(`${lead.name} is ${lead.status.replace("_", " ")}; only a business you texted can say yes.`);
  if (to === "paid" && !["invoiced", "said_yes"].includes(lead.status)) throw new LeadError(`${lead.name} hasn't been invoiced yet.`);

  let approvalRef: string | undefined;
  if (to === "said_yes") {
    const today = localDay(ws.now(), ws.config.workspace.timezone);
    const result = await ws.sql.begin(async (tx) => {
      const [cur] = await tx<{ invoice_no: number | null }[]>`select invoice_no from web_leads where id = ${lead.id} for update`;
      let no = cur?.invoice_no ?? null;
      if (no === null) {
        const [m] = await tx<{ n: number }[]>`select coalesce(max(invoice_no), 0)::int + 1 as n from web_leads where workspace_id = ${ws.id}`;
        no = m!.n;
      }
      const invoice = composeInvoice(s, { name: lead.name, phone: lead.phone, link: siteLink(s, lead.slug, ws.secret("SITES_DOMAIN")) }, `WEB-${String(no).padStart(4, "0")}`, today);
      await tx`
        update web_leads set status = 'said_yes', invoice_no = ${no}, invoice = ${tx.json(invoice as never)},
               note = ${opts.note ?? null}, updated_at = now()
         where id = ${lead.id}`;
      return invoice;
    });
    const { approval } = await requestApproval(ws.sql, ws.id, {
      kind: "other", subjectType: "web_invoice", subjectId: lead.id, agent: AGENT, runId: opts.runId ?? null,
      summary: `Invoice ${lead.name} $${result.amount.toLocaleString("en-US")} for their website (${result.number})`,
      preview: { ...result, howToSend: "After your yes, send this invoice yourself. Nothing is sent or billed for you." },
    });
    approvalRef = approval.ref;
  } else {
    await ws.sql`
      update web_leads set status = ${to}, note = ${opts.note ?? lead.note}, updated_at = now() where id = ${lead.id} and workspace_id = ${ws.id}`;
  }
  const fresh = (await loadLead(ws, lead.id))!;
  return { lead: fresh, ...(approvalRef ? { approval: approvalRef } : {}) };
}

export async function listLeads(ws: WorkspaceContext, opts: { status?: LeadStatus | "open" | "all"; limit?: number } = {}): Promise<LeadRow[]> {
  const status = opts.status ?? "open";
  const limit = Math.min(Math.max(opts.limit ?? 25, 1), 100);
  const where =
    status === "all" ? ws.sql`` : status === "open" ? ws.sql`and status not in ('paid', 'passed', 'not_interested')` : ws.sql`and status = ${status}`;
  return ws.sql<LeadRow[]>`
    select * from web_leads where workspace_id = ${ws.id} ${where} order by found_at desc limit ${limit}`;
}

/** The owner's morning note: what was built overnight and what waits for a yes. Empty when there's nothing new. */
export async function morningNote(ws: WorkspaceContext): Promise<string> {
  const s = websitesSettings(ws.config);
  const built = await ws.sql<LeadRow[]>`
    select * from web_leads where workspace_id = ${ws.id} and built_at > now() - interval '20 hours' order by built_at`;
  const waiting = (await listApprovals(ws.sql, ws.id, { status: "pending", limit: 100 })).filter((a) => a.subject_type === "web_pitch" || a.subject_type === "web_invoice");
  if (!built.length && !waiting.length) return "";
  const lines = [`*Website desk*`];
  if (built.length) {
    lines.push(`Built ${built.length} site${built.length === 1 ? "" : "s"} overnight:`);
    for (const l of built) lines.push(`• ${l.name} (${l.search})${l.status === "held" ? ": held back, needs a look" : ""}`);
  }
  if (waiting.length) lines.push(`${waiting.length} text${waiting.length === 1 ? "" : "s"} and invoice${waiting.length === 1 ? "" : "s"} wait for your yes in Studio → Approvals. You send each one yourself.`);
  if (built.length && !s.siteBaseUrl.trim() && !ws.secret("SITES_DOMAIN")?.trim()) lines.push("Pitches start once sites have a public web address (Settings → Websites).");
  return lines.join("\n");
}

export async function sendMorningNote(ws: WorkspaceContext): Promise<boolean> {
  if (!websitesSettings(ws.config).notify) return false;
  const text = await morningNote(ws);
  if (!text) return false;
  const day = localDay(ws.now(), ws.config.workspace.timezone);
  await ws.sql`
    insert into messages (workspace_id, channel, direction, dedupe_key, ref, body, status)
    values (${ws.id}, ${ws.config.providers.notifier}, 'out', ${`websites:morning:${day}`}, ${null},
            ${jsonb(ws.sql, { text, format: "markdown", priority: "normal" })}, 'queued')
    on conflict do nothing`;
  return true;
}
