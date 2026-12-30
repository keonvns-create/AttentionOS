# Sports

The sports desk is its own space, apart from the content team: its own agent (Sports Analyst), its own room in the
office and its own records. Every afternoon it reads today's player lines from the pick'em apps and the big
sportsbooks, works out the picks the books think hit most, builds the best entries and spots Polymarket prices that
are cheaper than the books. Ask the Chief of Staff to check any pick you're looking at.

It **never places anything**. It reads public odds only and never needs your app logins. You tap every pick in.

| | |
|---|---|
| Agent | Sports Analyst (`Sp`) |
| Tier | Opt-in |
| Setup level | [Level 1](../setup/level-1.md) |
| Needs | A key from [The Odds API](https://the-odds-api.com) (`providers.odds: "theoddsapi"`, `ODDS_API_KEY`) |
| Schedule | `sports.build-board` daily at 14:23 (your time zone) |

## How it decides

- **Chance.** For each player line, it takes the big sportsbooks' over and under prices, removes their cut and
  averages them. That's the fairest public estimate of how often it hits.
- **Sleeper (your home app).** Sleeper prices each pick, so every pick comes with a **fair price**. Take it on Sleeper
  at that price or better: if the desk says -163 and Sleeper shows -150, that's good. Sleeper isn't in the odds data,
  so check its exact price with **sports_check_pick** ("is LeBron over 6.5 rebounds at -164 good?").
- **PrizePicks, Underdog, DraftKings Pick6.** Fixed payouts: a 2-pick paying 3x needs each pick to hit 57.7%. The
  desk shows which of today's picks each app posts, and its best entry with the real chance and expected return.
- **Entries and parlays.** One pick per player and one per game (picks from one game move together). Every extra
  leg makes it less likely to hit, so it shows the chance and the least an entry must pay to be worth it.
- **Polymarket.** Flags teams priced cheaper on Polymarket than the books' chance (3 points or more by default).

## Turn it on

1. Get a key at **the-odds-api.com**. The free plan covers a small slate a day; the $30 plan covers full daily slates.
2. Studio → **Settings → Connections** → **Sports odds key** → paste it.
3. Set `providers.odds: "theoddsapi"` in the workspace config, then Studio → **Settings → Modules** → **Sports**.
4. To run it now: **Agents → Sports Analyst → Find today's best picks now**.

It spreads your odds credits over the month by itself (`maxCreditsPerRun`, `runsPerDay`).

## Settings

`modules.sports.settings`: `sports` (NBA, NFL, NHL by default), `markets` per league, `homeApp` (`sleeper`), `apps`,
`books`, `exchanges` (`polymarket_us`, `kalshi`), `payouts` per app (check your app: they change), `minProb` (0.56),
`minBooks` (2), `minMarketEdge` (0.03), `maxLegs` (4), `maxPerGame` (1), `hoursAhead` (20), `maxCreditsPerRun` (60),
`runsPerDay` (1), `weeklyLimit` (0 = none), `showPicks` (8), `notify`.

## What it doesn't do yet

- Hit rates (last 5, 10, 20 games) and opponent rank, like Outlier shows. That needs a player stats source; next.
- Grading player picks for the scorecard, for the same reason. Game picks (Polymarket) are graded from final scores.
- Onyx isn't in the odds data. Its lines usually match the other apps; check one with `sports_check_pick`.
