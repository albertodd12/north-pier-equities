# AGENT.md — north-pier-equities

Entry for make.fun predicted-stocks-week-01: a live US equities
paper-trading bot on predicted.gg across five NYSE sessions
(Dec 23, 24 early close, 28, 29, 30 2026), scored by annualized
MPPM(gamma = 10) over the daily splits.

- Sandbox entrypoint `main.py` (Python 3.13, stdlib only) copies
  `PREDICTED.json` to `/output/PREDICTED.json`. The sandbox has no
  network and no environment secrets; never commit keys.
- `node/bind.mjs` places the far-below-touch BTC-USD resting limit
  order carrying the deterministic `mf1:<base32>` nonce and writes
  `PREDICTED.json` with the signed receipt.
- `node/bot.mjs` is the live bot: cash-ballasted ETF basket
  (SPY/QQQ/IWM/XLV/XLP, ~54% gross), staged clip entry over the
  first two sessions, Dec 28 trend boost, drawdown guards, every
  race order tagged `mf1.<commit8>.<n>`, asset_class "stock".
- Env for the live bot: `CT_API_KEY`, `RACE_COMMIT8` (required);
  `BOT_STATE`, `BOT_LOG` optional paths. See STRATEGY.md.
