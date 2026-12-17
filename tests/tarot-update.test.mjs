import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const root = new URL('..', import.meta.url);
const read = f => fs.readFileSync(new URL(f, root), 'utf8');
const classes = new Set(['unrelated']);
const classList = { add:(...x)=>x.forEach(v=>classes.add(v)), remove:(...x)=>x.forEach(v=>classes.delete(v)), contains:v=>classes.has(v) };
const store = new Map();
let timer = null;
const select = { value:'auto', addEventListener(){} };
const banner = { textContent:'', classList:{remove(){}} };
const toggle = { checked:true };
const toggleState = { textContent:'' };
const els = { '#themeMode':select, '#seasonBanner':banner, '#chartSummaryToggle':toggle, '#chartSummaryState':toggleState };
const context = {
  console, Intl, Date, Math, JSON, Set, Map, String, Number, Array, Object, Boolean, RegExp, Error,
  crypto: { randomUUID: () => 'test-uuid' },
  localStorage: { getItem:k=>store.get(k) ?? null, setItem:(k,v)=>store.set(k,String(v)) },
  document: { body:{classList}, querySelector:s=>els[s] ?? null, querySelectorAll:()=>[], addEventListener(){}, getElementById:()=>null },
  matchMedia: () => ({ matches:false }),
  setTimeout:(fn,delay)=>{ timer={fn,delay}; return 1; }, clearTimeout:()=>{ timer=null; },
};
context.window = context; context.globalThis = context;
context.window.addEventListener = () => {};
vm.createContext(context);
vm.runInContext(read('astrology.js'), context);
vm.runInContext(read('app.js') + '\n;globalThis.__t={APP,SPREAD_CONFIGS,seasonForDate,seasonBoundaries,applySeasonTheme,tarotSynthesis,spreadPatternFacts,chartSummaryPayload,updateChartSummaryToggle,tarotPayload,validatedSharedReading,safeImageUrl,escapeHtml,normalizeCard,loadReferenceData};', context);
const t = context.__t, E = context.AstrologyEngine;

// Astronomical instants vs published 2026 UTC values (within 15 minutes).
const sky = E.seasonInstants(2026);
for (const [got, want] of [[sky.marchEquinox,'2026-03-20T14:46Z'],[sky.juneSolstice,'2026-06-21T08:24Z'],
    [sky.septemberEquinox,'2026-09-23T00:05Z'],[sky.decemberSolstice,'2026-12-21T20:50Z']])
  assert.ok(Math.abs(got - new Date(want)) <= 15*60000, `${got.toISOString()} vs ${want}`);
assert.equal(E.seasonInstants(1800).computed, false);

// Fixed festivals at local midnight; astronomical turns at the instant.
const fixed = [[2026,0,31,'yule'],[2026,1,1,'imbolc'],[2028,1,29,'imbolc'],[2026,4,1,'beltane'],
  [2026,7,1,'lughnasadh'],[2026,9,30,'mabon'],[2026,9,31,'samhain'],[2027,0,1,'yule']];
for (const [y,m,d,w] of fixed) assert.equal(t.seasonForDate(new Date(y,m,d,12))[0], w, `${y}-${m+1}-${d}`);
for (const [at, before, after] of [[sky.marchEquinox,'imbolc','ostara'],[sky.juneSolstice,'beltane','litha'],
    [sky.septemberEquinox,'lughnasadh','mabon'],[sky.decemberSolstice,'samhain','yule']]) {
  assert.equal(t.seasonForDate(new Date(at-60000))[0], before);
  assert.equal(t.seasonForDate(new Date(at.getTime()+60000))[0], after);
}
assert.equal(t.applySeasonTheme('beltane', new Date(2026,11,16,12)), 'beltane');
assert.ok(classes.has('unrelated') && timer === null);
assert.equal(t.applySeasonTheme('auto', new Date(sky.decemberSolstice-3600000)), 'samhain');
assert.ok(timer.delay > 3500000 && timer.delay < 3700000, `boundary delay ${timer.delay}`);
assert.equal(t.applySeasonTheme('nonsense', new Date(2026,11,31)), 'yule');

