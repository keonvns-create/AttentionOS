import { fileURLToPath } from "node:url";
import { defineModule, moduleManifestSchema } from "@attentionos/core";
import manifestJson from "../module.json" with { type: "json" };
import { weeklyPlanJob, writePlanJob } from "./jobs/index.ts";
import { marketingSettingsSchema } from "./settings.ts";
import { getMarketingPlanTool } from "./tools/marketing.ts";

export { pickProducts, cannotMarket, unitsSold, type Pick } from "./lib/pick.ts";
export { copyProblems } from "./lib/rules.ts";
export { buildPlanPrompt } from "./lib/prompt.ts";
export { composePlanReport, weekOf } from "./lib/plan.ts";
export { marketingSettings, marketingSettingsSchema, type MarketingSettings } from "./settings.ts";

export default defineModule({
  manifest: moduleManifestSchema.parse(manifestJson),
  settingsSchema: marketingSettingsSchema,
  jobs: [weeklyPlanJob, writePlanJob],
  tools: [getMarketingPlanTool],
  migrationsDir: fileURLToPath(new URL("../migrations", import.meta.url)),
  skillsDir: fileURLToPath(new URL("../skills", import.meta.url)),
});
