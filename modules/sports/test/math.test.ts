import { describe, expect, it } from "vitest";
import type { GameLine, PropLine, SportsEvent } from "@attentionos/core";
import {
  bestEntries, breakEven, consensus, fair, findPicks, fromAmerican, homeEntries, judgePick, marketEdges, neededChance, toAmerican,
} from "../src/lib/math.ts";
import { composeBoardNote, creditCap, daysLeftInMonth, localDay, type Board } from "../src/lib/board.ts";
import { statToMarket } from "../src/tools/sports.ts";

const ev = (id: string, startsAt = "2026-12-30T03:00:00Z"): SportsEvent => ({ id, sport: "basketball_nba", startsAt, home: `Home ${id}`, away: `Away ${id}` });
const events = new Map(["e1", "e2", "e3"].map((id) => [id, ev(id)]));
const sharp = new Set(["fanduel", "draftkings", "betmgm"]);
const pair = (eventId: string, book: string, player: string, line: number, over: number, under: number, market = "player_points"): PropLine[] => [
  { eventId, book, market, player, side: "over", line, price: over },
  { eventId, book, market, player, side: "under", line, price: under },
];

describe("odds math", () => {
  it("takes the book's cut out of a two-way price", () => {
    expect(fair(1.91, 1.91)).toBeCloseTo(0.5, 5);
    expect(fair(1.5, 2.6)).toBeCloseTo(0.634, 3);
  });
  it("converts chances and American odds both ways", () => {
    expect(toAmerican(0.62)).toBe(-163);
    expect(toAmerican(0.4)).toBe(150);
    expect(fromAmerican(-164)).toBeCloseTo(0.621, 3);
    expect(fromAmerican(150)).toBeCloseTo(0.4, 5);
  });
  it("knows what an entry needs per pick", () => {
    expect(breakEven(3, 2)).toBeCloseTo(0.577, 3);
    expect(breakEven(6, 3)).toBeCloseTo(0.55, 3);
    expect(neededChance({ odds: -164 }).needed).toBeCloseTo(0.621, 3);
    expect(neededChance({ multiplier: 1.8 }).needed).toBeCloseTo(0.556, 3);
    expect(neededChance({}).how).toBe("in a 2-pick entry paying 3x");
  });
});

describe("finding picks", () => {
  const lines: PropLine[] = [
    ...pair("e1", "fanduel", "Demo Player A", 24.5, 1.6, 2.4),
    ...pair("e1", "draftkings", "Demo Player A", 24.5, 1.62, 2.35),
    ...pair("e1", "betmgm", "Demo Player A", 25.5, 1.9, 1.9),
    { eventId: "e1", book: "prizepicks", market: "player_points", player: "Demo Player A", side: "over", line: 24.5, price: 1.83 },
    ...pair("e2", "fanduel", "Démo Player B", 8.5, 2.5, 1.55, "player_rebounds"),
    ...pair("e2", "draftkings", "Demo Player B", 8.5, 2.45, 1.57, "player_rebounds"),
    { eventId: "e2", book: "underdog", market: "player_rebounds", player: "Demo Player B", side: "under", line: 8.5, price: 1.8 },
    ...pair("e3", "fanduel", "Demo Player C", 3.5, 1.91, 1.91, "player_assists"),
    { eventId: "e3", book: "prizepicks", market: "player_points_alternate", player: "Demo Player C", side: "over", line: 1.5, price: 1.4, alternate: true },
  ];
  const cons = consensus(lines, sharp, 2);

  it("averages the books that price both sides of the same line, matching names loosely", () => {
    expect(cons.size).toBe(2);
    const a = [...cons.values()].find((c) => c.player === "Demo Player A")!;
    expect(a.books).toEqual(["draftkings", "fanduel"]);
    expect(a.over).toBeCloseTo(0.596, 2);
  });

  it("lists the strong side of each line with a fair price and the apps that post it", () => {
    const picks = findPicks(lines, cons, events, ["prizepicks", "underdog"], { minProb: 0.56 });
    expect(picks.map((p) => `${p.player} ${p.side}`)).toEqual(["Démo Player B under", "Demo Player A over"]);
    expect(picks[0]!.apps).toEqual(["underdog"]);
    expect(picks[1]!.apps).toEqual(["prizepicks"]);
    expect(picks[1]!.fairPrice).toBe(toAmerican(picks[1]!.prob));
  });

  it("builds entries: fixed-payout apps by expected return, and the home app with the least it must pay", () => {
    const picks = findPicks(lines, cons, events, ["prizepicks", "underdog"], { minProb: 0.56 });
    const home = homeEntries(picks, { maxPerGame: 1 });
    expect(home).toHaveLength(1);
    expect(home[0]!.legs).toHaveLength(2);
    expect(home[0]!.minPayout).toBeCloseTo(1 / home[0]!.prob, 6);
    const twoApps = picks.map((p) => ({ ...p, apps: ["prizepicks"] }));
    const [entry] = bestEntries(twoApps, { prizepicks: { "2": 3, "3": 6 } }, { maxLegs: 4, maxPerGame: 1 });
    expect(entry!.legs).toHaveLength(2);
    expect(entry!.ev).toBeCloseTo(entry!.prob * 3 - 1, 6);
    expect(entry!.worth).toBe(entry!.ev! > 0);
  });

  it("keeps one pick per game in an entry, because picks from one game move together", () => {
    const sameGame = findPicks(lines, cons, events, [], { minProb: 0.5 }).map((p) => ({ ...p, eventId: "e1" }));
    expect(homeEntries(sameGame, { maxPerGame: 1 })).toEqual([]);
  });

  it("judges a pick against its price, and notes when the owner's line differs", () => {
    const list = [...cons.values()];
    const good = judgePick(list, { player: "demo player a", market: "player_points", line: 24.5, side: "over", odds: -120 });
    expect(good.verdict).toBe("good");
    const bad = judgePick(list, { player: "Demo Player A", market: "player_points", line: 24.5, side: "over", odds: -200 });
    expect(bad.verdict).toBe("bad");
    const off = judgePick(list, { player: "Demo Player A", line: 23.5, side: "over", odds: -150 });
    expect(off.note).toContain("easier than the books' 24.5");
    expect(judgePick(list, { player: "Nobody Here", side: "over" }).verdict).toBe("unknown");
  });
});