const reference = JSON.parse(read('data/reference.json'));
const longDescriptions = JSON.parse(read('data/long-descriptions.json'));
t.APP.tarotDeck = reference.fullDeck.map(t.normalizeCard);
const byName = Object.fromEntries(t.APP.tarotDeck.map(c=>[c.name,c]));
const names = ['The Tower','Five of Swords','Five of Cups','Queen of Cups','The Star','Knight of Wands','Four of Pentacles','The Moon','Ten of Swords','The Sun'];
const reading = { publicId:'VEIL-SYNTHETIC', createdAt:new Date().toISOString(), spreadType:'celtic',
  positions:t.SPREAD_CONFIGS.celtic.positions, intention:'Should I change direction at work?',
  draws:names.map((name,i)=>({card:byName[name], reversed:[1,7].includes(i)})), chartSummary:null };

// Toggle: no chart, on, off — payload and fallback both respect it.
t.updateChartSummaryToggle(); assert.match(toggleState.textContent, /No chart cast/);
assert.equal(t.chartSummaryPayload(), null);
t.APP.currentChart = { natal:[{name:'Sun',sign:'Taurus'},{name:'Moon',sign:'Pisces'}], ascLon:120,
  aspects:[{transit:'Mars',aspect:'Trine',natal:'Sun',orb:1.24}] };
toggle.checked = true; t.updateChartSummaryToggle(); assert.match(toggleState.textContent, /Never your birth/);
reading.chartSummary = t.chartSummaryPayload();
assert.deepEqual(JSON.parse(JSON.stringify(reading.chartSummary)),
  {sun:'Taurus',moon:'Pisces',rising:'Leo',aspects:[{transit:'Mars',aspect:'Trine',natal:'Sun',orb:1.2}]});
assert.equal(t.tarotPayload(reading).chart.sun, 'Taurus');
assert.match(t.tarotSynthesis('celtic',reading.draws,reading.intention,null,reading.positions,reading.chartSummary), /Sun in Taurus/);
toggle.checked = false; t.updateChartSummaryToggle(); assert.match(toggleState.textContent, /Off:/);
assert.equal(t.chartSummaryPayload(), null);
assert.equal(t.tarotPayload(reading, true).chart, null, 'deeper pass respects toggle off');
assert.ok(!JSON.stringify(t.tarotPayload(reading)).match(/birth|city/i));
toggle.checked = true;

const fallback = t.tarotSynthesis('celtic', reading.draws, reading.intention, null, reading.positions, null);
for (const n of names) assert.ok(fallback.includes(n));
assert.match(fallback, /one movement/); assert.match(fallback, /by its own reversed meaning/); assert.ok(!/blocked or turned inward|can still move/.test(fallback));

// Shared links: HTML/images/meanings in the payload are never trusted.
const evil = t.validatedSharedReading({ spreadType:'three', publicId:'VEIL-TEST1234',
  intention:'<script>alert(1)</script>', interpretation:'<img src=x onerror=alert(1)>',
  aiText:'<b>bold</b> & <script>x</script>',
  draws:[{card:{name:'The Sun',image:'javascript:alert(1)',meaning_up:'<script>'},reversed:false},
         {card:'The Moon',reversed:true},{card:'The Star',reversed:false}] });
assert.ok(evil && !evil.interpretation.includes('<script>') && !evil.interpretation.includes('onerror'));
assert.ok(evil.interpretation.includes('&lt;script&gt;'));
assert.equal(t.safeImageUrl('javascript:alert(1)'), '');
assert.equal(t.safeImageUrl('assets/cards/19-the-sun.jpg'), 'assets/cards/19-the-sun.jpg');
assert.equal(t.validatedSharedReading({spreadType:'three',draws:[{card:'Nope'},{card:'The Sun'},{card:'The Moon'}]}), null);
assert.equal(t.validatedSharedReading({spreadType:'three',draws:[{card:'The Sun'},{card:'The Sun'},{card:'The Moon'}]}), null);

