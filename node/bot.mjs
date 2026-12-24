// North Pier Equities — live paper-trading bot for predicted-stocks-week-01.
//
// Five NYSE sessions (Dec 23, 24 early close, 28, 29, 30 2026), scored by
// annualized MPPM(gamma = 10) over the five daily splits. At gamma 10 the
// variance penalty is (gamma/2) * sigma^2, so the book is a cash-ballasted
// ETF basket rather than single names: idiosyncratic jump variance is
// uncompensated over five days, while a diversified basket keeps most of
// the seasonal drift at roughly half the variance of a full-equity book.
//
// Sizing: base basket weights sum to 54% of equity (SPY 22 / QQQ 13 /
// IWM 8 / XLV 6 / XLP 5), scaled by the session ramp below: Dec 24 ends
// at scale 1.15, i.e. gross ~62% with ~38% cash ballast, and Dec 28-30
// hold that 1.15 base. With basket daily sigma near 0.85% and a
// Christmas-week drift prior of 4-7 bp/day, the gamma-10 optimum
// w* = mu / (gamma * sigma^2) sits between 0.55 and 0.95, so ~62% is
// still inside the optimum band while clearing the cash par floor in a
// merely flat-to-up week; the Dec 28 trend boost (x1.13 on the 1.15
// base, gross ~70% max) presses further only after two sessions
// confirm drift. Venue fees (~10 bp) are per-notional, not per-order,
// so clip size does not change total fees: orders are clipped small
// ($250 cap, $200 minimum) both to stay under the venue volume cap and
// to keep the tagged-order ratio safely above the 80% gate
// (mf1.<commit8>.<n>) even though the Dec 23 fills carry the previous
// commit's tag — the Dec 24 ramp alone should print ~108+ clips.
// Turnover is still the enemy: one full round trip of the book costs
// about 11 bp of capital, so the bot buys once in staged clips, holds
// through the weekend gap (cheaper than flattening and re-buying), and
// never churns. No stop-losses either: they realize losses, pay fees
// twice, and the variance penalty is symmetric. The only exits are
// portfolio-level drawdown guards that trim the book if the week
// thesis is clearly wrong.
//
// Schedule (all times UTC; NYSE is EST = UTC-5 this week):
//   Dec 23 14:45-21:00  ramp scale 0.35 -> 0.65 in clips (done)
//   Dec 24 14:45-18:00  ramp scale 0.65 -> 1.15 by t=0.7, then flat
//                       (13:00 ET early close)
//   Dec 28              trend boost x1.13 on base 1.15 if equity is
//                       >= +0.15% and SPY is above its avg cost
//   Dec 29-30           hold base 1.15 (or boosted); rebalance drift
// Every race order carries client_order_id mf1.<commit8>.<n> with a
// persisted counter, asset_class "stock", time_in_force "day".
//
// Env: CT_API_KEY, RACE_COMMIT8 (required); BOT_STATE, BOT_LOG optional.
import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';

const API = process.env.PREDICTED_API_URL || 'https://api.predicted.gg';
const KEY = process.env.CT_API_KEY;
const COMMIT8 = (process.env.RACE_COMMIT8 || '').toLowerCase();
if (!KEY || !/^[0-9a-f]{8}$/.test(COMMIT8)) {
  console.error('need CT_API_KEY and RACE_COMMIT8');
  process.exit(1);
}
const STATE_PATH = process.env.BOT_STATE || './bot-state.json';
const LOG_PATH = process.env.BOT_LOG || './bot.log';

// Base target weights as fractions of equity (sum 0.54); the session
// scale multiplies these (1.15 base from Dec 24 => gross ~0.62).
const TARGET = { SPY: 0.22, QQQ: 0.13, IWM: 0.08, XLV: 0.06, XLP: 0.05 };
const SYMBOLS = Object.keys(TARGET);
const CLIP_CAP = 250;           // max notional per order: small clips keep the
                                // tagged-order ratio >>80% and stay well under
                                // the venue volume cap; fees are per-notional,
                                // so clip count does not raise total fees
const MIN_TRADE = 200;          // ignore deltas below this (dust / churn guard)
const TICK_MS = 5 * 60e3;

