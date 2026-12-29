import { compact, defineTool, jsonb } from "@attentionos/core";
import { z } from "zod";
import { latestBoard, localDay, pickLabel, weekSpend } from "../lib/board.ts";
import { judgePick, pct } from "../lib/math.ts";
import { appName, marketName, sportsSettings } from "../settings.ts";

/** Plain words for a stat → the market key the board uses. */
const STAT_WORDS: [RegExp, string][] = [
  [/(pts|points?)\s*\+\s*(reb|rebounds?)\s*\+\s*(ast|assists?)|\bpra\b/i, "player_points_rebounds_assists"],
  [/(reb|rebounds?)\s*\+\s*(ast|assists?)/i, "player_rebounds_assists"],
  [/(pts|points?)\s*\+\s*(reb|rebounds?)/i, "player_points_rebounds"],
  [/(pts|points?)\s*\+\s*(ast|assists?)/i, "player_points_assists"],
  [/three|3[- ]?p|3s\b/i, "player_threes"],
  [/rebound|\breb/i, "player_rebounds"],
  [/assist|\bast/i, "player_assists"],
  [/shots? on goal|\bsog\b|\bshots?\b/i, "player_shots_on_goal"],
  [/saves?/i, "player_total_saves"],
  [/pass(ing)? ?y(ar)?ds|pass yds/i, "player_pass_yds"],
  [/rush(ing)? ?y(ar)?ds|rush yds/i, "player_rush_yds"],
  [/rec(eiving)? ?y(ar)?ds|rec yds/i, "player_reception_yds"],
  [/receptions?|catches/i, "player_receptions"],
  [/points?|\bpts\b/i, "player_points"],
];
export function statToMarket(stat: string | undefined): string | undefined {
  if (!stat) return undefined;
  if (/^player_[a-z_]+$/.test(stat)) return stat;
  return STAT_WORDS.find(([re]) => re.test(stat))?.[1];
}

export const getSportsBoardTool = defineTool({
  name: "sports_get_board",
  description:
    "Today's sports board: the player picks the sportsbooks think hit most (with a fair price to beat on Sleeper), the best entries per app, and prediction-market prices cheaper than the books. Read only; it never places anything.",
  input: z.object({ limit: z.number().int().min(1).max(30).default(10) }),
  annotations: { readOnly: true, idempotent: true, openWorld: false },
  async handler({ ws }, input) {
    const b = await latestBoard(ws);
    if (!b) return { board: null, note: "No board yet. It's built every afternoon, or now from the Sports Analyst's page." };
    const home = appName(sportsSettings(ws.config).homeApp);
    return compact({
      day: b.day,
      today: b.day === localDay(ws.now(), ws.config.workspace.timezone),
      builtAt: b.builtAt,
      games: b.games,
      picks: b.picks.slice(0, input.limit).map((p) => compact({ pick: pickLabel(p), chance: pct(p.prob), books: p.books, [`fairPrice${home}`]: p.fairPrice, alsoOn: p.apps.map(appName), game: p.matchup, startsAt: p.startsAt })),
      entries: b.entries.map((e) => compact({ app: appName(e.app), legs: e.legs.map(pickLabel), chance: pct(e.prob), pays: e.payout, worthItAtOrAbove: `${e.minPayout.toFixed(1)}x`, worth: e.worth })),
      predictionMarkets: b.markets.map((m) => ({ team: m.team, where: appName(m.book), price: `${Math.round(m.price * 100)}¢`, booksSay: pct(m.fair), game: m.matchup })),
      creditsLeft: b.creditsLeft,
      note: b.note,
    });
  },
});

