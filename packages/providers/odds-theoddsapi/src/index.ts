import { z } from "zod";
import {
  ProviderError,
  type AttentionOSConfig,
  type GameLine,
  type GameResult,
  type Logger,
  type PropLine,
  type ProviderHealth,
  type SportsEvent,
  type SportsOdds,
} from "@attentionos/core";
import { HttpClient, type FetchLike } from "@attentionos/provider-shared";

/**
 * The Odds API (the-odds-api.com), read only. Player lines from pick'em apps (PrizePicks, Underdog, DraftKings
 * Pick6) and sportsbooks, moneylines from exchanges (Polymarket US, Kalshi) and scores. It can't place anything.
 *
 * Auth: `ODDS_API_KEY`. Cost: listing games is free; each market fetched costs a credit per 10 books asked for.
 * The remaining credits come back on every response and are kept for `usage()`.
 */

export const ODDS_SECRETS = { key: "ODDS_API_KEY" } as const;
const PROVIDER = "odds-theoddsapi";
const BASE = "https://api.the-odds-api.com";

export type OddsCreateOptions = {
  secret(name: string): string | undefined;
  config: AttentionOSConfig;
  log: Logger;
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
};

const eventSchema = z.looseObject({ id: z.string(), sport_key: z.string(), commence_time: z.string(), home_team: z.string().nullish(), away_team: z.string().nullish() });
const outcome = z.looseObject({ name: z.string(), description: z.string().nullish(), price: z.number(), point: z.number().nullish() });
const market = z.looseObject({ key: z.string(), outcomes: z.array(outcome) });
const book = z.looseObject({ key: z.string(), markets: z.array(market) });
const eventOdds = eventSchema.extend({ bookmakers: z.array(book).default([]) });
const scoreSchema = z.looseObject({
  id: z.string(),
  completed: z.boolean(),
  scores: z.array(z.looseObject({ name: z.string(), score: z.union([z.string(), z.number()]) })).nullish(),
});

const toEvent = (e: z.output<typeof eventSchema>): SportsEvent => ({ id: e.id, sport: e.sport_key, startsAt: e.commence_time, home: e.home_team ?? "", away: e.away_team ?? "" });

/** Over/Under outcomes of one market at one book, as player lines. Other outcome names (Yes/No) are skipped. */
export function toPropLines(eventId: string, bookKey: string, m: z.output<typeof market>): PropLine[] {
  const out: PropLine[] = [];
  const alternate = m.key.endsWith("_alternate");
  const key = alternate ? m.key.slice(0, -"_alternate".length) : m.key;
  for (const o of m.outcomes) {
    const side = o.name.toLowerCase();
    if ((side !== "over" && side !== "under") || !o.description || o.point === null || o.point === undefined) continue;
    out.push({ eventId, book: bookKey, market: key, player: o.description, side, line: o.point, price: o.price, ...(alternate ? { alternate: true } : {}) });
  }
  return out;
}

