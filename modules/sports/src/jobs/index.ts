import { z } from "zod";
import { defineNativeJob } from "@attentionos/core";
import { buildBoard } from "../lib/board.ts";

export const buildBoardJob = defineNativeJob({
  id: "sports.build-board",
  kind: "native",
  agent: "sports_analyst",
  description: "Reads today's player lines from the pick'em apps and sportsbooks, finds the best picks and entries, checks prediction-market prices and grades yesterday's picks. Code only; never places anything.",
  input: z.object({}),
  timeoutMs: 10 * 60_000,
  async run(ctx) {
    const b = await buildBoard(ctx.ws);
    if (!b.games) await ctx.progress(b.note ?? "No games today");
    else
      await ctx.progress(
        `Read ${b.games} game${b.games === 1 ? "" : "s"}: ${b.picks.length} strong pick${b.picks.length === 1 ? "" : "s"}` +
          (b.markets.length ? `, ${b.markets.length} cheap prediction-market price${b.markets.length === 1 ? "" : "s"}` : "") +
          (b.creditsLeft !== undefined ? ` (${b.creditsLeft} odds credits left)` : ""),
      );
    return { day: b.day, games: b.games, picks: b.picks.length, markets: b.markets.length, creditsUsed: b.creditsUsed, ...(b.note ? { note: b.note } : {}) };
  },
});