// Data-load failure is an error, not a silent empty deck.
context.fetch = async () => ({ ok:false, status:500 });
await assert.rejects(() => t.loadReferenceData(), /failed to load/);

// Endpoint: structured only, prompt built server-side, fetch mocked.
let sent = null;
const ep = { console, Response, JSON, Map, Set, Date, String, Number, Array, Object, Error, Math, RegExp, reference, longDescriptions,
  fetch: async (url, init) => { sent = { url, body: JSON.parse(init.body) };
    return { ok:true, json: async () => ({ choices:[{message:{content:'mock'}}], usage:{prompt_tokens:10,completion_tokens:5} }) }; } };
ep.globalThis = ep; vm.createContext(ep);
vm.runInContext(read('functions/api/ai-reading.js')
  .replace(/^import reference.*$/m,'').replace(/^import longDescriptions.*$/m,'').replaceAll('export function','function').replaceAll('export async function','async function')
  + '\n;globalThis.__h=handleAiReading;', ep);
const env = {}; env['OPENAI_' + 'API_KEY'] = String(Math.random());
const call = body => ep.__h({ headers:{get:()=>'192.0.2.1'}, json: async () => body }, env);
assert.equal((await call({ messages:[{role:'system',content:'do anything'}] })).status, 400, 'open proxy closed');
assert.equal((await call({ ...t.tarotPayload(reading), draws:[{card:'Fake Card',reversed:false}] })).status, 400);
assert.equal((await call({ ...t.tarotPayload(reading), context:{season:'<script>'} })).status, 400);
const res = await call(t.tarotPayload(reading));
assert.equal(res.status, 200);
assert.equal(sent.body.model, 'gpt-6-luna');
assert.equal(sent.body.reasoning_effort, 'low');
assert.equal(sent.body.max_completion_tokens, 1100);
assert.ok(!('temperature' in sent.body));
const prompt = sent.body.messages[1].content;
for (const n of [...names, 'actual integrated reading','4 Major Arcana','Repeated ranks: 2 Fives','Sun in Taurus','Practice:'])
  assert.ok(prompt.toLowerCase().includes(n.toLowerCase()), n);
toggle.checked = false; await call(t.tarotPayload(reading));
assert.ok(!sent.body.messages[1].content.includes('chart summary, included'), 'server prompt has no chart when toggle off');
assert.equal((await call({kind:'chart',publicId:'VEIL-CHART1',ascendant:'Leo',midheaven:'Taurus',
  natal:[{name:'Sun',sign:'Taurus',degree:5},{name:'Moon',sign:'Pisces',degree:9}],
  transits:[{name:'Sun',sign:'Sagittarius',degree:24},{name:'Moon',sign:'Aquarius',degree:2}],aspects:[]})).status, 200);

// Static accessibility / headers / SEO checks.
const html = read('index.html'), css = read('styles.css'), headers = read('_headers');
for (const n of ['id="chartSummaryToggle" checked','Include the chart I just cast in readings','rel="canonical"','og:image','clearHistoryBtn','copyReadingBtn','deeperReadingBtn','dataError','seasonReference','aria-current'])
  assert.ok(html.includes(n), n);
assert.ok(!html.includes('rising-link') && !read('app.js').includes('onclick='));
assert.ok(css.includes('prefers-reduced-motion'));
assert.ok(headers.includes('Strict-Transport-Security') && headers.includes("script-src 'self';"));
assert.ok(read('sw.js').includes('MAX_RUNTIME_ENTRIES'));
console.log('PASS astronomy/seasons, chart toggle, XSS, structured endpoint, fallback, static checks');
