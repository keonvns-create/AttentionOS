import { compact, defineTool } from "@attentionos/core";
import { z } from "zod";
import { LeadError, listLeads, siteLink, updateLead, type LeadRow } from "../lib/desk.ts";
import { websitesSettings } from "../settings.ts";

const show = (l: LeadRow, base: Parameters<typeof siteLink>[0], domain?: string) =>
  compact({
    id: l.id, name: l.name, kind: l.search, phone: l.phone ?? undefined, rating: l.rating === null ? undefined : Number(l.rating),
    reviews: l.review_count ?? undefined, why: l.why, status: l.status.replace("_", " "), site: siteLink(base, l.slug, domain) ?? undefined,
    preview: l.slug ? `/api/websites/${l.slug}` : undefined, pitch: l.pitch ?? undefined, invoice: l.invoice ? `${l.invoice.number}, $${l.invoice.amount}, due ${l.invoice.due}` : undefined,
    note: l.note ?? undefined,
  });

export const listWebLeadsTool = defineTool({
  name: "websites_list_leads",
  description:
    "The website desk's businesses: found on map listings with no website, the site built for each, the drafted pitch text and invoice, and where each stands. Read only.",
  input: z.object({
    status: z.enum(["open", "all", "found", "built", "held", "pitch_ready", "texted", "said_yes", "invoiced", "paid", "passed", "not_interested"]).default("open"),
    limit: z.number().int().min(1).max(100).default(25),
  }),
  annotations: { readOnly: true, idempotent: true, openWorld: false },
  async handler({ ws }, input) {
    const s = websitesSettings(ws.config);
    const leads = await listLeads(ws, { status: input.status, limit: input.limit });
    if (!leads.length) return { leads: [], note: s.area ? "Nothing here yet. The desk searches every night." : "Set the area to search in Settings → Websites first." };
    return { leads: leads.map((l) => show(l, s, ws.secret("SITES_DOMAIN"))), price: s.price };
  },
});

export const updateWebLeadTool = defineTool({
  name: "websites_update_lead",
  description:
    "Records what happened with a business after the owner acted: texted (only after he approved the text), said_yes (drafts the invoice and puts it in Approvals), invoiced (only after he approved the invoice), paid, passed or not_interested. Sends nothing and bills no one.",
  input: z.object({
    lead: z.string().min(1).max(100).describe("The business's id or site name (slug)"),
    status: z.enum(["texted", "said_yes", "invoiced", "paid", "passed", "not_interested"]),
    note: z.string().max(500).optional(),
  }),
  annotations: { readOnly: false, idempotent: false, openWorld: false },
  async handler({ ws }, input) {
    try {
      const r = await updateLead(ws, input.lead, input.status, input.note ? { note: input.note } : {});
      return compact({ lead: show(r.lead, websitesSettings(ws.config), ws.secret("SITES_DOMAIN")), approval: r.approval, note: r.approval ? `The invoice is in Approvals as ${r.approval}. After your yes, send it yourself.` : undefined });
    } catch (err) {
      if (err instanceof LeadError) return { error: err.message };
      throw err;
    }
  },
});
