import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

// Correctness batch, 2026-12-17. Synthetic fixtures only: no network,
// no live AI call, no real birth or journal data. The ephemeris fixture
// below was computed by calling the vendored Astronomy Engine directly
// (its own published validation is against NOVAS C / JPL Horizons);
// the test proves the site's engine wiring returns those places.
const root = new URL('..', import.meta.url);
const read = f => fs.readFileSync(new URL(f, root), 'utf8');
const reference = JSON.parse(read('data/reference.json'));
const longDescriptions = JSON.parse(read('data/long-descriptions.json'));

// ---------- Shared browser-ish context WITH the vendored ephemeris ----------
const store = new Map();
const stub = () => ({ innerHTML:'', textContent:'', value:'', disabled:false, checked:true, style:{}, dataset:{},
  classList:{ add(){}, remove(){}, toggle(){}, contains:()=>false },
  addEventListener(){}, setAttribute(){}, removeAttribute(){}, remove(){}, focus(){}, scrollIntoView(){},
  insertAdjacentHTML(p,h){ this.innerHTML += h; }, querySelector:()=>null, querySelectorAll:()=>[] });
const els = {};
let aiOn = true, aiFetches = 0;
const ctx = {
  console, Intl, Date, Math, JSON, Set, Map, String, Number, Array, Object, Boolean, RegExp, Error,
  Promise, TextEncoder, TextDecoder, Uint8Array, Uint32Array, Blob, URL, btoa, atob, escape, unescape,
  crypto: webcrypto,
  localStorage: { getItem:k=>store.get(k) ?? null, setItem:(k,v)=>store.set(k,String(v)), removeItem:k=>store.delete(k) },
  document: { body:{classList:{add(){},remove(){},toggle(){},contains:()=>false}}, documentElement:{},
    querySelector:s=>els[s] ?? (els[s]=stub()), querySelectorAll:()=>[], addEventListener(){},
    getElementById:()=>null, createElement:()=>stub() },
  location: { hash:'', origin:'https://example.invalid', pathname:'/', search:'' },
  history: { replaceState(){} }, navigator: { onLine:true },
  matchMedia: () => ({ matches:false }), getComputedStyle: () => ({ getPropertyValue: () => '.6' }),
  setTimeout, clearTimeout, alert(){}, confirm:()=>true,
  fetch: async url => {
    const u = String(url);
    if (u === '/api/ai-reading'){ aiFetches++; return { ok:true, status:200,
      json: async () => ({ content:[{ type:'text', text:'Synthetic AI text.' }], allowance:{ used:1, remaining:9 } }) }; }
    throw new Error('unexpected fetch in correctness test: ' + u);
  },
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.window.addEventListener = () => {};
ctx.VeilFeatures = { aiEnabled: () => aiOn };
vm.createContext(ctx);
for (const f of ['astronomy-engine.min.js','astrology.js','veil-data.js','veil-core.js','ledger-core.js','app.js'])
  vm.runInContext(read(f), ctx, { filename:f });
vm.runInContext('globalThis.__t={APP,SPREAD_CONFIGS,normalizeCard,tarotSynthesis,requestAIText};', ctx);
const t = ctx.__t, A = ctx.AstrologyEngine, C = ctx.VeilCore, D = ctx.VeilData;
t.APP.tarotDeck = reference.fullDeck.map(t.normalizeCard);
const byName = Object.fromEntries(t.APP.tarotDeck.map(c=>[c.name,c]));
const draws = (names, reversed=[]) => names.map((n,i)=>({ card:byName[n], reversed:reversed.includes(i) }));

// ---------- 4. Ephemeris: engine places vs the vendored library's own ------
const NAMES = ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune'];
const FIXTURE = {
  '1900-01-01': [280.6633,279.6170,259.6393,306.9960,284.2530,241.2341,267.7731,250.1674,85.2057],
  '1973-06-15': [84.2345,260.3591,107.9547,101.8574,356.4443,311.7464,84.1308,198.9921,245.5625],
  '2000-01-01': [280.3686,223.3239,271.8889,241.5652,327.9639,25.2542,40.3961,314.8061,303.1954],
  '2026-12-01': [249.2984,162.3392,232.7724,208.2810,152.1187,146.8074,8.0103,63.4424,1.6539],
  '2050-07-01': [99.8755,237.3714,112.9467,142.0872,325.5110,127.4224,307.4702,167.2427,57.4122],
};
const wrap = e => { if (e > 180) e -= 360; if (e < -180) e += 360; return e; };
for (const [ds, refs] of Object.entries(FIXTURE)){
  const set = A.getPlanetSet(new Date(ds + 'T12:00:00Z'));
  set.forEach((p, i) => assert.ok(Math.abs(wrap(p.lon - refs[i])) < 0.02,
    `${ds} ${NAMES[i]}: engine ${p.lon} vs fixture ${refs[i]}`));
}
// The old simplified sums missed Saturn by up to ~31 arcminutes (1900)
// and Jupiter by ~12 (1973) against these same references; the fixture
// values themselves sit within ~0.3 arcminutes of JPL Horizons-class
// values per the library's published validation.
// Seasons come from the same ephemeris now: 2026 March equinox.
assert.ok(Math.abs(A.seasonInstants(2026).marchEquinox - new Date('2026-03-20T14:45:36Z')) < 120000,
  'March equinox 2026 within two minutes of the ephemeris value');

// ---------- 2. Courts: Book T spans matched to name and picture ------------
assert.deepEqual(JSON.parse(JSON.stringify(D.COURT_SPANS)), {
  'King of Wands':[110,140], 'Queen of Wands':[350,20], 'Knight of Wands':[230,260],
  'King of Cups':[200,230], 'Queen of Cups':[80,110], 'Knight of Cups':[320,350],
  'King of Swords':[290,320], 'Queen of Swords':[170,200], 'Knight of Swords':[50,80],
  'King of Pentacles':[20,50], 'Queen of Pentacles':[260,290], 'Knight of Pentacles':[140,170],
}, 'court spans must be the Book T name/picture mapping');

// ---------- 1. Yes/No rubric -------------------------------------------------
const hard = t.tarotSynthesis('yesno',
  draws(['The Tower','Ten of Swords','Five of Pentacles','Three of Swords','Death']),
  'Synthetic question', null, t.SPREAD_CONFIGS.yesno.positions, null);
assert.match(hard, /The answer, by this site's stated rule: No \(score -6\)/, hard);
// Reversed cards whose own meanings are release/recovery lean toward yes.
const release = t.tarotSynthesis('yesno',
  draws(['Five of Pentacles','Eight of Swords','Nine of Swords','Ten of Wands','The Devil'], [0,1,2,3,4]),
  'Synthetic question', null, t.SPREAD_CONFIGS.yesno.positions, null);
assert.match(release, /The answer, by this site's stated rule: Yes \(score \+5\)/, release);
assert.match(release, /Answer: The Devil reversed supports a yes/, release);
// A plainly favourable upright set leans yes; a mixed set can be too close.
const bright = t.tarotSynthesis('yesno',
  draws(['The Sun','Ace of Cups','Two of Cups','The Star','The World']),
  'Synthetic question', null, t.SPREAD_CONFIGS.yesno.positions, null);
assert.match(bright, /: Yes \(score/, bright);

// ---------- 5. Quintessence settings ----------------------------------------
const conv = (list, opts) => C.quintessence(list.map(([name, reversed]) => ({ card:{ name }, reversed })), opts);
assert.equal(conv([['The Tower',false],['Seven of Swords',true],['The Star',false]]).number, 4,
  'default ignores reversed values: 16+7+17=40 -> 4+0=4');
assert.equal(conv([['The Tower',false],['Seven of Swords',true],['The Star',false]], { reversedMode:'subtract' }).number, 8,
  'subtract: 16-7+17=26 -> 2+6=8');
assert.equal(conv([['The Tower',false],['Six of Wands',false]], { reduction:'stop22' }).card, 'The Fool',
  'stop-at-22: 16+6=22 stays 22, The Fool');
assert.equal(conv([['The Tower',false],['Six of Wands',false]]).number, 4,
  'digit default: 22 -> 2+2=4');
assert.equal(C.sanitizeSettings({}).reversedMode, 'ignore', 'stated default: reversals ignored');
assert.equal(C.sanitizeSettings({}).reduction, 'digits', 'stated default: digits added');

// ---------- 3. AI switch: off means nothing is sent --------------------------
aiOn = false;
const offResult = await t.requestAIText({ kind:'tarot', intention:'Synthetic', spread:{ name:'Single', positions:['Card'], cards:[{ position:'Card', name:'The Sun', orientation:'upright' }] } });
assert.equal(offResult, '', 'AI off returns no AI text');
assert.equal(aiFetches, 0, 'AI off must make no /api/ai-reading call');
assert.equal(t.APP.lastAiError?.code, 'ai-disabled');
assert.equal(C.sanitizeSettings({}).aiEnabled, true, 'AI defaults on, preserving current behaviour');
assert.equal(C.sanitizeSettings({ aiEnabled:false }).aiEnabled, false, 'AI off persists');
aiOn = true;
const onResult = await t.requestAIText({ kind:'tarot', intention:'Synthetic', spread:{ name:'Single', positions:['Card'], cards:[{ position:'Card', name:'The Sun', orientation:'upright' }] } });
assert.equal(onResult, 'Synthetic AI text.', 'AI on reaches the endpoint');
assert.equal(aiFetches, 1);

// ---------- 7. Smaller items --------------------------------------------------
assert.equal(A.zodiacFromBirthdate('2025-03-20'), 'Aries',
  'real Sun: 2025 equinox was 09:01 UTC, so a midday 20 March birth is Aries');
assert.equal(A.zodiacFromDate('03-20'), 'Pisces', 'the fixed table alone would say Pisces');
assert.match(A.dstNoteFor('2026-03-08','02:30','America/New_York'), /never happened/);
assert.match(A.dstNoteFor('2026-11-01','01:30','America/New_York'), /happened twice/);
assert.equal(A.dstNoteFor('2026-06-15','13:00','America/New_York'), '');
const phase = A.moonPhase(new Date('2026-12-01T12:00:00Z'));
assert.ok(phase.illumination >= 45 && phase.illumination <= 49, `illumination ${phase.illumination}`);
assert.ok(Math.abs(phase.angle - 273.04) < 0.5, `phase angle ${phase.angle}`);

// ---------- Service worker + script order -------------------------------------
const sw = read('sw.js');
assert.ok(sw.includes("const CACHE = 'the-decan-ledger-v14'"), 'SW bumped to v14');
assert.ok(sw.includes("'./astronomy-engine.min.js'"), 'ephemeris file precached');
const index = read('index.html');
assert.ok(index.indexOf('astronomy-engine.min.js') < index.indexOf('astrology.js'),
  'ephemeris loads before astrology.js');

// ---------- 6. Server prompt budget, full facts, caps unchanged ---------------
const srvCtx = { console, Response, reference, longDescriptions, crypto: webcrypto, TextEncoder, Uint8Array, URL,
  fetch: async () => { throw new Error('no network in correctness tests'); } };
srvCtx.globalThis = srvCtx; vm.createContext(srvCtx);
vm.runInContext(read('functions/api/ai-reading.js')
  .replace(/^import reference.*$/m, '').replace(/^import longDescriptions.*$/m, '')
  .replaceAll('export async function', 'async function').replaceAll('export function', 'function')
  + '\n;globalThis.__s = { buildTarotPromptFromPayload, buildClarifierPromptFromPayload };', srvCtx);
const srv = srvCtx.__s;
const ld = name => longDescriptions[name] || '';
const celticDraws = off => t.SPREAD_CONFIGS.celtic.positions.map((_, i) => ({
  card: reference.fullDeck[(i * 7 + off) % 78].name, reversed: i % 3 === 0 }));
const maximal = {
  kind:'tarot', spreadType:'celtic', publicId:'synthetic-max', deeper:true, depth:'deeper',
  intention:'Synthetic maximal question '.repeat(8), createdAt:new Date().toISOString(),
  draws: celticDraws(0),
  linked:[0,1].map(i => ({ spreadType:'celtic', publicId:'synthetic-link' + i,
    intention:'Synthetic linked intention '.repeat(10), draws: celticDraws(i * 3 + 1) })),
};
const prompt = srv.buildTarotPromptFromPayload(maximal);
assert.ok(prompt.length <= 24000, `maximal prompt ${prompt.length} chars must fit the raised limit`);
for (const p of t.SPREAD_CONFIGS.celtic.positions)
  assert.ok(prompt.includes(p), `prompt keeps position ${p}`);
assert.ok(prompt.includes(ld(maximal.draws[0].card).slice(0, 40)), 'prompt keeps full picture descriptions');
const clarifier = srv.buildClarifierPromptFromPayload({
  kind:'clarifier', publicId:'synthetic1', spreadType:'celtic', positionIndex:9,
  intention:'Synthetic question', draws: celticDraws(0),
  clarifier:{ card:'The Star', reversed:false },
});
assert.ok(clarifier.includes(ld('The Star').slice(0, 40)), 'clarifier prompt carries the full picture description');
assert.ok(clarifier.includes(byName['The Star'].meaning_up.slice(0, 30)), 'clarifier prompt carries the full meaning');
const src = read('functions/api/ai-reading.js');
assert.ok(src.includes('const AI_LIMIT = 10, GLOBAL_CAP_MICRO = 250000'), 'caps unchanged: 10/day and $0.25/day');
assert.ok(src.includes('const PROMPT_LIMIT = 24000'), 'prompt limit is the raised constant');

console.log('correctness tests passed');
