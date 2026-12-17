import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Brand wheel maths + integration contracts. Synthetic only, AI mocked,
// no network, no keys, nothing live.
const root = new URL('..', import.meta.url);
const read = f => fs.readFileSync(new URL(f, root), 'utf8');
const store = new Map();
const stub = () => ({ innerHTML:'', textContent:'', value:'', disabled:false, checked:true, style:{}, dataset:{},
  classList:{ add(){}, remove(){}, toggle(){}, contains:()=>false },
  addEventListener(){}, setAttribute(){}, removeAttribute(){}, remove(){}, focus(){}, scrollIntoView(){},
  insertAdjacentHTML(pos, html){ this.innerHTML += html; }, querySelector:()=>null, querySelectorAll:()=>[] });
const els = {};
const ctx = {
  console, Intl, Date, Math, JSON, Set, Map, String, Number, Array, Object, Boolean, RegExp, Error,
  Promise, crypto: { randomUUID: () => 'test-uuid' },
  localStorage: { getItem:k=>store.get(k) ?? null, setItem:(k,v)=>store.set(k,String(v)), removeItem:k=>store.delete(k) },
  document: { body:{classList:{add(){},remove(){},toggle(){},contains:()=>false}}, documentElement:{},
    querySelector:s=>els[s] ?? (els[s]=stub()), querySelectorAll:()=>[], addEventListener(){},
    getElementById:()=>null, createElement:()=>stub() },
  location: { hash:'', origin:'https://example.invalid', pathname:'/' },
  history: { replaceState(){} }, navigator: { onLine:true },
  matchMedia: () => ({ matches:false }), getComputedStyle: () => ({ getPropertyValue: () => '.6' }),
  setTimeout, clearTimeout, setInterval: () => 0, alert(){}, confirm:()=>true,
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.window.addEventListener = () => {};
vm.createContext(ctx);
for (const f of ['astrology.js','veil-data.js','ledger-core.js','app.js','brand.js'])
  vm.runInContext(read(f), ctx, { filename:f });
vm.runInContext('globalThis.__t={APP,requestAIText,aiFallbackNote};', ctx);
const t = ctx.__t, L = ctx.LedgerCore, D = ctx.VeilData, B = ctx.LedgerBrand;
const decan = lon => L.decanForLongitude(lon, D.DECANS);

// ---- Decan maths: boundaries belong to the decan they open ----------------
assert.equal(D.DECANS.length, 36);
const cases = [
  [0,'Aries',1,'Two of Wands'], [9.999,'Aries',1,'Two of Wands'],
  [10,'Aries',2,'Three of Wands'], [20,'Aries',3,'Four of Wands'],
  [29.999,'Aries',3,'Four of Wands'], [30,'Taurus',1,'Five of Pentacles'],
  [90,'Cancer',1,'Two of Cups'], [180,'Libra',1,'Two of Swords'],
  [240,'Sagittarius',1,'Eight of Wands'], [259.999,'Sagittarius',2,'Nine of Wands'],
  [260,'Sagittarius',3,'Ten of Wands'], [270,'Capricorn',1,'Two of Pentacles'],
  [359.999,'Pisces',3,'Ten of Cups'], [360,'Aries',1,'Two of Wands'],
  [-1,'Pisces',3,'Ten of Cups'], [720+265.75,'Sagittarius',3,'Ten of Wands']
];
for (const [lon, sign, n, card] of cases) {
  const d = decan(lon);
  assert.equal(d.sign, sign, `${lon} sign`); assert.equal(d.decan, n, `${lon} decan`);
  assert.equal(d.card, card, `${lon} card`);
  assert.equal(d.startDegree, (n-1)*10); assert.equal(d.endDegree, n*10);
  assert.ok(d.degreeInSign >= d.startDegree && d.degreeInSign < d.endDegree, `${lon} inside`);
}
assert.equal(L.decanForLongitude('not a number', D.DECANS), null);
// All 36, exactly once, in zodiac order, agreeing with the one table.
const seen = new Set();
for (let i = 0; i < 36; i++) {
  const d = decan(i*10 + 5);
  assert.equal(d.index, i); assert.ok(!seen.has(d.card), d.card); seen.add(d.card);
  assert.deepEqual([d.card, d.sign, d.decan, d.ruler], [...D.DECANS[i]]);
}
// A shuffled table must never put the wrong card under the Sun.
assert.equal(L.decanForLongitude(265, [...D.DECANS].reverse()).card, '');

// ---- Current decan from the real apparent longitude ------------------------
const at = iso => B.currentDecan(new Date(iso));
let d = at('2026-12-17T16:44:00Z'); // build day: Sun ~265.8 degrees
assert.equal(`${d.ordinal} decan of ${d.sign}`, 'third decan of Sagittarius');
assert.equal(d.card, 'Ten of Wands'); assert.equal(d.ruler, 'Saturn');
assert.ok(d.degreeInSign > 25 && d.degreeInSign < 26.5, String(d.degreeInSign));
assert.equal(at('2026-03-19T12:00:00Z').sign, 'Pisces');       // before the equinox
d = at('2026-03-20T20:00:00Z'); assert.equal(d.sign, 'Aries'); assert.equal(d.decan, 1);
d = at('2026-06-21T12:00:00Z'); assert.equal(d.sign, 'Cancer'); assert.equal(d.decan, 1);
d = at('2026-12-22T12:00:00Z'); assert.equal(d.sign, 'Capricorn'); assert.equal(d.decan, 1);

// ---- The mark itself ---------------------------------------------------------
const svg = B.wheelSvg(decan(265.75));
assert.equal((svg.match(/brand-spoke/g) || []).length, 36, '36 decan spokes');
assert.equal((svg.match(/brand-decan-current/g) || []).length, 1, 'one lit decan');
assert.ok(svg.includes('role="img"') && svg.includes('third decan of Sagittarius'));
assert.ok(svg.includes('brand-ledger-rule') && svg.includes('brand-book-cover'));
assert.ok(!/<image|\.png|\.webp|\.jpg/.test(svg), 'code-drawn, no raster');
assert.ok(B.sealSvg().includes('brand-moon') && B.thistleSvg().includes('brand-leaf'));
const css = read('ledger.css'), brand = read('brand.js');
for (const s of ['--brand-oxblood','--brand-teal','prefers-reduced-motion','body.motion-off .brand-decan-current','ledgerDecanGlow'])
  assert.ok(css.includes(s), s);
assert.ok(brand.includes('apparentSolarLongitude') && brand.includes("s.motion === 'off'"));
assert.ok(!/purple|violet gradient|crystal/i.test(brand.split('\n').filter(l=>!l.trim().startsWith('//')).join(' ')));
const favicon = read('assets/favicon.svg');
assert.equal((favicon.match(/<line /g) || []).length, 36, 'favicon keeps 36 decans');
const html = read('index.html');
assert.ok(html.includes('id="brandLogo"') && html.includes('id="currentDecan"') && html.includes('id="brandSeal"'));
assert.ok(html.includes('og:image" content="https://thedecanledger.com/assets/favicon.svg"'));
assert.ok(!html.includes('og:image" content="https://thedecanledger.com/assets/card-back.png"'));

// ---- Server safety and fallback shapes ---------------------------------------
let shown = null, fallbacks = [];
ctx.Ledger = { showServerSafety:c => { shown = c; }, trackFallback:c => fallbacks.push(c), onAiResult(){} };
ctx.window.Ledger = ctx.Ledger;
const reply = (status, data) => async () => ({ ok: status < 300, status, json: async () => data });
ctx.fetch = reply(200, { safety:true, code:'safety', category:'self-harm', fallback:false,
  content:[{ text:'SUPPORT COPY THAT MUST NEVER BE SAVED' }], resources:[] });
assert.equal(await t.requestAIText({ kind:'tarot', intention:'an ordinary synthetic question' }), '');
assert.equal(t.APP.lastAiError.code, 'safety'); assert.equal(shown, 'self-harm');
assert.deepEqual(fallbacks, [], 'safety is never counted');
ctx.fetch = reply(200, { safety:true, code:'safety', category:'abuse', content:[{ text:'x' }] });
assert.equal(await t.requestAIText({ kind:'tarot', intention:'synthetic' }), '');
assert.equal(shown, 'abuse'); assert.ok(t.aiFallbackNote().includes('AI was not used'));
for (const [status, data, code, note] of [
  [200, { fallback:true, code:'invalid-output', content:[] }, 'invalid-output', 'did not pass'],
  [502, { fallback:true, code:'ai-unavailable' }, 'ai-unavailable', 'unavailable'],
  [503, { fallback:true, code:'ai-disabled' }, 'ai-disabled', 'switched off'],
  [429, { fallback:true, code:'capped', allowance:{ used:10, limit:10 } }, 'capped', 'allowance is used up'],
  [429, { fallback:true, code:'bot-check', turnstileRequired:true }, 'bot-check', 'pace check']
]) {
  ctx.fetch = reply(status, data);
  assert.equal(await t.requestAIText({ kind:'tarot', intention:'synthetic' }), '', code);
  assert.equal(t.APP.lastAiError.code, code);
  assert.ok(t.aiFallbackNote().startsWith('Local reading') && t.aiFallbackNote().includes(note), code+' note');
}
assert.deepEqual(fallbacks, ['invalid-output','ai-unavailable','ai-disabled','capped','bot-check']);
ctx.fetch = reply(200, { content:[{ text:'MOCK READING' }] });
assert.equal(await t.requestAIText({ kind:'tarot', intention:'synthetic' }), 'MOCK READING');

// ---- Counters, privacy, assets -------------------------------------------------
const ledger = read('ledger.js');
assert.ok(ledger.includes("fetch('/api/analytics'") && ledger.includes('ANALYTICS_PAGES'));
assert.ok(!/SECTION_PAGE = \{[^}]*safety/.test(ledger), 'no safety page value');
assert.ok(ledger.includes("navigator.onLine === false") && ledger.includes('classifySafety(reading.intention'));
const privacy = read('privacy.html');
for (const s of ['Simple tallies and limit markers in the reader','not in the tallies at all','Google Fonts','this site\'s own check','no one else is brought in to track you','AI is tried on its own','OpenAI','scrambled marker','midnight Greenwich Mean Time'])
  assert.ok(privacy.includes(s), s);
assert.ok(read('scripts/generate-seo.mjs').includes('Simple tallies and limit markers in the reader'), 'generator matches page');
const ignore = read('.assetsignore').split('\n');
for (const x of ['docs','ASSET_LICENSES.md','tests','scripts','worker.js','wrangler.jsonc'])
  assert.ok(ignore.includes(x), x);
assert.ok(read('docs/server-gates.md').includes('pending') && read('docs/operations.md').includes('art / melody'));
// Support links stay at the very bottom, and no contact email is invented.
assert.ok(html.indexOf('support-links') > html.indexOf('</main>'));
assert.ok(!/mailto:|[\w.]+@thedecanledger\.com/.test(html + privacy + ledger));

console.log('PASS decan boundaries/36/current Sun, code-drawn marks, safety+fallback client, counters, privacy, assets');
