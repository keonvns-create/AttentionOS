import { moduleSettings, type AttentionOSConfig } from "@attentionos/core";
import { z } from "zod";

/** Player stats read for each sport. Every market fetched costs one odds credit per game. */
export const DEFAULT_MARKETS: Record<string, string[]> = {
  basketball_nba: ["player_points", "player_rebounds", "player_assists", "player_threes", "player_points_rebounds_assists"],
  americanfootball_nfl: ["player_pass_yds", "player_rush_yds", "player_reception_yds", "player_receptions"],
  icehockey_nhl: ["player_points", "player_shots_on_goal", "player_total_saves"],
  basketball_ncaab: ["player_points", "player_rebounds", "player_assists"],
  americanfootball_ncaaf: ["player_pass_yds", "player_rush_yds", "player_reception_yds"],
};

/** `config.modules.sports.settings` in the workspace config. */
export const sportsSettingsSchema = z.object({
  /** Leagues to read, The Odds API sport keys. */
  sports: z.array(z.string().min(1).max(60)).min(1).max(8).default(["basketball_nba", "americanfootball_nfl", "icehockey_nhl"]),
  /** Stats per league (see DEFAULT_MARKETS). */
  markets: z.record(z.string(), z.array(z.string().min(1).max(60)).max(12)).default({}),
  /** Where the owner plays most. Sleeper prices each pick, so its picks come with a fair price to beat. */
  homeApp: z.string().min(1).max(40).default("sleeper"),
  /** Pick'em apps read from the odds data (Sleeper and Onyx aren't in it). */
  apps: z.array(z.string().min(1).max(40)).max(6).default(["prizepicks", "underdog", "pick6"]),
  /** Sportsbooks whose prices set the fair chance. Apps + books are asked together; up to 10 cost one credit. */
  books: z.array(z.string().min(1).max(40)).min(2).max(7).default(["draftkings", "fanduel", "betmgm", "williamhill_us", "espnbet", "fanatics"]),
  /** Prediction markets to compare with the books on who wins each game. */
  exchanges: z.array(z.string().min(1).max(40)).max(3).default(["polymarket_us", "kalshi"]),
  /** Fixed payouts by number of picks, per app. Check your app: these change. */
  payouts: z.record(z.string(), z.record(z.string(), z.number().positive())).default({
    prizepicks: { "2": 3, "3": 6, "4": 10, "5": 20, "6": 37.5 },
    underdog: { "2": 3, "3": 6, "4": 10, "5": 20 },
    pick6: { "2": 3, "3": 6, "4": 10, "5": 20 },
  }),
  /** A pick makes the board when the books give it at least this chance. */
  minProb: z.number().min(0.5).max(0.9).default(0.56),
  /** Books that must price both sides of a line before it counts. */
  minBooks: z.number().int().min(1).max(6).default(2),
  /** A prediction-market price is flagged when it's this much cheaper than the books' chance (0.03 = 3 points). */
  minMarketEdge: z.number().min(0.01).max(0.3).default(0.03),
  maxLegs: z.number().int().min(2).max(6).default(4),
  /** Picks from one game move together, so entries take at most this many from one game. */
  maxPerGame: z.number().int().min(1).max(3).default(1),
  /** Games starting within this many hours. */
  hoursAhead: z.number().int().min(3).max(48).default(20),
  /** Most odds credits one run may spend. It also spreads what's left over the rest of the month. */
  maxCreditsPerRun: z.number().int().min(1).max(2000).default(60),
  /** How many times a day the board is built (to spread credits). */
  runsPerDay: z.number().int().min(1).max(6).default(1),
  /** The owner's own weekly limit for entries, in dollars. 0 = none. */
  weeklyLimit: z.number().min(0).max(100_000).default(0),
  /** Picks listed in the daily note. */
  showPicks: z.number().int().min(1).max(25).default(8),
  notify: z.boolean().default(true),
});
export type SportsSettings = z.output<typeof sportsSettingsSchema>;

export function sportsSettings(config: AttentionOSConfig): SportsSettings {
  const parsed = sportsSettingsSchema.safeParse(moduleSettings(config, "sports").settings ?? {});
  return parsed.success ? parsed.data : sportsSettingsSchema.parse({});
}

export const marketsFor = (s: SportsSettings, sport: string): string[] => s.markets[sport] ?? DEFAULT_MARKETS[sport] ?? ["player_points"];

/** Plain names for stats and apps. */
export const MARKET_NAMES: Record<string, string> = {
  player_points: "points", player_rebounds: "rebounds", player_assists: "assists", player_threes: "3-pointers made",
  player_points_rebounds_assists: "pts + reb + ast", player_points_rebounds: "pts + reb", player_points_assists: "pts + ast", player_rebounds_assists: "reb + ast",
  player_blocks: "blocks", player_steals: "steals", player_turnovers: "turnovers",
  player_pass_yds: "passing yards", player_rush_yds: "rushing yards", player_reception_yds: "receiving yards", player_receptions: "receptions",
  player_pass_tds: "passing TDs", player_pass_completions: "completions", player_pass_attempts: "pass attempts",
  player_shots_on_goal: "shots on goal", player_total_saves: "saves", player_goals: "goals",
};
export const APP_NAMES: Record<string, string> = {
  prizepicks: "PrizePicks", underdog: "Underdog", pick6: "DraftKings Pick6", sleeper: "Sleeper", onyx: "Onyx",
  polymarket_us: "Polymarket", polymarket: "Polymarket", kalshi: "Kalshi", any: "any app",
};
export const SPORT_NAMES: Record<string, string> = {
  basketball_nba: "NBA", americanfootball_nfl: "NFL", icehockey_nhl: "NHL", basketball_ncaab: "College basketball", americanfootball_ncaaf: "College football",
};
export const marketName = (m: string) => MARKET_NAMES[m] ?? m.replace(/^player_/, "").replace(/_/g, " ");
export const appName = (a: string) => APP_NAMES[a] ?? a;
