import { jsonb, type GameLine, type PropLine, type SportsEvent, type WorkspaceContext } from "@attentionos/core";
import { appName, marketName, marketsFor, sportsSettings, SPORT_NAMES, type SportsSettings } from "../settings.ts";
import { bestEntries, consensus, findPicks, homeEntries, marketEdges, pct, type Consensus, type Entry, type MarketEdge, type Pick as PlayerPick } from "./math.ts";

export type Board = {
  day: string;
  builtAt: string;
  games: number;
  picks: PlayerPick[];
  entries: Entry[];
  markets: MarketEdge[];
  lines: Consensus[];
  creditsUsed: number;
  creditsLeft?: number;
  note?: string;
};

/** Today's date in the workspace's time zone (YYYY-MM-DD). */
export function localDay(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Days left in this month including today, in the workspace's time zone. */
export function daysLeftInMonth(now: Date, timeZone: string): number {
  const [y, m, d] = localDay(now, timeZone).split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return last - d + 1;
}

/** Credits this run may spend: the setting, or an even share of what's left this month, whichever is smaller. */
export function creditCap(s: Pick<SportsSettings, "maxCreditsPerRun" | "runsPerDay">, remaining: number | undefined, daysLeft: number): number {
  if (remaining === undefined) return s.maxCreditsPerRun;
  return Math.max(0, Math.min(s.maxCreditsPerRun, Math.floor(remaining / Math.max(1, daysLeft * s.runsPerDay))));
}

export const pickLabel = (p: PlayerPick) => `${p.player} ${p.side === "over" ? "Over" : "Under"} ${p.line} ${marketName(p.market)}`;

/**
 * Reads today's games and lines (code only, no AI), works out the picks, entries and prediction-market prices,
 * grades yesterday's game picks, saves the board and queues the owner's note. It never places anything.
 */
export async function buildBoard(ws: WorkspaceContext): Promise<Board> {
  const odds = ws.providers.odds;
  const s = sportsSettings(ws.config);
  const tz = ws.config.workspace.timezone;
  const now = ws.now();
  const day = localDay(now, tz);
  const empty: Board = { day, builtAt: now.toISOString(), games: 0, picks: [], entries: [], markets: [], lines: [], creditsUsed: 0 };
  if (!odds) return { ...empty, note: "No sports odds connected" };

  const to = new Date(now.getTime() + s.hoursAhead * 3_600_000).toISOString();
  const events = new Map<string, SportsEvent>();
  for (const sport of s.sports) for (const e of await odds.listEvents(sport, { from: now.toISOString(), to })) events.set(e.id, e);
  const startUsed = odds.usage().used;
  const cap = creditCap(s, odds.usage().remaining, daysLeftInMonth(now, tz));
  let estimate = 0;
  const spent = () => {
    const used = odds.usage().used;
    return used !== undefined && startUsed !== undefined ? used - startUsed : estimate;
  };

  await gradeOpenPicks(ws, () => { estimate += 2; }, () => spent() + 2 <= cap);

  const gameLines: GameLine[] = [];
  const sportsToday = [...new Set([...events.values()].map((e) => e.sport))];
  if (s.exchanges.length) {
    for (const sport of sportsToday) {
      if (spent() + 1 > cap) break;
      gameLines.push(...(await odds.gameLines(sport, { books: [...s.exchanges, ...s.books] })).lines);
      estimate += 1;
    }
  }

  const propLines: PropLine[] = [];
  const perCall = Math.ceil((s.apps.length + s.books.length) / 10);
  let read = 0;
  for (const ev of [...events.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
    const markets = marketsFor(s, ev.sport);
    if (spent() + markets.length * perCall > cap) break;
    propLines.push(...(await odds.eventProps(ev.sport, ev.id, { markets, books: [...s.apps, ...s.books] })));
    estimate += markets.length * perCall;
    read++;
  }

  const sharp = new Set(s.books);
  const cons = consensus(propLines, sharp, s.minBooks);
  const picks = findPicks(propLines, cons, events, s.apps, { minProb: s.minProb });
  const payouts = Object.fromEntries(Object.entries(s.payouts).filter(([app]) => s.apps.includes(app)));
  const entries = [...homeEntries(picks, { maxPerGame: s.maxPerGame }), ...bestEntries(picks, payouts, { maxLegs: s.maxLegs, maxPerGame: s.maxPerGame })];
  const markets = marketEdges(gameLines, events, s.exchanges, sharp, { minEdge: s.minMarketEdge, minBooks: s.minBooks });
  const left = odds.usage().remaining;
  const board: Board = {
    day, builtAt: now.toISOString(), games: events.size, picks, entries, markets, lines: [...cons.values()], creditsUsed: spent(),
    ...(left !== undefined ? { creditsLeft: left } : {}),
    ...(!events.size ? { note: `No games in the next ${s.hoursAhead} hours` } : read < events.size ? { note: `Read ${read} of ${events.size} games (credit limit for today)` } : {}),
  };
  await saveBoard(ws, board, s);
  if (s.notify) await queueNote(ws, `sports:board:${day}:${board.builtAt.slice(0, 13)}`, composeBoardNote(board, s, tz, await weekSpend(ws)));
  return board;
}

async function saveBoard(ws: WorkspaceContext, b: Board, s: SportsSettings): Promise<void> {
  await ws.sql`
    insert into sports_boards (workspace_id, day, built_at, games, picks, entries, markets, lines, credits_used, credits_left, note)
    values (${ws.id}, ${b.day}, ${b.builtAt}, ${b.games}, ${jsonb(ws.sql, b.picks)}, ${jsonb(ws.sql, b.entries)}, ${jsonb(ws.sql, b.markets)},
            ${jsonb(ws.sql, b.lines)}, ${b.creditsUsed}, ${b.creditsLeft ?? null}, ${b.note ?? null})
    on conflict (workspace_id, day) do update set built_at = excluded.built_at, games = excluded.games, picks = excluded.picks,
      entries = excluded.entries, markets = excluded.markets, lines = excluded.lines,
      credits_used = sports_boards.credits_used + excluded.credits_used, credits_left = excluded.credits_left, note = excluded.note`;
  for (const p of b.picks.slice(0, s.showPicks)) {
    await ws.sql`
      insert into sports_picks (workspace_id, day, kind, event_id, sport, starts_at, label, prob)
      values (${ws.id}, ${b.day}, 'player', ${p.eventId}, ${p.sport}, ${p.startsAt}, ${pickLabel(p)}, ${p.prob})
      on conflict do nothing`;
  }
  for (const m of b.markets) {
    await ws.sql`
      insert into sports_picks (workspace_id, day, kind, event_id, sport, starts_at, label, team, prob)
      values (${ws.id}, ${b.day}, 'game', ${m.eventId}, ${m.sport}, ${m.startsAt}, ${`${m.team} to win (${appName(m.book)} ${Math.round(m.price * 100)}¢)`}, ${m.team}, ${m.fair})
      on conflict do nothing`;
  }
}

/** Grades game picks that should be over, from final scores. Player picks wait for a stats source. */
export async function gradeOpenPicks(ws: WorkspaceContext, charge: () => void, canSpend: () => boolean): Promise<number> {
  const odds = ws.providers.odds;
  if (!odds) return 0;
  const open = await ws.sql<{ id: string; event_id: string; sport: string; team: string }[]>`
    select id, event_id, sport, team from sports_picks
     where workspace_id = ${ws.id} and kind = 'game' and result = 'open' and starts_at < ${new Date(ws.now().getTime() - 4 * 3_600_000).toISOString()}
       and starts_at > ${new Date(ws.now().getTime() - 3 * 86_400_000).toISOString()}`;
  let graded = 0;
  for (const sport of [...new Set(open.map((o) => o.sport))]) {
    if (!canSpend()) break;
    const results = new Map((await odds.scores(sport, { daysFrom: 3 })).map((r) => [r.eventId, r]));
    charge();
    for (const o of open.filter((x) => x.sport === sport)) {
      const r = results.get(o.event_id);
      if (!r?.completed || r.scores.length < 2) continue;
      const top = Math.max(...r.scores.map((x) => x.score));
      const winners = r.scores.filter((x) => x.score === top);
      const result = winners.length > 1 ? "void" : winners[0]!.team === o.team ? "won" : "lost";
      await ws.sql`update sports_picks set result = ${result}, graded_at = now() where id = ${o.id}`;
      graded++;
    }
  }
  return graded;
}

async function queueNote(ws: WorkspaceContext, key: string, text: string): Promise<void> {
  await ws.sql`
    insert into messages (workspace_id, channel, direction, dedupe_key, ref, body, status)
    values (${ws.id}, ${ws.config.providers.notifier}, 'out', ${key}, ${null}, ${jsonb(ws.sql, { text, format: "markdown", priority: "normal" })}, 'queued')
    on conflict do nothing`;
}

export type WeekSpend = { spent: number; won: number; entries: number; open: number };

/** What the owner logged this week (Monday on), in dollars. */
export async function weekSpend(ws: WorkspaceContext): Promise<WeekSpend> {
  const tz = ws.config.workspace.timezone;
  const today = localDay(ws.now(), tz);
  const d = new Date(`${today}T12:00:00Z`);
  const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
  const [row] = await ws.sql<{ spent: string | null; won: string | null; entries: string; open: string }[]>`
    select sum(amount) as spent, sum(case when result = 'won' then coalesce(payout, 0) else 0 end) as won,
           count(*) as entries, count(*) filter (where result = 'open') as open
      from sports_entries
     where workspace_id = ${ws.id} and (played_at at time zone ${tz})::date >= ${monday}::date`;
  return { spent: Number(row?.spent ?? 0), won: Number(row?.won ?? 0), entries: Number(row?.entries ?? 0), open: Number(row?.open ?? 0) };
}

const clock = (iso: string, tz: string) => new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const money = (n: number) => `$${n.toFixed(2).replace(/\.00$/, "")}`;
const price = (a: number) => (a > 0 ? `+${a}` : String(a));

/** The owner's daily note: best picks with a fair price for Sleeper, best entries, cheap prediction-market prices. */
export function composeBoardNote(b: Board, s: Pick<SportsSettings, "homeApp" | "showPicks" | "weeklyLimit">, tz: string, week?: WeekSpend): string {
  const home = appName(s.homeApp);
  const out: string[] = [];
  if (!b.games) return `**Sports:** ${b.note ?? "No games today."}`;
  out.push(`**Today's best picks** (${b.games} game${b.games === 1 ? "" : "s"})`);
  if (!b.picks.length) out.push("Nothing the books are confident about today. Sitting out is a pick too.");
  b.picks.slice(0, s.showPicks).forEach((p, i) => {
    const where = p.apps.length ? ` Also on ${p.apps.map(appName).join(", ")}.` : "";
    out.push(`${i + 1}. ${pickLabel(p)}: books say ${pct(p.prob)} (${p.books} books). ${home}: take it at ${price(p.fairPrice)} or better.${where} ${clock(p.startsAt, tz)}, ${p.matchup}`);
  });
  const homeEntry = b.entries.filter((e) => e.app === "any");
  if (homeEntry.length) {
    out.push("", `**Best ${home} entry**`);
    for (const e of homeEntry)
      out.push(`${e.legs.length} picks (${e.legs.map((l) => l.player).join(", ")}): all hit ${pct(e.prob)} of the time. Worth it only if it pays ${e.minPayout.toFixed(1)}x or more.`);
  }
  const fixed = b.entries.filter((e) => e.app !== "any");
  if (fixed.length) {
    out.push("", "**Other apps**");
    for (const e of fixed)
      out.push(`${appName(e.app)} ${e.legs.length}-pick (${e.legs.map((l) => l.player).join(", ")}): hits ${pct(e.prob)}, pays ${e.payout}x. ${e.worth ? `Worth it: about ${money((e.ev ?? 0) + 1)} back per $1 over time.` : "Not worth playing today."}`);
  }
  if (b.markets.length) {
    out.push("", "**Prediction markets**");
    for (const m of b.markets.slice(0, 4)) out.push(`${m.team} at ${Math.round(m.price * 100)}¢ on ${appName(m.book)}; books say ${pct(m.fair)}. ${clock(m.startsAt, tz)}, ${m.matchup}`);
  }
  if (week && (week.entries || s.weeklyLimit)) {
    const limit = s.weeklyLimit ? ` of your ${money(s.weeklyLimit)} limit` : "";
    out.push("", `This week: ${money(week.spent)} played${limit}, ${money(week.won)} back.${s.weeklyLimit && week.spent >= s.weeklyLimit ? " You've hit your limit for the week." : ""}`);
  }
  if (b.note) out.push(b.note + ".");
  out.push("These are chances, not sure things. You place every pick.");
  return out.join("\n");
}

export async function latestBoard(ws: WorkspaceContext): Promise<Board | undefined> {
  const [r] = await ws.sql<{ day: Date | string; built_at: Date; games: number; picks: PlayerPick[]; entries: Entry[]; markets: MarketEdge[]; lines: Consensus[]; credits_used: number; credits_left: number | null; note: string | null }[]>`
    select * from sports_boards where workspace_id = ${ws.id} order by day desc limit 1`;
  if (!r) return undefined;
  return {
    day: typeof r.day === "string" ? r.day : r.day.toISOString().slice(0, 10), builtAt: new Date(r.built_at).toISOString(), games: r.games,
    picks: r.picks, entries: r.entries, markets: r.markets, lines: r.lines, creditsUsed: r.credits_used,
    ...(r.credits_left !== null ? { creditsLeft: r.credits_left } : {}), ...(r.note ? { note: r.note } : {}),
  };
}

export const sportName = (k: string) => SPORT_NAMES[k] ?? k;
