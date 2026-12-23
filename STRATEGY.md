# North Pier Equities — strategy notes

Competition: predicted-stocks-week-01. Paper equity $100,000 on
predicted.gg, US equities only, five NYSE sessions: Wed Dec 23, Thu
Dec 24 (13:00 ET early close), Mon Dec 28, Tue Dec 29, Wed Dec 30
2026. Score: annualized MPPM(gamma = 10) over the five daily splits
(252 trading days/year). Paid places (top 25) require MPPM > 0, the
zero-excess-return cash par floor. Hard gates: fresh agent (Genesis
Lock), stock fills only, at least 10 window fills, at least 80% of
accepted orders tagged `mf1.<commit8>.<n>`, no liquidation.

## Why this shape

MPPM at gamma 10 is approximately, per day,

    w * mu - (gamma/2) * w^2 * sigma^2 - fees

with w the gross exposure fraction. A diversified ETF basket has
daily sigma near 0.85%, so the variance term is about 3.6 bp/day at
w = 1 and scales with w^2. The gamma-10 optimum is
w* = mu / (gamma * sigma^2): at a Christmas-week drift prior of
4 bp/day w* is ~0.55, at 7 bp/day ~0.97, at zero drift any exposure
loses to cash. The bot therefore starts at w = 0.54 — near-optimal
for a modest seasonal drift, still positive in a flat-to-up week —
and only presses to ~0.64 on Dec 28 if equity and SPY both confirm
the drift after two sessions. That conditional press is the cheap
way to buy the right tail: it spends variance budget only after the
market has shown its hand.

Single names are excluded on purpose. A mega-cap at 2.5-3.5% daily
vol carries 9-16x the variance penalty per dollar of SPY for no
reliable extra drift over five days, and one earnings or headline
jump can erase the week. The basket (SPY 22 / QQQ 13 / IWM 8 /
XLV 6 / XLP 5) keeps equity beta diversified across large, growth,
small-cap and defensive sleeves; the defensive XLV/XLP weight trims
basket sigma, which gamma 10 rewards quadratically.

## Fees and turnover

The venue charges roughly 10 bp per fill (observed in the sister
crypto race; the bot logs realized fees per order). Fees depend on
total notional traded, not clip count, so splitting entry into
$4,000 clips to clear the 10-fill gate and respect the venue volume
cap is free. But a full round trip of a 54% book costs ~11 bp of
capital — about 2.2 bp/day of drag — so the bot buys once, holds
through the Dec 24 -> 28 gap (flattening to dodge gap variance
costs more in fees than the variance saved), and does not sell into
the Dec 30 close. There are no stop-losses: they realize losses,
pay fees twice, and the MPPM variance penalty is symmetric. The
only exits are portfolio guards: trim to half book below -1.2%
equity drawdown, quarter book below -2%, where the week's drift
thesis is clearly wrong and variance reduction dominates.

## Schedule

All times UTC (NYSE is on EST, UTC-5):

- Dec 23 14:45-21:00 — ramp 35% -> 65% of target, clips every tick
  (5 min), skipping the first 15 minutes of opening noise.
- Dec 24 14:45-18:00 — ramp 65% -> 100% before the early close.
- Dec 28 — trend boost check, then hold.
- Dec 29-30 — hold; rebalance only if a sleeve drifts >3pp, which
  the $600 minimum-trade threshold mostly prevents.

Expected fills: roughly 15-25 tagged buy clips on entry, a handful
more if the boost arms. Expected fee drag: ~5-6 bp of capital total.

## Risks

A sharp down week (e.g. -2% basket) at 54% gross costs about -1.1%
equity and a deeply negative MPPM; cash would have won. That is the
priced risk of competing for a paid place instead of tying par.
The guards cap the left tail, the cash ballast halves it, and the
boost never arms into weakness.
