import { describe, expect, it } from "vitest";
import { ProviderError, parseConfig, silentLogger } from "@attentionos/core";
import { create, iso } from "../src/index.ts";
import { fakeFetch, noSleep, type Route } from "./fake-fetch.ts";

const quota = { "x-requests-remaining": "480", "x-requests-used": "20", "x-requests-last": "2" };

function setup(routes: Route[], key: string | undefined = "test-key", odds: "theoddsapi" | "none" = "theoddsapi") {
  const ff = fakeFetch(routes);
  const provider = create({ secret: (n) => (n === "ODDS_API_KEY" ? key : undefined), config: parseConfig({ providers: { odds } }), log: silentLogger, fetch: ff.fetch, sleep: noSleep().sleep });
  return { provider, calls: ff.calls };
}

const event = { id: "ev1", sport_key: "basketball_nba", commence_time: "2026-12-30T03:00:00Z", home_team: "Home Demo", away_team: "Away Demo" };

describe("The Odds API", () => {
  it("is off unless chosen", () => {
    expect(setup([], "k", "none").provider).toBeUndefined();
  });

  it("lists games in a window, soonest first, with whole-second times", async () => {
    const later = { ...event, id: "ev2", commence_time: "2026-12-30T05:00:00Z" };
    const { provider, calls } = setup([{ method: "GET", match: "/v4/sports/basketball_nba/events", respond: { body: [later, event], headers: quota } }]);
    const events = await provider!.listEvents("basketball_nba", { from: "2026-12-29T15:30:00.123Z", to: "2026-12-30T09:30:00Z" });
    expect(events.map((e) => e.id)).toEqual(["ev1", "ev2"]);
    expect(events[0]).toEqual({ id: "ev1", sport: "basketball_nba", startsAt: "2026-12-30T03:00:00Z", home: "Home Demo", away: "Away Demo" });
    const url = new URL(calls[0]!.url);
    expect(url.searchParams.get("commenceTimeFrom")).toBe("2026-12-29T15:30:00Z");
    expect(provider!.usage()).toEqual({ remaining: 480, used: 20 });
  });

  it("reads player lines from apps and books, marking alternates and skipping yes/no markets", async () => {
    const body = {
      ...event,
      bookmakers: [
        { key: "prizepicks", markets: [
          { key: "player_points", outcomes: [{ name: "Over", description: "Demo Player A", price: 1.83, point: 24.5 }, { name: "Under", description: "Demo Player A", price: 1.83, point: 24.5 }] },
          { key: "player_points_alternate", outcomes: [{ name: "Over", description: "Demo Player A", price: 3.0, point: 30.5 }] },
        ] },
        { key: "fanduel", markets: [
          { key: "player_points", outcomes: [{ name: "Over", description: "Demo Player A", price: 1.71, point: 24.5 }, { name: "Under", description: "Demo Player A", price: 2.1, point: 24.5 }] },
          { key: "player_double_double", outcomes: [{ name: "Yes", description: "Demo Player A", price: 3.5 }] },
        ] },
      ],
    };
    const { provider, calls } = setup([{ method: "GET", match: "/events/ev1/odds", respond: { body, headers: quota } }]);
    const lines = await provider!.eventProps("basketball_nba", "ev1", { markets: ["player_points"], books: ["prizepicks", "fanduel", "prizepicks"] });
    expect(lines).toHaveLength(5);
    expect(lines[2]).toEqual({ eventId: "ev1", book: "prizepicks", market: "player_points", player: "Demo Player A", side: "over", line: 30.5, price: 3, alternate: true });
    expect(lines.find((l) => l.book === "fanduel" && l.side === "under")?.price).toBe(2.1);
    const url = new URL(calls[0]!.url);
    expect(url.searchParams.get("bookmakers")).toBe("prizepicks,fanduel");
    expect(url.searchParams.get("oddsFormat")).toBe("decimal");
  });

  it("reads moneylines and scores", async () => {
    const odds = [{ ...event, bookmakers: [{ key: "polymarket_us", markets: [{ key: "h2h", outcomes: [{ name: "Home Demo", price: 1.6 }, { name: "Away Demo", price: 2.5 }] }] }] }];
    const scores = [{ id: "ev1", completed: true, scores: [{ name: "Home Demo", score: "110" }, { name: "Away Demo", score: "102" }] }, { id: "ev2", completed: false, scores: null }];
    const { provider } = setup([
      { method: "GET", match: "/v4/sports/basketball_nba/odds", respond: { body: odds, headers: quota } },
      { method: "GET", match: "/v4/sports/basketball_nba/scores", respond: { body: scores, headers: quota } },
    ]);
    const { lines } = await provider!.gameLines("basketball_nba", { books: ["polymarket_us"] });
    expect(lines).toEqual([{ eventId: "ev1", book: "polymarket_us", team: "Home Demo", price: 1.6 }, { eventId: "ev1", book: "polymarket_us", team: "Away Demo", price: 2.5 }]);
    const results = await provider!.scores("basketball_nba", { daysFrom: 9 });
    expect(results[0]).toEqual({ eventId: "ev1", completed: true, scores: [{ team: "Home Demo", score: 110 }, { team: "Away Demo", score: 102 }] });
    expect(results[1]!.scores).toEqual([]);
  });

  it("says plainly when the key is missing, refused or out of credits", async () => {
    const none = setup([], undefined);
    await expect(none.provider!.listEvents("basketball_nba", { from: "2026-12-29T00:00:00Z", to: "2026-12-30T00:00:00Z" })).rejects.toBeInstanceOf(ProviderError);
    expect((await none.provider!.health()).ok).toBe(false);
    const refused = setup([{ method: "GET", match: "/v4/sports", respond: { status: 401, body: { message: "API key is not valid" } } }]);
    expect((await refused.provider!.health()).detail).toContain("refused");
    const broke = setup([{ method: "GET", match: "/odds", respond: { status: 429, body: { message: "Usage quota has been reached" } } }]);
    await expect(broke.provider!.gameLines("basketball_nba", { books: ["fanduel"] })).rejects.toMatchObject({ code: "budget_exceeded" });
  });

  it("formats times the way the API wants", () => {
    expect(iso("2026-12-29T15:30:00.999Z")).toBe("2026-12-29T15:30:00Z");
  });
});
