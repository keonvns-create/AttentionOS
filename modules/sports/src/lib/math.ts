import type { GameLine, PropLine, SportsEvent } from "@attentionos/core";

/** Chance implied by decimal odds, before taking the book's cut out. */
export const implied = (decimal: number): number => (decimal > 1 ? 1 / decimal : 1);

/** The book's fair chance for the first side of a two-way price, with its cut taken out. */
export function fair(a: number, b: number): number {
  const pa = implied(a);
  const pb = implied(b);
  return pa / (pa + pb);
}

/** Chance each pick must hit for an n-pick entry paying `payout` times the stake to break even. */
export function breakEven(payout: number, legs: number): number {
  return Math.pow(1 / payout, 1 / legs);
}

export type Consensus = { eventId: string; market: string; player: string; line: number; over: number; books: string[] };

const norm = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/gi, "").replace(/\s+/g, " ").trim().toLowerCase();
export const propKey = (eventId: string, market: string, player: string, line: number) => `${eventId}|${market}|${norm(player)}|${line}`;
export { norm as normalizeName };

/**
 * The sportsbooks' fair chance of the Over for every player line at least `minBooks` books price on both sides,
 * averaged across books. Pick'em apps are left out: their prices aren't real odds.
 */
export function consensus(lines: readonly PropLine[], sharpBooks: ReadonlySet<string>, minBooks: number): Map<string, Consensus> {
  const pairs = new Map<string, { over?: number; under?: number; l: PropLine }>();
  for (const l of lines) {
    if (!sharpBooks.has(l.book) || l.alternate) continue;
    const k = `${propKey(l.eventId, l.market, l.player, l.line)}|${l.book}`;
    const p = pairs.get(k) ?? { l };
    p[l.side] = l.price;
    pairs.set(k, p);
  }
  const acc = new Map<string, { sum: number; books: string[]; l: PropLine }>();
  for (const { over, under, l } of pairs.values()) {
    if (!over || !under) continue;
    const k = propKey(l.eventId, l.market, l.player, l.line);
    const a = acc.get(k) ?? { sum: 0, books: [], l };
    a.sum += fair(over, under);
    a.books.push(l.book);
    acc.set(k, a);
  }
  const out = new Map<string, Consensus>();
  for (const [k, a] of acc) {
    if (a.books.length < minBooks) continue;
    out.set(k, { eventId: a.l.eventId, market: a.l.market, player: a.l.player, line: a.l.line, over: a.sum / a.books.length, books: a.books.sort() });
  }
  return out;
}

/** American odds for a fair chance (0.62 → -163, 0.40 → +150). */
export function toAmerican(p: number): number {
  const q = Math.min(0.995, Math.max(0.005, p));
  return q >= 0.5 ? -Math.round((100 * q) / (1 - q)) : Math.round((100 * (1 - q)) / q);
}

/** Chance implied by American odds (-164 → 62%, +150 → 40%). */
export function fromAmerican(a: number): number {
  return a < 0 ? -a / (-a + 100) : 100 / (a + 100);
}

/** One player line the books like, wherever it can be played. */
export type Pick = {
  eventId: string;
  sport: string;
  matchup: string;
  startsAt: string;
  player: string;
  market: string;
  line: number;
  side: "over" | "under";
  /** The sportsbooks' fair chance this side hits. */
  prob: number;
  books: number;
  /** The fair price in American odds: on Sleeper, take it at this price or better. */
  fairPrice: number;
  /** Pick'em apps that post this exact line. */
  apps: string[];
};

export type PickOptions = { minProb: number };

/**
 * Every player line the books agree hits at least `minProb` of the time, best first. Each one says which pick'em
 * apps post the same line. Apps the data doesn't cover (Sleeper, Onyx) are checked by price with `judgePick`.
 */
export function findPicks(lines: readonly PropLine[], cons: ReadonlyMap<string, Consensus>, events: ReadonlyMap<string, SportsEvent>, apps: readonly string[], opts: PickOptions): Pick[] {
  const offered = new Map<string, Set<string>>();
  for (const l of lines) {
    if (!apps.includes(l.book) || l.alternate) continue;
    const k = `${propKey(l.eventId, l.market, l.player, l.line)}|${l.side}`;
    offered.set(k, (offered.get(k) ?? new Set()).add(l.book));
  }
  const out: Pick[] = [];
  for (const [k, c] of cons) {
    const ev = events.get(c.eventId);
    if (!ev) continue;
    for (const side of ["over", "under"] as const) {
      const prob = side === "over" ? c.over : 1 - c.over;
      if (prob < opts.minProb) continue;
      out.push({
        eventId: c.eventId, sport: ev.sport, matchup: `${ev.away} at ${ev.home}`, startsAt: ev.startsAt,
        player: c.player, market: c.market, line: c.line, side, prob, books: c.books.length, fairPrice: toAmerican(prob),
        apps: [...(offered.get(`${k}|${side}`) ?? [])].sort(),
      });
    }
  }
  return out.sort((a, b) => b.prob - a.prob || b.books - a.books);
}

