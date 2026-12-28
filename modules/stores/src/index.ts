import { fileURLToPath } from "node:url";
import { defineModule, moduleManifestSchema } from "@attentionos/core";
import manifestJson from "../module.json" with { type: "json" };
import { dailyCheckJob } from "./jobs/daily-check.ts";
import { storesSettingsSchema } from "./settings.ts";
import { getStoreSummaryTool, listStoreOrdersTool } from "./tools/stores.ts";

export { summarize, composeReport, type StoreSummary } from "./lib/summary.ts";
export { checkStore, latestSnapshot } from "./lib/check.ts";
export { storesSettings, storesSettingsSchema, type StoresSettings } from "./settings.ts";

export default defineModule({
  manifest: moduleManifestSchema.parse(manifestJson),
  settingsSchema: storesSettingsSchema,
  jobs: [dailyCheckJob],
  tools: [getStoreSummaryTool, listStoreOrdersTool],
  migrationsDir: fileURLToPath(new URL("../migrations", import.meta.url)),
  skillsDir: fileURLToPath(new URL("../skills", import.meta.url)),
});