describe("prediction markets", () => {
  it("flags exchange prices cheaper than the books' chance", () => {
    const lines: GameLine[] = [
      { eventId: "e1", book: "fanduel", team: "Home e1", price: 1.5 }, { eventId: "e1", book: "fanduel", team: "Away e1", price: 2.7 },
      { eventId: "e1", book: "draftkings", team: "Home e1", price: 1.52 }, { eventId: "e1", book: "draftkings", team: "Away e1", price: 2.65 },
      { eventId: "e1", book: "polymarket_us", team: "Home e1", price: 1.72 }, { eventId: "e1", book: "polymarket_us", team: "Away e1", price: 2.3 },
    ];
    const edges = marketEdges(lines, events, ["polymarket_us"], sharp, { minEdge: 0.03, minBooks: 2 });
    expect(edges).toHaveLength(1);
    expect(edges[0]!.team).toBe("Home e1");
    expect(edges[0]!.price).toBeCloseTo(0.581, 3);
    expect(edges[0]!.fair).toBeGreaterThan(0.63);
  });
});

describe("the board", () => {
  it("spreads odds credits over what's left of the month", () => {
    expect(creditCap({ maxCreditsPerRun: 60, runsPerDay: 1 }, undefined, 10)).toBe(60);
    expect(creditCap({ maxCreditsPerRun: 60, runsPerDay: 1 }, 300, 10)).toBe(30);
    expect(creditCap({ maxCreditsPerRun: 60, runsPerDay: 2 }, 0, 3)).toBe(0);
    expect(daysLeftInMonth(new Date("2026-12-29T18:00:00Z"), "America/Los_Angeles")).toBe(3);
    expect(localDay(new Date("2026-12-30T05:00:00Z"), "America/Los_Angeles")).toBe("2026-12-29");
  });

  it("reads stats in plain words", () => {
    expect(statToMarket("rebounds")).toBe("player_rebounds");
    expect(statToMarket("Rebounds + Assists")).toBe("player_rebounds_assists");
    expect(statToMarket("pts+reb+ast")).toBe("player_points_rebounds_assists");
    expect(statToMarket("3-pointers")).toBe("player_threes");
    expect(statToMarket("receiving yards")).toBe("player_reception_yds");
    expect(statToMarket("double double")).toBeUndefined();
  });

  it("writes the daily note in plain words, with Sleeper prices and the weekly limit", () => {
    const pick = { eventId: "e1", sport: "basketball_nba", matchup: "Away e1 at Home e1", startsAt: "2026-12-30T03:00:00Z", player: "Demo Player A", market: "player_rebounds", line: 6.5, side: "over" as const, prob: 0.62, books: 4, fairPrice: -163, apps: ["prizepicks"] };
    const board: Board = {
      day: "2026-12-29", builtAt: "2026-12-29T22:23:00Z", games: 3, picks: [pick], lines: [], creditsUsed: 12, creditsLeft: 400,
      entries: [{ app: "prizepicks", legs: [pick, pick], prob: 0.38, payout: 3, minPayout: 2.6, ev: 0.14, worth: true }, { app: "any", legs: [pick, pick], prob: 0.38, minPayout: 2.6 }],
      markets: [{ eventId: "e1", sport: "basketball_nba", matchup: "Away e1 at Home e1", startsAt: "2026-12-30T03:00:00Z", team: "Home e1", book: "polymarket_us", price: 0.41, fair: 0.47, edge: 0.06, books: 4 }],
    };
    const note = composeBoardNote(board, { homeApp: "sleeper", showPicks: 8, weeklyLimit: 50 }, "America/Los_Angeles", { spent: 55, won: 20, entries: 3, open: 1 });
    expect(note).toContain("1. Demo Player A Over 6.5 rebounds: books say 62% (4 books). Sleeper: take it at -163 or better. Also on PrizePicks. 7:00 PM, Away e1 at Home e1");
    expect(note).toContain("Worth it only if it pays 2.6x or more.");
    expect(note).toContain("PrizePicks 2-pick");
    expect(note).toContain("Home e1 at 41¢ on Polymarket; books say 47%.");
    expect(note).toContain("This week: $55 played of your $50 limit, $20 back. You've hit your limit for the week.");
    expect(note).toContain("You place every pick.");
    expect(composeBoardNote({ ...board, games: 0, note: "No games in the next 20 hours" }, { homeApp: "sleeper", showPicks: 8, weeklyLimit: 0 }, "UTC")).toBe("**Sports:** No games in the next 20 hours");
  });
});
