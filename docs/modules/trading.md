# Trading desk

In its own Trading room. After each US market close (`trading.plan`, 1:23 pm Pacific, weekdays) it reads daily
prices from Alpaca for the `watchlist` and writes up the best setups, long only: a close above the 20-day high, or a
close back above the 20-day average while it's above the 50-day. Each is a ticket: a limit buy just above the close, a
stop-loss 1.5 average daily ranges under it (or the 5-day low), a target `rewardRisk` times the risk above, and a size
that loses at most `maxLossPerTrade` at the stop, capped by `maxPositionUsd`.

- **Real account** (`ALPACA_ACCOUNT=live`): the desk only reads the account. Tickets go to the owner's chat and he
  places each one himself in Alpaca. Nothing is ever placed from here.
- **Practice account** (default, paper keys): each ticket waits for his yes in Approvals (`trading.place`). On yes,
  code checks it again (daily loss limit, trades per day, size, buying power, already holding it) and places it on
  the paper account as a day limit buy with the stop-loss and target attached.
- **Morning brief** (`trading.morning`, 6:07 am Pacific): the account, today's change, holdings, and what waits.

Setup: `providers.broker: alpaca`, `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY`, and `ALPACA_ACCOUNT` (`live` or empty).
