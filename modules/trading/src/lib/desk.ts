import { enqueueRun, requestApproval } from "@attentionos/db";
import { jsonb, type WorkspaceContext } from "@attentionos/core";
import { tradingSettings } from "../settings.ts";
import { bestPlans, isCrypto, planFor, riskProblems, type Plan } from "./plan.ts";

export const PLACE_JOB = "trading.place";
export const AGENT = "trader";

export type PlanRow = {
  id: string;
  day: Date | string;
  symbol: string;
  setup: string;
  why: string;
  entry: string | number;
  stop: string | number;
  target: string | number;
  qty: number | string;
  risk_usd: string | number;
  status: "planned" | "asked" | "placed" | "skipped" | "refused";
  order_id: string | null;
  note: string | null;
  created_at: Date;
};

export function localDay(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
const iso = (d: Date | string) => (typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10));
const money = (n: number | string) => `$${Number(n).toFixed(2)}`;
/** A price: cents, or more places for coins under a dollar. */
const price = (n: number | string) => (Number(n) < 1 ? `$${Number(Number(n).toFixed(6))}` : money(n));

async function say(ws: WorkspaceContext, key: string, text: string): Promise<void> {
  if (!tradingSettings(ws.config).notify) return;
  await ws.sql`
    insert into messages (workspace_id, channel, direction, dedupe_key, ref, body, status)
    values (${ws.id}, ${ws.config.providers.notifier}, 'out', ${key}, ${null}, ${jsonb(ws.sql, { text, format: "markdown", priority: "normal" })}, 'queued')
    on conflict do nothing`;
}

export type PlanResult = { day: string; looked: number; plans: Plan[]; skipped?: "no_broker" };

/** After the close: reads daily prices for the watchlist (code only), writes up the best setups and asks for a yes on each. */
export async function planTrades(ws: WorkspaceContext, opts: { runId?: string | null } = {}): Promise<PlanResult> {
  const s = tradingSettings(ws.config);
  const day = localDay(ws.now(), ws.config.workspace.timezone);
  const broker = ws.providers.broker;
  if (!broker) return { day, looked: 0, plans: [], skipped: "no_broker" };
  const found: (Plan | null)[] = [];
  for (const sym of s.watchlist) {
    try {
      found.push(planFor(sym, await broker.dailyBars(sym, 80), s));
    } catch {
      found.push(null);
    }
  }
  const plans = bestPlans(found, s.plansPerDay);
  // On a real-money account the desk writes tickets for the owner to place himself; it asks for no yes and places nothing.
  const live = !(await broker.account().catch(() => ({ paper: true }))).paper;
  for (const p of plans) {
    const [row] = await ws.sql<{ id: string }[]>`
      insert into trading_plans (workspace_id, day, symbol, setup, why, entry, stop, target, qty, risk_usd)
      values (${ws.id}, ${day}, ${p.symbol}, ${p.setup}, ${p.why}, ${p.entry}, ${p.stop}, ${p.target}, ${p.qty}, ${p.riskUsd})
      on conflict (workspace_id, day, symbol) do nothing
      returning id`;
    const selfPlaced = live || isCrypto(p.symbol);
    if (row && selfPlaced) await ws.sql`update trading_plans set note = ${isCrypto(p.symbol) ? "Crypto: place it yourself" : "Real money: place it yourself in Alpaca"} where id = ${row.id}`;
    if (row && !selfPlaced)
      await enqueueRun(ws.sql, {
        workspaceId: ws.id, jobId: PLACE_JOB, agent: AGENT, trigger: "handoff", input: { planId: row.id },
        dedupeKey: `trading-place:${row.id}`, ...(opts.runId ? { parentRunId: opts.runId } : {}),
      });
  }
  await say(
    ws,
    `trading:plan:${day}`,
    plans.length
      ? [
          live ? `*Trading room* (your real account)` : `*Trading room* (practice money)`,
          live
            ? `${plans.length} trade ticket${plans.length === 1 ? "" : "s"} for tomorrow. Place any you want yourself in Alpaca, as a limit buy with the stop-loss and target attached. Check your daily limit first.`
            : `${plans.length} trade idea${plans.length === 1 ? "" : "s"} for tomorrow, each waiting for your yes:`, ...plans.map((p) => `• ${p.symbol}: buy ${p.qty}${isCrypto(p.symbol) ? "" : " shares"} at up to ${price(p.entry)}, stop ${price(p.stop)}, target ${price(p.target)}. Risk ${money(p.riskUsd)}. ${p.why}.${isCrypto(p.symbol) && !live ? " Crypto: place it yourself." : ""}`)].join("\n")
      : `*Trading room*: no setups on your watchlist today. Nothing to do.`,
  );
  return { day, looked: s.watchlist.length, plans };
}

async function loadPlan(ws: WorkspaceContext, planId: string): Promise<PlanRow | undefined> {
  const [row] = await ws.sql<PlanRow[]>`select * from trading_plans where workspace_id = ${ws.id} and id = ${planId}`;
  return row;
}

async function check(ws: WorkspaceContext, plan: PlanRow): Promise<string[]> {
  const broker = ws.providers.broker!;
  const s = tradingSettings(ws.config);
  const today = localDay(ws.now(), ws.config.workspace.timezone);
  const [account, positions, counted] = await Promise.all([
    broker.account(),
    broker.positions(),
    ws.sql<{ n: number }[]>`select count(*)::int as n from trading_plans where workspace_id = ${ws.id} and status = 'placed' and decided_at::date = ${today}::date`,
  ]);
  return riskProblems({
    plan: { symbol: plan.symbol, entry: Number(plan.entry), stop: Number(plan.stop), target: Number(plan.target), qty: Number(plan.qty), day: iso(plan.day) },
    account, positions, tradesToday: counted[0]?.n ?? 0, today, s,
  });
}

