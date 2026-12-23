// Crypto market snapshot. Data: web3coverage.com (free, read-only MCP endpoint, no key).
const fs = require('fs');
const crypto = require('crypto');
const MCP = 'https://web3coverage.com/mcp';
const UTM = 'utm_source=github&utm_medium=addon&utm_campaign=action';

async function call(name, args) {
  const r = await fetch(MCP, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'user-agent': 'web3coverage-github-action/1' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw new Error(name + ': HTTP ' + r.status);
  const j = await r.json();
  if (j.error) throw new Error(name + ': ' + j.error.message);
  const data = j.result && j.result.structuredContent;
  if (!data) throw new Error(name + ': ' + ((j.result && j.result.content && j.result.content[0] && j.result.content[0].text) || 'no data'));
  return data;
}
const num = (v) => typeof v === 'number' && isFinite(v);
// Prices under $1 get four significant digits without an exponent, for example $0.0000003215.
const small = (v) => (v > 0 ? v.toFixed(Math.min(20, 3 - Math.floor(Math.log10(v)))) : '0');
const usd = (v) => (!num(v) ? '' : v >= 1000 ? '$' + Math.round(v).toLocaleString('en-US') : '$' + (v >= 1 ? v.toFixed(2) : small(v)));
const big = (v) => (v >= 1e12 ? '$' + (v / 1e12).toFixed(2) + 'T' : '$' + (v / 1e9).toFixed(1) + 'B');
const pct = (v) => (num(v) ? (v > 0 ? '+' : '') + v.toFixed(2) + '%' : '');
const zone = (n) => (n <= 25 ? 'Extreme fear' : n <= 46 ? 'Fear' : n <= 54 ? 'Neutral' : n <= 75 ? 'Greed' : 'Extreme greed');
const link = (u) => u.replace(/utm_source=[^)\s]*/, UTM);

function setOutput(name, value) {
  const f = process.env.GITHUB_OUTPUT;
  if (!f) return;
  const d = 'w3c_' + crypto.randomBytes(8).toString('hex');
  fs.appendFileSync(f, name + '<<' + d + '\n' + value + '\n' + d + '\n');
}

(async () => {
  const symbols = (process.env.INPUT_SYMBOLS || 'BTC,ETH,SOL').split(',').map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z0-9]{1,10}$/.test(s)).slice(0, 50);
  const marker = (process.env.INPUT_MARKER || 'CRYPTO').replace(/[^A-Za-z0-9_-]/g, '') || 'CRYPTO';
  if (!symbols.length) throw new Error('No valid symbols in the input, use tickers such as BTC,ETH,SOL');
  const [prices, market] = await Promise.all([call('get_crypto_prices', { symbols }), call('get_market_overview', {})]);
  if (prices.not_found && prices.not_found.length) console.log('::warning::Not in the top 100 coins: ' + prices.not_found.join(', '));
  const rows = prices.coins.map((c) => '| [' + c.symbol + '](' + link(c.url) + ') | ' + usd(c.price_usd) + ' | ' + pct(c.change_24h_pct) + ' | ' + pct(c.change_7d_pct) + ' |');
  const fg = market.fear_greed_index;
  const line = [
    num(market.total_market_cap_usd) && 'Market cap ' + big(market.total_market_cap_usd),
    num(market.btc_dominance_pct) && 'BTC dominance ' + market.btc_dominance_pct + '%',
    num(fg) && 'Fear and Greed ' + fg + ' (' + zone(fg) + ')',
  ].filter(Boolean).join(' · ');
  const md = [
    '| Coin | Price | 24h | 7d |',
    '|---|---:|---:|---:|',
    ...rows,
    '',
    ...(line ? [line, ''] : []),
    'Updated ' + prices.updated_utc.slice(0, 16).replace('T', ' ') + ' UTC · Data: [web3coverage](https://web3coverage.com/en/charts?' + UTM + ')',
  ].join('\n');
  let changed = false;
  const file = process.env.INPUT_FILE;
  if (file) {
    const a = '<!-- ' + marker + ':START -->', b = '<!-- ' + marker + ':END -->';
    const src = fs.readFileSync(file, 'utf8');
    const i = src.indexOf(a), k = src.indexOf(b);
    if (i < 0 || k < i) throw new Error('Markers ' + a + ' and ' + b + ' not found in ' + file);
    const out = src.slice(0, i + a.length) + '\n' + md + '\n' + src.slice(k);
    if (out !== src) { fs.writeFileSync(file, out); changed = true; }
  }
  setOutput('markdown', md);
  setOutput('json', JSON.stringify({ prices, market }));
  setOutput('fear_greed', num(fg) ? String(fg) : 'n/a'); // an empty value would count as 0 in workflow expressions
  setOutput('changed', String(changed));
  console.log(md);
})().catch((e) => { console.error('::error::' + e.message); process.exit(1); });
