import { fileURLToPath } from "node:url";
import { defineModule, moduleManifestSchema } from "@attentionos/core";
import manifestJson from "../module.json" with { type: "json" };
import { applyTrashJob, morningSortJob, sortJob } from "./jobs/index.ts";
import { emailSettingsSchema } from "./settings.ts";
import { getEmailSortTool } from "./tools/email.ts";

export { mustKeep, redact, settleBucket } from "./lib/rules.ts";
export { buildSortPrompt } from "./lib/prompt.ts";
export { sortOutputSchema, type SortOutput, type Bucket } from "./lib/schema.ts";
export { latestSort, morningNote } from "./lib/desk.ts";
export { emailSettings, emailSettingsSchema, type EmailSettings } from "./settings.ts";

export default defineModule({
  manifest: moduleManifestSchema.parse(manifestJson),
  settingsSchema: emailSettingsSchema,
  jobs: [morningSortJob, sortJob, applyTrashJob],
  tools: [getEmailSortTool],
  migrationsDir: fileURLToPath(new URL("../migrations", import.meta.url)),
  skillsDir: fileURLToPath(new URL("../skills", import.meta.url)),
});