export type Entry = {
  /** The app, or "any" for the home-app entry priced by Sleeper's own odds. */
  app: string;
  legs: Pick[];
  prob: number;
  /** Fixed payout (pick'em apps), or undefined when the app prices each pick (Sleeper). */
  payout?: number;
  /** The least the whole entry must pay, times the stake, to be worth it. */
  minPayout: number;
  /** Expected return per $1 after the stake, when the payout is known. */
  ev?: number;
  worth?: boolean;
};

/** The strongest legs: one per player and at most `maxPerGame` per game, because picks from one game move together. */
export function chooseLegs(picks: readonly Pick[], opts: { maxLegs: number; maxPerGame: number }): Pick[] {
  const legs: Pick[] = [];
  const players = new Set<string>();
  const games = new Map<string, number>();
  for (const p of picks) {
    const who = norm(p.player);
    if (players.has(who) || (games.get(p.eventId) ?? 0) >= opts.maxPerGame) continue;
    legs.push(p);
    players.add(who);
    games.set(p.eventId, (games.get(p.eventId) ?? 0) + 1);
    if (legs.length >= opts.maxLegs) break;
  }
  return legs;
}

/**
 * The best entry per pick'em app with fixed payouts, sized 2 to `maxLegs` by expected return, plus the home app's
 * entry (2 and 3 legs from the strongest lines anywhere) with the least it must pay to be worth playing.
 * Assumes picks are independent, which is why legs are spread across games.
 */
