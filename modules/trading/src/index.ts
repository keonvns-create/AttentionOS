import { fileURLToPath } from "node:url";
import { defineModule, moduleManifestSchema } from "@attentionos/core";
import manifestJson from "../module.json" with { type: "json" };
import { morningJob, placeJob, planJob } from "./jobs/index.ts";
import { tradingSettingsSchema } from "./settings.ts";
import { getTradingDeskTool } from "./tools/trading.ts";

export { atr, bestPlans, planFor, riskProblems, type Plan } from "./lib/plan.ts";
export { readDesk } from "./lib/desk.ts";
export { tradingSettings, tradingSettingsSchema, type TradingSettings } from "./settings.ts";

export default defineModule({
  manifest: moduleManifestSchema.parse(manifestJson),
  settingsSchema: tradingSettingsSchema,
  jobs: [planJob, placeJob, morningJob],
  tools: [getTradingDeskTool],
  migrationsDir: fileURLToPath(new URL("../migrations", import.meta.url)),
  skillsDir: fileURLToPath(new URL("../skills", import.meta.url)),
});