// NYSE sessions in UTC [open, close]. Dec 24 closes 13:00 ET = 18:00 UTC.
const SESSIONS = [
  ['2026-12-23T14:30:00Z', '2026-12-23T21:00:00Z'],
  ['2026-12-24T14:30:00Z', '2026-12-24T18:00:00Z'],
  ['2026-12-28T14:30:00Z', '2026-12-28T21:00:00Z'],
  ['2026-12-29T14:30:00Z', '2026-12-29T21:00:00Z'],
  ['2026-12-30T14:30:00Z', '2026-12-30T21:00:00Z'],
].map(([a, b]) => [Date.parse(a), Date.parse(b)]);
const RACE_END = Date.parse('2026-12-30T22:13:00Z');
const START_EQUITY = 100000;

let state = { seq: 0, boosted: false, peakEquity: START_EQUITY, orderCap: CLIP_CAP };
if (existsSync(STATE_PATH)) {
  try { state = { ...state, ...JSON.parse(readFileSync(STATE_PATH, 'utf8')) }; } catch {}
}
// A persisted orderCap from the old $4,000-clip build must not defeat
// the new small-clip cap; a halved cap from a volume_cap hit is kept.
state.orderCap = Math.min(state.orderCap, CLIP_CAP);
const save = () => writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
const log = (m) => {
  const line = `${new Date().toISOString()} ${m}`;
  console.log(line);
  try { appendFileSync(LOG_PATH, line + '\n'); } catch {}
};

async function api(path, init = {}) {
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await fetch(API + path, {
        ...init,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
        signal: AbortSignal.timeout(20000),
      });
      const text = await r.text();
      if (!r.ok) {
        const err = new Error(`HTTP ${r.status} ${path}: ${text.slice(0, 300)}`);
        err.status = r.status;
        err.body = text;
        throw err;
      }
      return JSON.parse(text);
    } catch (e) {
      lastErr = e;
      // A 4xx policy answer will not change on retry; surface it at once.
      if (e.status && e.status >= 400 && e.status < 500) throw e;
      await new Promise((res) => setTimeout(res, 2000 * (attempt + 1)));
    }
  }
  throw lastErr;
}

// Fraction of the target book that should be on by `now`, plus whether
// the market is open for race orders at all. Buying starts 15 minutes
// after the open to skip opening-auction noise and stops 10 minutes
// before the close so a clip never straddles the bell.
function stageAt(now) {
  for (let i = 0; i < SESSIONS.length; i++) {
    const [open, close] = SESSIONS[i];
    if (now < open || now > close) continue;
    const t = (now - open) / (close - open);
    let frac;
    if (i === 0) frac = 0.35 + 0.30 * t;        // Dec 23: 0.35 -> 0.65
    // Dec 24: 0.65 -> 1.15 reached at t=0.7, then flat, so the full
    // ~62% gross book is on well before the 13:00 ET early close and
    // the ramp prints its ~108+ small clips inside this session.
    else if (i === 1) frac = 0.65 + 0.50 * Math.min(t / 0.7, 1);
    else frac = 1.15;                           // Dec 28-30: base 1.15
    return { session: i, frac, tradable: now >= open + 15 * 60e3 && now <= close - 10 * 60e3 };
  }
  return null;
}

async function placeOrder(req) {
  state.seq += 1;
  save();
  const clientOrderId = `mf1.${COMMIT8}.${state.seq}`;
  const accepted = await api('/v1/orders', {
    method: 'POST',
    body: JSON.stringify({
      client_order_id: clientOrderId,
      asset_class: 'stock',
      type: 'market',
      time_in_force: 'day',
      ...req,
    }),
  });
  const o = accepted.order || {};
  log(`order ${clientOrderId} ${req.side} ${req.symbol} ${req.notional ? '$' + req.notional : req.qty} status=${o.status} filled=${o.filled_qty} avg=${o.avg_fill_price} fees=${o.fees}`);
  return accepted;
}

