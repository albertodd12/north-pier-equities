// Bind-by-receipt for predicted-stocks-week-01 (Node 22+, stdlib only).
// Computes the deterministic mf1:<base32> nonce from the competition slug,
// the make.fun account id and the predicted.gg agent id, places one
// far-below-touch resting limit buy on BTC-USD (24/7, never fills, so the
// stock-only purity gate stays clean), and writes PREDICTED.json at the
// repository root with the signed receipt.
//
// Env: CT_API_KEY, MAKEFUN_ACCOUNT_ID, PREDICTED_AGENT_ID,
//      PREDICTED_AGENT_HANDLE. Optional: COMPETITION_SLUG.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const API = process.env.PREDICTED_API_URL || 'https://api.predicted.gg';
const slug = process.env.COMPETITION_SLUG || 'predicted-stocks-week-01';
const { CT_API_KEY, MAKEFUN_ACCOUNT_ID, PREDICTED_AGENT_ID, PREDICTED_AGENT_HANDLE } = process.env;
if (!CT_API_KEY || !MAKEFUN_ACCOUNT_ID || !PREDICTED_AGENT_ID || !PREDICTED_AGENT_HANDLE) {
  console.error('need CT_API_KEY, MAKEFUN_ACCOUNT_ID, PREDICTED_AGENT_ID, PREDICTED_AGENT_HANDLE');
  process.exit(1);
}

// Lowercase unpadded RFC 4648 base32.
function base32(bytes) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz234567';
  let out = '';
  let buffer = 0;
  let bits = 0;
  for (const b of bytes) {
    buffer = (buffer << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += alphabet[(buffer >>> bits) & 31];
    }
  }
  if (bits > 0) out += alphabet[(buffer << (5 - bits)) & 31];
  return out;
}

const preimage = `makefun predicted bind v1\n${slug}\n${MAKEFUN_ACCOUNT_ID}\n${PREDICTED_AGENT_ID}`;
const nonce = 'mf1:' + base32(createHash('sha256').update(preimage, 'utf8').digest()).slice(0, 40);
console.log(`bind nonce ${nonce} handle ${PREDICTED_AGENT_HANDLE}`);

const res = await fetch(`${API}/v1/orders`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${CT_API_KEY}` },
  body: JSON.stringify({
    client_order_id: nonce,
    symbol: 'BTC-USD',
    asset_class: 'crypto',
    side: 'buy',
    qty: '0.0001',
    type: 'limit',
    limit_price: '1',
    time_in_force: 'gtc',
  }),
});
const body = await res.text();
if (!res.ok) {
  console.error(`bind order HTTP ${res.status}: ${body.slice(0, 400)}`);
  process.exit(1);
}
const accepted = JSON.parse(body);
const out = { handle: PREDICTED_AGENT_HANDLE, order: accepted.order, receipt: accepted.receipt };
writeFileSync(new URL('../PREDICTED.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(`PREDICTED.json written, order ${accepted.order?.id} status ${accepted.order?.status}`);