export function createTheOddsApi(opts: OddsCreateOptions): SportsOdds {
  const key = opts.secret(ODDS_SECRETS.key)?.trim();
  const state: { remaining?: number; used?: number } = {};
  const base: FetchLike = opts.fetch ?? ((input, init) => fetch(input, init));
  const tracked: FetchLike = async (input, init) => {
    const res = await base(input, init);
    const left = Number(res.headers.get("x-requests-remaining"));
    const used = Number(res.headers.get("x-requests-used"));
    if (res.headers.get("x-requests-remaining") !== null && Number.isFinite(left)) state.remaining = left;
    if (res.headers.get("x-requests-used") !== null && Number.isFinite(used)) state.used = used;
    return res;
  };
  const http = new HttpClient({
    provider: PROVIDER, baseUrl: BASE, headers: () => ({}), log: opts.log, fetch: tracked, sleep: opts.sleep, maxRetries: 3, minSpacingMs: 200,
    describeError: (status, body) => {
      const msg = body && typeof body === "object" && "message" in body ? String((body as { message: unknown }).message) : undefined;
      if (status === 401) return { code: "auth", message: "The sports odds key was refused. Check ODDS_API_KEY." };
      if (status === 429 && msg?.toLowerCase().includes("quota")) return { code: "budget_exceeded", message: "Out of sports odds credits for this month." };
      return msg ? { message: msg } : {};
    },
  });
  const need = () => {
    if (!key) throw new ProviderError(PROVIDER, "auth", `No sports odds key. Add ${ODDS_SECRETS.key} in Studio → Settings → Connections.`);
    return key;
  };
  const books = (list: string[]) => [...new Set(list.map((b) => b.trim()).filter(Boolean))].join(",");

  return {
    id: "theoddsapi",

    async listEvents(sport, { from, to }) {
      const rows = await http.request("GET", `/v4/sports/${encodeURIComponent(sport)}/events`, {
        query: { apiKey: need(), commenceTimeFrom: iso(from), commenceTimeTo: iso(to) }, schema: z.array(eventSchema),
      });
      return rows.map(toEvent).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    },

    async eventProps(sport, eventId, { markets, books: list }) {
      if (!markets.length || !list.length) return [];
      const ev = await http.request("GET", `/v4/sports/${encodeURIComponent(sport)}/events/${encodeURIComponent(eventId)}/odds`, {
        query: { apiKey: need(), bookmakers: books(list), markets: markets.join(","), oddsFormat: "decimal" }, schema: eventOdds,
      });
      return ev.bookmakers.flatMap((b) => b.markets.flatMap((m) => toPropLines(ev.id, b.key, m)));
    },

    async gameLines(sport, { books: list }) {
      const rows = await http.request("GET", `/v4/sports/${encodeURIComponent(sport)}/odds`, {
        query: { apiKey: need(), bookmakers: books(list), markets: "h2h", oddsFormat: "decimal" }, schema: z.array(eventOdds),
      });
      const lines: GameLine[] = [];
      for (const ev of rows)
        for (const b of ev.bookmakers)
          for (const m of b.markets) if (m.key === "h2h") for (const o of m.outcomes) lines.push({ eventId: ev.id, book: b.key, team: o.name, price: o.price });
      return { events: rows.map(toEvent), lines };
    },

    async scores(sport, { daysFrom }) {
      const rows = await http.request("GET", `/v4/sports/${encodeURIComponent(sport)}/scores`, {
        query: { apiKey: need(), daysFrom: Math.min(3, Math.max(1, Math.round(daysFrom))) }, schema: z.array(scoreSchema),
      });
      return rows.map((r): GameResult => ({ eventId: r.id, completed: r.completed, scores: (r.scores ?? []).map((s) => ({ team: s.name, score: Number(s.score) })) }));
    },

    usage() {
      return { ...state };
    },

    async health(): Promise<ProviderHealth> {
      if (!key) return { ok: false, detail: "No sports odds key", fix: `Add ${ODDS_SECRETS.key} from the-odds-api.com (Studio → Settings → Connections)` };
      try {
        await http.request("GET", "/v4/sports", { query: { apiKey: key }, schema: z.array(z.unknown()) });
        return { ok: true, detail: state.remaining !== undefined ? `Connected, ${state.remaining} credits left this month` : "Connected" };
      } catch (err) {
        return { ok: false, detail: (err as Error).message, fix: "Check ODDS_API_KEY at the-odds-api.com" };
      }
    },
  };
}

/** The API wants whole seconds with a Z (2026-12-29T00:00:00Z). */
export function iso(value: string): string {
  return new Date(value).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** Picks the adapter from `config.providers.odds`; `none` means no odds source is connected. */
export function create(opts: OddsCreateOptions): SportsOdds | undefined {
  return opts.config.providers.odds === "theoddsapi" ? createTheOddsApi(opts) : undefined;
}
export const createOdds = create;
