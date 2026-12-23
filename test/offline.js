// Offline tests: runs index.js as the action does, with fetch replaced by canned answers. Run: node test/offline.js
const { spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cma-'));
const mock = path.join(dir, 'mock.js');
fs.writeFileSync(mock, "const c=JSON.parse(process.env.CASE);globalThis.fetch=async(u,o)=>{if(c.net)throw new TypeError('fetch failed');const n=JSON.parse(o.body).params.name;const b=n==='get_crypto_prices'?c.prices:c.market;return{ok:!c.status,status:c.status||200,json:async()=>b&&b.raw?b.raw:{result:{structuredContent:b}}}}");
const coin = (o) => Object.assign({ symbol: 'BTC', price_usd: 45332, change_24h_pct: 1.34, change_7d_pct: -1.68, url: 'https://web3coverage.com/en/coin/bitcoin?utm_source=mcp&utm_medium=ai&utm_campaign=x' }, o);
const P = (o, x) => Object.assign({ updated_utc: '2026-12-22T20:00:00.000Z', coins: [coin(o)] }, x);
const M = (o) => Object.assign({ total_market_cap_usd: 1.71e12, btc_dominance_pct: 53.34, fear_greed_index: 12 }, o);
function run(c, env) {
  const out = path.join(dir, 'out'); fs.writeFileSync(out, '');
  const r = spawnSync(process.execPath, ['-r', mock, path.join(__dirname, '..', 'index.js')], { encoding: 'utf8', env: Object.assign({ PATH: process.env.PATH, CASE: JSON.stringify(c), GITHUB_OUTPUT: out }, env) });
  return { code: r.status, text: r.stdout + r.stderr, out: fs.readFileSync(out, 'utf8') };
}
let bad = 0;
const t = (n, f) => { const r = f(); if (r === true) console.log('ok   ' + n); else { bad++; console.log('FAIL ' + n + ': ' + String(r).slice(0, 300)); } };
t('normal run', () => { const r = run({ prices: P(), market: M() }); return (r.code === 0 && /\$45,332 \| \+1\.34% \| -1\.68%/.test(r.text) && r.text.includes('12 (Extreme fear)') && /utm_source=github/.test(r.text) && !/utm_source=mcp/.test(r.text)) || r.text; });
t('coin without a price does not break the run', () => { const r = run({ prices: P({ price_usd: null }), market: M() }); return (r.code === 0 && !/null|NaN/.test(r.text)) || r.text; });
t('tiny price without exponent', () => { const r = run({ prices: P({ price_usd: 3.215e-7 }), market: M() }); return r.text.includes('$0.0000003215') || r.text; });
t('missing index is not "Extreme fear"', () => { const r = run({ prices: P(), market: M({ fear_greed_index: null }) }); return (r.code === 0 && !/null|Extreme fear/.test(r.text) && /fear_greed<<\S+\nn\/a\n/.test(r.out)) || r.text + r.out; });
t('missing cap and dominance', () => { const r = run({ prices: P(), market: M({ total_market_cap_usd: null, btc_dominance_pct: null }) }); return (r.code === 0 && !/null|\$0\.0B/.test(r.text)) || r.text; });
t('tool error is readable', () => { const e = { raw: { result: { isError: true, content: [{ type: 'text', text: 'Error: data unavailable' }] } } }; const r = run({ prices: e, market: M() }); return (r.code === 1 && r.text.includes('data unavailable')) || r.text; });
t('no valid symbols is an error', () => { const r = run({ prices: P({}, { coins: [] }), market: M() }, { INPUT_SYMBOLS: '$$, --' }); return (r.code === 1 && /symbols/i.test(r.text)) || r.text; });
t('unknown ticker gives a warning', () => { const r = run({ prices: P({}, { not_found: ['XYZQ'] }), market: M() }, { INPUT_SYMBOLS: 'BTC,XYZQ' }); return (r.code === 0 && /::warning::.*XYZQ/.test(r.text)) || r.text; });
t('429 and no network fail with a message', () => { const a = run({ status: 429 }), b = run({ net: 1 }); return (a.code === 1 && a.text.includes('429') && b.code === 1 && /::error::/.test(b.text)) || a.text + b.text; });
t('file is updated between markers only, failure leaves it alone', () => {
  const f = path.join(dir, 'R.md'); const s = 'top\n<!-- CRYPTO:START -->\nold\n<!-- CRYPTO:END -->\nend\n'; fs.writeFileSync(f, s);
  run({ status: 500 }, { INPUT_FILE: f }); if (fs.readFileSync(f, 'utf8') !== s) return 'changed on failure';
  const r = run({ prices: P(), market: M() }, { INPUT_FILE: f }); const n = fs.readFileSync(f, 'utf8');
  return (r.code === 0 && n.startsWith('top\n<!-- CRYPTO:START -->\n| Coin') && n.endsWith('<!-- CRYPTO:END -->\nend\n') && !n.includes('old') && /changed<<\S+\ntrue/.test(r.out)) || n; });
fs.rmSync(dir, { recursive: true, force: true });
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
