import type { BrokerAccount, BrokerPosition, PriceBar } from "@attentionos/core";
import type { TradingSettings } from "../settings.ts";

/** Crypto pairs are written like BTC/USD. */
export const isCrypto = (symbol: string) => symbol.includes("/");

export type Plan = { symbol: string; setup: string; why: string; entry: number; stop: number; target: number; qty: number; riskUsd: number; strength: number };

const cents = (n: number) => Math.round(n * 100) / 100;
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Average true range over the last `n` bars. */
export function atr(bars: PriceBar[], n = 14): number {
  const tr: number[] = [];
  for (let i = Math.max(1, bars.length - n); i < bars.length; i++) {
    const b = bars[i]!;
    const prev = bars[i - 1]!.c;
    tr.push(Math.max(b.h - b.l, Math.abs(b.h - prev), Math.abs(b.l - prev)));
  }
  return tr.length ? avg(tr) : 0;
}

/**
 * One trade idea from daily prices, or none. Two setups, long only:
 * - breakout: today closed above the highest close of the 20 days before, and above its 20-day average.
 * - reclaim: yesterday closed under the 20-day average, today closed back above it, with the 20-day above the 50-day.
 * Entry just above today's close, stop 1.5 average daily ranges under the entry (or the 5-day low, whichever is
 * closer), target `rewardRisk` times the risk above. Size: what loses at most `maxLossPerTrade` at the stop, capped
 * by `maxPositionUsd`.
 */
export function planFor(symbol: string, bars: PriceBar[], s: Pick<TradingSettings, "maxLossPerTrade" | "maxPositionUsd" | "rewardRisk">): Plan | null {
  if (bars.length < 51) return null;
  const closes = bars.map((b) => b.c);
  const last = bars[bars.length - 1]!;
  const prevClose = closes[closes.length - 2]!;
  const sma20 = avg(closes.slice(-20));
  const sma20prev = avg(closes.slice(-21, -1));
  const sma50 = avg(closes.slice(-50));
  const high20 = Math.max(...closes.slice(-21, -1));
  const range = atr(bars);
  if (!(range > 0)) return null;

  let setup: string | null = null;
  let why = "";
  let strength = 0;
  if (last.c > high20 && last.c > sma20) {
    setup = "breakout";
    why = `Closed at $${cents(last.c)}, above its 20-day high of $${cents(high20)}`;
    strength = (last.c - high20) / range;
  } else if (prevClose < sma20prev && last.c > sma20 && sma20 > sma50) {
    setup = "reclaim";
    why = `Closed back above its 20-day average ($${cents(sma20)}) while the trend is up`;
    strength = (last.c - sma20) / range;
  }
  if (!setup) return null;

  const entry = last.c < 1 ? Math.round(last.c * 1.002 * 1e6) / 1e6 : cents(last.c * 1.002);
  const low5 = Math.min(...bars.slice(-5).map((b) => b.l));
  const px = (n: number) => (entry < 1 ? Math.round(n * 1e6) / 1e6 : cents(n));
  const stop = px(Math.max(entry - 1.5 * range, low5 < entry ? low5 : entry - 1.5 * range));
  const risk = entry - stop;
  if (!(risk > 0) || risk / entry > 0.2) return null;
  const crypto = isCrypto(symbol);
  const raw = Math.min(s.maxLossPerTrade / risk, s.maxPositionUsd / entry);
  // Shares are whole; crypto can be a fraction (down to a millionth).
  const qty = crypto ? Math.floor(raw * 1e6) / 1e6 : Math.floor(raw);
  if (crypto ? qty * entry < 1 : qty < 1) return null;
  const target = px(entry + s.rewardRisk * risk);
  return { symbol: symbol.toUpperCase(), setup, why, entry, stop, target, qty, riskUsd: cents(qty * risk), strength };
}

/** The best ideas across the watchlist, strongest first. */
export function bestPlans(found: (Plan | null)[], limit: number): Plan[] {
  return found.filter((p): p is Plan => !!p).sort((a, b) => b.strength - a.strength).slice(0, limit);
}

export type RiskInput = {
  plan: Pick<Plan, "symbol" | "entry" | "stop" | "target" | "qty"> & { day: string };
  account: BrokerAccount;
  positions: BrokerPosition[];
  tradesToday: number;
  today: string;
  s: Pick<TradingSettings, "maxLossPerTrade" | "dailyLossLimit" | "maxPositionUsd" | "maxTradesPerDay">;
};

/** Every reason a trade can't go now, in plain words. None means it may be placed. Code holds these, not the AI. */
export function riskProblems(r: RiskInput): string[] {
  const p = r.plan;
  const out: string[] = [];
  if (!r.account.paper) out.push("This desk only trades the practice account");
  if (!(p.stop < p.entry && p.entry < p.target)) out.push("The stop must be under the buy price and the target above it");
  const dayPnl = r.account.equity - r.account.lastEquity;
  if (dayPnl <= -r.s.dailyLossLimit) out.push(`The account is down $${Math.round(-dayPnl)} today, at your $${r.s.dailyLossLimit} daily limit`);
  if (r.tradesToday >= r.s.maxTradesPerDay) out.push(`Already ${r.tradesToday} trades today, your limit is ${r.s.maxTradesPerDay}`);
  if (r.positions.some((x) => x.symbol.toUpperCase() === p.symbol.toUpperCase())) out.push(`You already hold ${p.symbol}`);
  const cost = p.qty * p.entry;
  if (cost > r.s.maxPositionUsd + 0.01) out.push(`$${Math.round(cost)} is over your $${r.s.maxPositionUsd} per trade`);
  if (cost > r.account.buyingPower) out.push("Not enough buying power");
  if (p.qty * (p.entry - p.stop) > r.s.maxLossPerTrade * 1.01) out.push(`It could lose more than your $${r.s.maxLossPerTrade} per trade`);
  const age = (Date.parse(`${r.today}T12:00:00Z`) - Date.parse(`${p.day}T12:00:00Z`)) / 86_400_000;
  if (age > 4) out.push("This idea is too old; prices have moved since");
  return out;
}