export function bestEntries(picks: readonly Pick[], payouts: Record<string, Record<string, number>>, opts: { maxLegs: number; maxPerGame: number }): Entry[] {
  const out: Entry[] = [];
  for (const app of Object.keys(payouts)) {
    const legs = chooseLegs(picks.filter((p) => p.apps.includes(app)), opts);
    let best: Entry | undefined;
    for (let n = 2; n <= legs.length; n++) {
      const payout = payouts[app]?.[String(n)];
      if (!payout) continue;
      const chosen = legs.slice(0, n);
      const prob = chosen.reduce((m, p) => m * p.prob, 1);
      const ev = prob * payout - 1;
      if (!best || ev > best.ev!) best = { app, legs: chosen, prob, payout, minPayout: 1 / prob, ev, worth: ev > 0 };
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => (b.ev ?? 0) - (a.ev ?? 0));
}

/** The home app's 2- and 3-leg entries from the strongest lines anywhere, with the least each must pay. */
export function homeEntries(picks: readonly Pick[], opts: { maxPerGame: number }): Entry[] {
  const legs = chooseLegs(picks, { maxLegs: 3, maxPerGame: opts.maxPerGame });
  const out: Entry[] = [];
  for (const n of [2, 3]) {
    if (legs.length < n) break;
    const chosen = legs.slice(0, n);
    const prob = chosen.reduce((m, p) => m * p.prob, 1);
    out.push({ app: "any", legs: chosen, prob, minPayout: 1 / prob });
  }
  return out;
}

export type MarketEdge = { eventId: string; sport: string; matchup: string; startsAt: string; team: string; book: string; price: number; fair: number; edge: number; books: number };

/** Exchange prices (Polymarket US, Kalshi) cheaper than the sportsbooks' fair chance by at least `minEdge`. */
export function marketEdges(lines: readonly GameLine[], events: ReadonlyMap<string, SportsEvent>, exchanges: readonly string[], sharpBooks: ReadonlySet<string>, opts: { minEdge: number; minBooks: number }): MarketEdge[] {
  const byEvent = new Map<string, GameLine[]>();
  for (const l of lines) byEvent.set(l.eventId, [...(byEvent.get(l.eventId) ?? []), l]);
  const out: MarketEdge[] = [];
  for (const [eventId, list] of byEvent) {
    const ev = events.get(eventId);
    if (!ev) continue;
    const fairSum = new Map<string, { sum: number; n: number }>();
    const perBook = new Map<string, GameLine[]>();
    for (const l of list) if (sharpBooks.has(l.book)) perBook.set(l.book, [...(perBook.get(l.book) ?? []), l]);
    for (const two of perBook.values()) {
      if (two.length !== 2) continue;
      const [a, b] = two as [GameLine, GameLine];
      for (const [x, y] of [[a, b], [b, a]] as const) {
        const f = fairSum.get(x.team) ?? { sum: 0, n: 0 };
        f.sum += fair(x.price, y.price);
        f.n++;
        fairSum.set(x.team, f);
      }
    }
    for (const l of list) {
      if (!exchanges.includes(l.book)) continue;
      const f = fairSum.get(l.team);
      if (!f || f.n < opts.minBooks) continue;
      const fairP = f.sum / f.n;
      const price = implied(l.price);
      const edge = fairP - price;
      if (edge >= opts.minEdge) out.push({ eventId, sport: ev.sport, matchup: `${ev.away} at ${ev.home}`, startsAt: ev.startsAt, team: l.team, book: l.book, price, fair: fairP, edge, books: f.n });
    }
  }
  return out.sort((a, b) => b.edge - a.edge);
}

export type Verdict = { verdict: "good" | "okay" | "bad" | "unknown"; prob?: number; needed: number; line?: number; books?: number; fairPrice?: number; note: string };

/** How a pick is being paid: American odds (Sleeper, -164), a multiplier (1.8x), or a fixed 2-pick payout (3x). */
export type PickPrice = { odds?: number; multiplier?: number; payout2?: number };

/** The chance a pick must hit to be worth it at that price, and how that was worked out. */
export function neededChance(price: PickPrice): { needed: number; how: string } {
  if (price.odds !== undefined && price.odds !== 0 && Math.abs(price.odds) >= 100) return { needed: fromAmerican(price.odds), how: `at ${price.odds > 0 ? "+" : ""}${price.odds}` };
  if (price.multiplier !== undefined && price.multiplier > 1) return { needed: 1 / price.multiplier, how: `at ${price.multiplier}x` };
  const payout = price.payout2 && price.payout2 > 1 ? price.payout2 : 3;
  return { needed: breakEven(payout, 2), how: `in a 2-pick entry paying ${payout}x` };
}

/**
 * Is a pick the owner is looking at a good one? Compares the books' fair chance with what the pick's price needs.
 * When the books price a different line for that player, uses the nearest one and says which way it leans.
 */
export function judgePick(cons: readonly Consensus[], q: { player: string; market?: string; line?: number; side: "over" | "under" } & PickPrice): Verdict {
  const { needed, how } = neededChance(q);
  const who = norm(q.player);
  const mine = cons.filter((c) => {
    const n = norm(c.player);
    return n === who || (who.length > 3 && (n.includes(who) || who.includes(n)));
  });
  const scoped = q.market ? mine.filter((c) => c.market === q.market) : mine;
  if (!scoped.length) return { verdict: "unknown", needed, note: "That player and stat aren't in today's lines. The books may not have posted it yet, or the game isn't today." };
  const c = [...scoped].sort((a, b) => Math.abs(a.line - (q.line ?? a.line)) - Math.abs(b.line - (q.line ?? b.line)))[0]!;
  const prob = q.side === "over" ? c.over : 1 - c.over;
  const fairPrice = toAmerican(prob);
  let note = `The books give ${q.side === "over" ? "Over" : "Under"} ${c.line} a ${pct(prob)} chance (${c.books.length} books), a fair price of ${fairPrice > 0 ? "+" : ""}${fairPrice}. It needs ${pct(needed)} to be worth it ${how}.`;
  let adjust = 0;
  if (q.line !== undefined && q.line !== c.line) {
    const easier = q.side === "over" ? q.line < c.line : q.line > c.line;
    adjust = easier ? 0.01 : -0.01;
    note += ` Your line is ${q.line}, ${easier ? "easier" : "harder"} than the books' ${c.line}, so your real chance is a bit ${easier ? "higher" : "lower"}.`;
  }
  const margin = prob + adjust - needed;
  const verdict = margin >= 0.02 ? "good" : margin >= -0.01 ? "okay" : "bad";
  return { verdict, prob, needed, line: c.line, books: c.books.length, fairPrice, note };
}

export const pct = (p: number) => `${Math.round(p * 100)}%`;
