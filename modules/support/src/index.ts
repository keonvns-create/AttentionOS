import { fileURLToPath } from "node:url";
import { defineModule, moduleManifestSchema } from "@attentionos/core";
import manifestJson from "../module.json" with { type: "json" };
import { checkInboxJob, draftRepliesJob } from "./jobs/index.ts";
import { supportSettingsSchema } from "./settings.ts";
import { listTicketsTool } from "./tools/tickets.ts";

export { skipReason, orderNumbers, orderFacts, draftProblems } from "./lib/rules.ts";
export { buildDraftPrompt } from "./lib/prompt.ts";
export { supportSettings, supportSettingsSchema, type SupportSettings } from "./settings.ts";

export default defineModule({
  manifest: moduleManifestSchema.parse(manifestJson),
  settingsSchema: supportSettingsSchema,
  jobs: [checkInboxJob, draftRepliesJob],
  tools: [listTicketsTool],
  migrationsDir: fileURLToPath(new URL("../migrations", import.meta.url)),
  skillsDir: fileURLToPath(new URL("../skills", import.meta.url)),
});
