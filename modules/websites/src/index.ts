import { fileURLToPath } from "node:url";
import { defineModule, moduleManifestSchema } from "@attentionos/core";
import manifestJson from "../module.json" with { type: "json" };
import { buildSiteJob, findJob, morningJob } from "./jobs/index.ts";
import { websitesSettingsSchema } from "./settings.ts";
import { listWebLeadsTool, updateWebLeadTool } from "./tools/websites.ts";

export { ownWebsite, pickLeads, categoriesForNight, slugFor, type Candidate } from "./lib/find.ts";
export { copyProblems } from "./lib/rules.ts";
export { renderSite, paletteFor, telHref, esc } from "./lib/site.ts";
export { composePitch, composeInvoice, type Invoice } from "./lib/pitch.ts";
export { buildSitePrompt } from "./lib/prompt.ts";
export { siteCopySchema, type SiteCopy } from "./lib/schema.ts";
export { loadLead, listLeads, siteLink, morningNote, type LeadRow, type LeadStatus } from "./lib/desk.ts";
export { websitesSettings, websitesSettingsSchema, DEFAULT_PITCH, type WebsitesSettings } from "./settings.ts";

export default defineModule({
  manifest: moduleManifestSchema.parse(manifestJson),
  settingsSchema: websitesSettingsSchema,
  jobs: [findJob, buildSiteJob, morningJob],
  tools: [listWebLeadsTool, updateWebLeadTool],
  migrationsDir: fileURLToPath(new URL("../migrations", import.meta.url)),
  skillsDir: fileURLToPath(new URL("../skills", import.meta.url)),
});