export type PlaceStep = { asked?: string; placed?: string; refused?: string[]; skipped?: boolean; nothing?: boolean };

/**
 * One trade: checked against the loss limits, put to the owner for a yes, checked again on his yes, then placed on
 * the paper account as a limit buy with its stop-loss and target attached.
 */
export async function placeStep(
  ws: WorkspaceContext,
  planId: string,
  approval: { ref: string; decision: string } | null | undefined,
  opts: { runId?: string | null } = {},
): Promise<PlaceStep> {
  const plan = await loadPlan(ws, planId);
  if (!plan || plan.status === "placed" || plan.status === "skipped" || plan.status === "refused") return { nothing: true };
  if (!ws.providers.broker) return { nothing: true };

  if (approval && approval.decision !== "approved") {
    await ws.sql`update trading_plans set status = 'skipped', decided_at = now() where id = ${plan.id}`;
    return { skipped: true };
  }
  const problems = await check(ws, plan);
  if (problems.length) {
    await ws.sql`update trading_plans set status = 'refused', note = ${problems.join("; ")}, decided_at = now() where id = ${plan.id}`;
    if (approval) await say(ws, `trading:refused:${plan.id}`, `*Trading room*: didn't place ${plan.symbol}. ${problems.join(". ")}.`);
    return { refused: problems };
  }
  if (!approval) {
    const { approval: ap } = await requestApproval(ws.sql, ws.id, {
      kind: "spend", subjectType: "trade_plan", subjectId: plan.id, agent: AGENT, runId: opts.runId ?? null,
      summary: `Buy ${plan.qty} ${plan.symbol} at up to ${money(plan.entry)} (practice money)`,
      preview: {
        text: [
          `${plan.symbol}: buy ${plan.qty} shares at up to ${money(plan.entry)}`,
          `Stop-loss ${money(plan.stop)}, take-profit ${money(plan.target)}`,
          `Most it can lose at the stop: ${money(plan.risk_usd)}`,
          `Why: ${plan.why}.`,
        ].join("\n"),
        howItWorks: "On your yes it's checked again against your loss limits, then placed on your Alpaca practice account for today only. It can't trade real money.",
      },
    });
    await ws.sql`update trading_plans set status = 'asked' where id = ${plan.id}`;
    return { asked: ap.ref };
  }
  const order = await ws.providers.broker.placeBracket({
    symbol: plan.symbol, qty: Number(plan.qty), limit: Number(plan.entry), stop: Number(plan.stop), target: Number(plan.target), clientId: `aos-${plan.id}`,
  });
  await ws.sql`update trading_plans set status = 'placed', order_id = ${order.id}, decided_at = now() where id = ${plan.id}`;
  await say(ws, `trading:placed:${plan.id}`, `*Trading room*: placed your practice trade. Buy ${plan.qty} ${plan.symbol} at up to ${money(plan.entry)}, stop ${money(plan.stop)}, target ${money(plan.target)}.`);
  return { placed: order.id };
}

export type Desk = {
  account?: { equity: number; dayChange: number; cash: number; buyingPower: number; paper: boolean };
  positions: { symbol: string; qty: number; value: number; unrealized: number }[];
  plans: PlanRow[];
  error?: string;
};

export async function readDesk(ws: WorkspaceContext): Promise<Desk> {
  const plans = await ws.sql<PlanRow[]>`select * from trading_plans where workspace_id = ${ws.id} order by created_at desc limit 15`;
  const broker = ws.providers.broker;
  if (!broker) return { positions: [], plans, error: "No brokerage connected" };
  try {
    const [a, pos] = await Promise.all([broker.account(), broker.positions()]);
    return {
      account: { equity: a.equity, dayChange: Math.round((a.equity - a.lastEquity) * 100) / 100, cash: a.cash, buyingPower: a.buyingPower, paper: a.paper },
      positions: pos.map((p) => ({ symbol: p.symbol, qty: p.qty, value: p.value, unrealized: p.unrealized })),
      plans,
    };
  } catch (err) {
    return { positions: [], plans, error: (err as Error).message };
  }
}

/** The morning brief before the open: the practice account, what you hold, and what's waiting for your yes. */
export async function morningBrief(ws: WorkspaceContext): Promise<boolean> {
  const d = await readDesk(ws);
  if (!d.account) return false;
  const s = tradingSettings(ws.config);
  const waiting = d.plans.filter((p) => p.status === "asked");
  const lines = [
    d.account.paper ? `*Trading room* (practice money)` : `*Trading room* (your real account, read only)`,
    `Account ${money(d.account.equity)}, ${d.account.dayChange >= 0 ? "up" : "down"} ${money(Math.abs(d.account.dayChange))} since yesterday. Daily loss limit ${money(s.dailyLossLimit)}.`,
  ];
  if (d.positions.length) lines.push("Holding:", ...d.positions.map((p) => `• ${p.symbol}: ${p.qty} shares, ${p.unrealized >= 0 ? "up" : "down"} ${money(Math.abs(p.unrealized))}`));
  if (waiting.length) lines.push(`${waiting.length} trade${waiting.length === 1 ? "" : "s"} waiting for your yes in Approvals.`);
  await say(ws, `trading:morning:${localDay(ws.now(), ws.config.workspace.timezone)}`, lines.join("\n"));
  return true;
}