export const checkPickTool = defineTool({
  name: "sports_check_pick",
  description:
    "Says whether a pick the owner is looking at is good, okay or bad, by comparing the sportsbooks' fair chance with what the pick's price needs. Give the player, the stat (\"rebounds\", \"pts+reb+ast\"), the line and over/under, and the price if the app shows one (Sleeper odds like -164, or a multiplier like 1.8). Uses today's board.",
  input: z.object({
    player: z.string().min(2).max(80),
    stat: z.string().max(60).optional(),
    line: z.number().min(0).max(1000).optional(),
    side: z.enum(["over", "under"]),
    odds: z.number().min(-10000).max(10000).optional().describe("American odds the app shows, e.g. -164 or +120"),
    multiplier: z.number().min(1.01).max(100).optional().describe("A payout multiplier for this pick, e.g. 1.8"),
    app: z.string().max(40).optional(),
  }),
  annotations: { readOnly: true, idempotent: true, openWorld: false },
  async handler({ ws }, input) {
    const b = await latestBoard(ws);
    if (!b || !b.lines.length) return { verdict: "unknown", note: "There's no board with lines yet today. Build it first from the Sports Analyst's page." };
    const s = sportsSettings(ws.config);
    const market = statToMarket(input.stat);
    const payout2 = input.app ? s.payouts[input.app.toLowerCase()]?.["2"] : undefined;
    const v = judgePick(b.lines, {
      player: input.player, side: input.side,
      ...(market ? { market } : {}), ...(input.line !== undefined ? { line: input.line } : {}),
      ...(input.odds !== undefined ? { odds: input.odds } : {}), ...(input.multiplier !== undefined ? { multiplier: input.multiplier } : {}),
      ...(payout2 ? { payout2 } : {}),
    });
    return compact({ verdict: v.verdict, chance: v.prob !== undefined ? pct(v.prob) : undefined, needs: pct(v.needed), booksLine: v.line, books: v.books, fairPrice: v.fairPrice, stat: market ? marketName(market) : undefined, note: v.note, boardDay: b.day });
  },
});

export const logEntryTool = defineTool({
  name: "sports_log_entry",
  description: "Records an entry the owner already placed himself (app, amount, picks), for his weekly spending total and scorecard. It places nothing.",
  input: z.object({
    app: z.string().min(2).max(40),
    amount: z.number().min(0).max(100_000),
    picks: z.array(z.string().min(2).max(160)).max(12).default([]),
    note: z.string().max(300).optional(),
  }),
  annotations: { readOnly: false, idempotent: false, openWorld: false },
  async handler({ ws }, input) {
    const [row] = await ws.sql<{ id: string }[]>`
      insert into sports_entries (workspace_id, app, amount, legs, note)
      values (${ws.id}, ${input.app.toLowerCase()}, ${input.amount}, ${jsonb(ws.sql, input.picks)}, ${input.note ?? null}) returning id`;
    const week = await weekSpend(ws);
    const limit = sportsSettings(ws.config).weeklyLimit;
    return compact({ id: row!.id, weekPlayed: week.spent, weeklyLimit: limit || undefined, overLimit: limit ? week.spent > limit : undefined });
  },
});

export const settleEntryTool = defineTool({
  name: "sports_settle_entry",
  description: "Marks a logged entry won, lost or void, with what it paid back. Only changes the owner's own record.",
  input: z.object({ id: z.string().uuid(), result: z.enum(["won", "lost", "void"]), payout: z.number().min(0).max(1_000_000).optional() }),
  annotations: { readOnly: false, idempotent: true, openWorld: false },
  async handler({ ws }, input) {
    const rows = await ws.sql<{ id: string }[]>`
      update sports_entries set result = ${input.result}, payout = ${input.result === "won" ? input.payout ?? null : input.result === "void" ? input.payout ?? null : 0}
       where workspace_id = ${ws.id} and id = ${input.id} returning id`;
    return rows.length ? { updated: true } : { updated: false, note: "No entry with that id." };
  },
});

export const scorecardTool = defineTool({
  name: "sports_get_scorecard",
  description: "How the desk's picks have done and what the owner has played and won this week. Read only.",
  input: z.object({ days: z.number().int().min(1).max(120).default(30) }),
  annotations: { readOnly: true, idempotent: true, openWorld: false },
  async handler({ ws }, input) {
    const since = new Date(ws.now().getTime() - input.days * 86_400_000).toISOString();
    const rows = await ws.sql<{ kind: string; result: string; n: string }[]>`
      select kind, result, count(*) as n from sports_picks where workspace_id = ${ws.id} and starts_at >= ${since} group by kind, result`;
    const tally = (kind: string) => Object.fromEntries(rows.filter((r) => r.kind === kind).map((r) => [r.result, Number(r.n)]));
    const week = await weekSpend(ws);
    return compact({
      gamePicks: tally("game"),
      playerPicks: tally("player"),
      playerPicksNote: "Player picks are listed but not graded yet: that needs a player stats source.",
      thisWeek: { played: week.spent, back: week.won, entries: week.entries, stillOpen: week.open },
      weeklyLimit: sportsSettings(ws.config).weeklyLimit || undefined,
    });
  },
});