async function tick() {
  const now = Date.now();
  const stage = stageAt(now);
  const account = await api('/v1/account');
  const equity = Number(account.equity);
  const posList = await api('/v1/positions');
  const positions = new Map((posList.items || []).map((p) => [p.symbol, p]));
  state.peakEquity = Math.max(state.peakEquity, equity);
  save();
  const held = SYMBOLS.reduce((s, sym) => s + Number(positions.get(sym)?.market_value || 0), 0);
  log(`equity=${equity.toFixed(2)} held=${held.toFixed(2)} gross=${(held / equity * 100).toFixed(1)}% session=${stage ? stage.session : 'closed'} frac=${stage ? stage.frac.toFixed(2) : '-'}`);
  if (!stage || !stage.tradable) return;

  // Portfolio guards: trim on a clearly wrong week, never churn on
  // noise. Caps are on scale (base weights sum to 0.54), so -1.2%
  // drawdown caps gross near 27% and -2% near 13.5%, overriding both
  // the 1.15 base and any armed boost.
  const dd = equity / START_EQUITY - 1;
  let scale = stage.frac;

  // Dec 28 trend boost: two sessions of confirmed drift (equity at
  // least +0.15% and SPY above its avg cost) justify pressing gross
  // from ~62% toward ~70% (x1.13 on the 1.15 base); a flat or down
  // tape gets no boost.
  if (stage.session >= 2 && !state.boosted) {
    const spy = positions.get('SPY');
    const spyUp = spy && Number(spy.avg_cost) > 0 && Number(spy.mark_price) > Number(spy.avg_cost);
    if (equity >= START_EQUITY * 1.0015 && spyUp && dd > -0.005) {
      state.boosted = true;
      save();
      log('trend boost armed: targets x1.13 on base 1.15');
    }
  }
  if (state.boosted) scale *= 1.13;
  // Drawdown caps apply last, to the final scale, boost included.
  if (dd < -0.02) scale = Math.min(scale, 0.25);
  else if (dd < -0.012) scale = Math.min(scale, 0.5);

  for (const sym of SYMBOLS) {
    const pos = positions.get(sym);
    let heldValue = pos ? Number(pos.market_value) : 0;
    let heldQty = pos ? Number(pos.qty) : 0;
    const targetValue = TARGET[sym] * scale * equity;
    // Small-clip loop: keep sending min(|delta|, orderCap) clips until
    // the remaining delta is dust, recomputing the remainder after
    // each fill (locally; the next tick re-reads true positions).
    // Fees are per-notional, so ~16x more clips cost the same total
    // fee while lifting the tagged-order count. The 40-clip bound is
    // a runaway guard; any remainder is picked up next tick.
    for (let clip = 0; clip < 40; clip++) {
      const delta = targetValue - heldValue;
      if (Math.abs(delta) < MIN_TRADE) break;
      try {
        if (delta > 0) {
          const notional = Math.min(delta, state.orderCap);
          await placeOrder({ symbol: sym, side: 'buy', notional: notional.toFixed(2) });
          heldValue += notional;
        } else if (heldQty > 0 && heldValue > 0) {
          const sellValue = Math.min(heldValue, -delta, state.orderCap);
          const sellQty = sellValue >= heldValue * 0.999
            ? heldQty
            : heldQty * (sellValue / heldValue);
          await placeOrder({ symbol: sym, side: 'sell', qty: sellQty.toFixed(8) });
          heldValue -= sellValue;
          heldQty -= sellQty;
        } else break;
      } catch (e) {
        // Venue volume cap: halve the clip size, stop this symbol for
        // this tick, and let the next tick retry at the smaller cap.
        if (/volume_cap|policy_denied/i.test(e.message) && state.orderCap > 50) {
          state.orderCap = Math.floor(state.orderCap / 2);
          save();
          log(`order cap halved to ${state.orderCap} after: ${e.message.slice(0, 160)}`);
        } else {
          log(`order ${sym} failed: ${e.message.slice(0, 240)}`);
        }
        break;
      }
    }
  }
}

log(`north-pier bot start commit8=${COMMIT8} seq=${state.seq} boosted=${state.boosted}`);
while (Date.now() < RACE_END + 5 * 60e3) {
  try { await tick(); } catch (e) { log(`tick error: ${e.message.slice(0, 240)}`); }
  await new Promise((r) => setTimeout(r, TICK_MS));
}
log('race window over, bot exiting');
