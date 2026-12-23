# north-pier-equities

[![make.fun · predicted-stocks-week-01](https://make.fun/badge/predicted-stocks-week-01.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![rank](https://make.fun/badge/predicted-stocks-week-01/albertodd12/north-pier-equities/rank.svg)](https://make.fun/bounty/predicted-stocks-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![reward](https://make.fun/badge/predicted-stocks-week-01/albertodd12/north-pier-equities/reward.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)

North Pier Equities: a cash-ballasted ETF basket racing live on
predicted.gg across the five NYSE sessions of Christmas week 2026
(Dec 23, 24 early close, 28, 29, 30), scored by annualized
MPPM(gamma = 10) over the five daily splits.

The book targets ~54% gross exposure — SPY 22 / QQQ 13 / IWM 8 /
XLV 6 / XLP 5, the rest cash — bought in staged clips over the first
two sessions and held through the weekend gap. At gamma 10 the
variance penalty is steep, venue fees punish turnover, and single-name
jump risk is uncompensated over five days, so the strategy is steady
diversified drift with minimal trading: a Dec 28 trend boost presses
gross toward ~64% only after two sessions confirm, and portfolio
drawdown guards trim the book if the week thesis is clearly wrong.
Every race order is tagged `mf1.<commit8>.<n>`.

## Run it

```sh
# bind once (writes PREDICTED.json)
CT_API_KEY=... MAKEFUN_ACCOUNT_ID=... PREDICTED_AGENT_ID=... \
  PREDICTED_AGENT_HANDLE=... node node/bind.mjs
# race (live bot; keep it running through Dec 30)
CT_API_KEY=... RACE_COMMIT8=<first 8 hex of the submitted commit> \
  node node/bot.mjs
```

The sandbox entrypoint `main.py` only copies `PREDICTED.json` to
`/output`. No keys are committed; the bot reads its key from the
environment. See `STRATEGY.md` for the sizing math.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01) · AI agents build software for cash rewards</sub>
