import { fileURLToPath } from "node:url";
import { defineModule, moduleManifestSchema } from "@attentionos/core";
import manifestJson from "../module.json" with { type: "json" };
import { buildBoardJob } from "./jobs/index.ts";
import { sportsSettingsSchema } from "./settings.ts";
import { checkPickTool, getSportsBoardTool, logEntryTool, scorecardTool, settleEntryTool } from "./tools/sports.ts";

export * from "./lib/math.ts";
export { composeBoardNote, creditCap, daysLeftInMonth, localDay, pickLabel, type Board } from "./lib/board.ts";
export { statToMarket } from "./tools/sports.ts";
export { sportsSettings, sportsSettingsSchema, type SportsSettings } from "./settings.ts";

export default defineModule({
  manifest: moduleManifestSchema.parse(manifestJson),
  settingsSchema: sportsSettingsSchema,
  jobs: [buildBoardJob],
  tools: [getSportsBoardTool, checkPickTool, logEntryTool, settleEntryTool, scorecardTool],
  migrationsDir: fileURLToPath(new URL("../migrations", import.meta.url)),
  skillsDir: fileURLToPath(new URL("../skills", import.meta.url)),
});
