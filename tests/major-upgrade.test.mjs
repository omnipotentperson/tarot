import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

// Synthetic fixtures only. AI is mocked; no network, no keys, no real
// readings, birth data, or journal entries anywhere in this file.
const root = new URL('..', import.meta.url);
const read = f => fs.readFileSync(new URL(f, root), 'utf8');
const reference = JSON.parse(read('data/reference.json'));
const longDescriptions = JSON.parse(read('data/long-descriptions.json'));

// ---- Browser-ish context with the real scripts ---------------------------
const store = new Map();
const stub = () => ({ innerHTML:'', textContent:'', value:'', disabled:false, checked:true, style:{}, dataset:{},
  classList:{ add(){}, remove(){}, toggle(){}, contains:()=>false },
  addEventListener(){}, setAttribute(){}, removeAttribute(){}, remove(){}, focus(){}, scrollIntoView(){},
  insertAdjacentHTML(pos, html){ this.innerHTML += html; }, querySelector:()=>null, querySelectorAll:()=>[] });
const els = {};
const ctx = {
  console, Intl, Date, Math, JSON, Set, Map, String, Number, Array, Object, Boolean, RegExp, Error,
  Promise, TextEncoder, TextDecoder, Uint8Array, Blob, URL, btoa, atob, escape, unescape,
  crypto: Object.assign(Object.create(webcrypto), { randomUUID: () => 'test-' + Math.random().toString(36).slice(2,9) }),
  localStorage: { getItem:k=>store.get(k) ?? null, setItem:(k,v)=>store.set(k,String(v)) },
  document: { body:{classList:{add(){},remove(){},toggle(){},contains:()=>false}}, documentElement:{},
    querySelector:s=>els[s] ?? (els[s]=stub()), querySelectorAll:()=>[], addEventListener(){},
    getElementById:()=>null, createElement:()=>stub() },
  location: { hash:'', origin:'https://example.invalid', pathname:'/' },
  history: { replaceState(){} }, navigator: {},
  matchMedia: () => ({ matches:false }), getComputedStyle: () => ({ getPropertyValue: () => '.6' }),
  setTimeout, clearTimeout, alert(){}, confirm:()=>true,
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.window.addEventListener = () => {};
ctx.crypto = webcrypto;
vm.createContext(ctx);
for (const f of ['astrology.js','veil-data.js','veil-core.js','app.js','veil-features.js'])
  vm.runInContext(read(f), ctx, { filename:f });
vm.runInContext(`globalThis.__t={APP,SPREAD_CONFIGS,normalizeCard,spreadBoardHtml,validatedSharedReading,
  persistReadings,composeReadingHtml,tarotPayload,chartSummaryEnabled};`, ctx);
const t = ctx.__t, C = ctx.VeilCore, D = ctx.VeilData, F = ctx.VeilFeatures;
t.APP.tarotDeck = reference.fullDeck.map(t.normalizeCard);
const byName = Object.fromEntries(t.APP.tarotDeck.map(c=>[c.name,c]));
const draws = names => names.map((n,i)=>({ card:byName[n], reversed:i===1 }));

// ---- 8. Data: 78 original descriptions, complete correspondences --------
assert.equal(C.ALL_CARDS.length, 78);
assert.deepEqual([...C.ALL_CARDS].sort(), reference.fullDeck.map(c=>c.name).sort());
for (const name of C.ALL_CARDS){
  const d = D.LONG_DESCRIPTIONS[name];
  assert.ok(d && d.length > 140, `long description: ${name}`);
  assert.ok(C.correspondence(name)?.label, `correspondence: ${name}`);
}
assert.equal(D.DECANS.length, 36);
assert.equal(new Set(D.DECANS.map(d=>d[0])).size, 36);
assert.equal(new Set(D.DECANS.map(d=>d[1]+d[2])).size, 36, 'every decan once');
assert.equal(C.correspondence('Two of Wands').label, 'Mars in Aries I (0–10° Aries)');
assert.equal(C.correspondence('Ten of Pentacles').ruler, 'Mercury');
assert.equal(C.correspondence('Eight of Cups').label, 'Saturn in Pisces I (0–10° Pisces)');
for (const [name,[s,e]] of Object.entries(D.COURT_SPANS))
  assert.equal(((e-s)%360+360)%360, 30, `${name} holds 30 degrees`);
assert.equal(C.meta('Strength').correspondence.value, 'Leo');
assert.equal(C.meta('The Hanged Man').element, 'Water');
assert.equal(C.correspondence('Ace of Cups').broad, true);
for (const [k,v] of Object.entries(t.SPREAD_CONFIGS))
  assert.deepEqual([...C.BUILTIN_SPREADS[k]], [...v.positions], `core positions match app: ${k}`);

// ---- 1. Technique ----------------------------------------------------------
assert.equal(C.dignity('Fire','Air').score, 1);
assert.equal(C.dignity('Fire','Air','simple-opposites').score, 0);
assert.equal(C.dignity('Fire','Water').score, -2);
assert.equal(C.dignity('Earth','Earth').score, 2);
const celtic = { spreadType:'celtic', positions:C.BUILTIN_SPREADS.celtic,
  draws:draws(['The Tower','Five of Swords','Five of Cups','Queen of Cups','The Star','Knight of Wands','Four of Pentacles','The Moon','Ten of Swords','The Sun']),
  shadow:{card:'The Hermit',reversed:false}, significator:'Queen of Cups' };
const tech = C.technique(celtic, {});
assert.equal(tech.pairs.length, 9);
assert.ok(tech.pairs.some(p=>p.i===0&&p.j===1) && tech.pairs.some(p=>p.i===8&&p.j===9));
assert.ok(tech.pairs.every(p=>p.rule.includes('(')), 'rules shown with scores');
assert.equal(tech.shadow.card, 'The Hermit');
assert.equal(tech.significator.inSpread, 3);
assert.equal(tech.balance.majors, 4);
assert.ok(tech.balance.repeatedNumbers.some(r=>r.number===5&&r.count===2));
const q1 = C.quintessence([{card:'The Sun'},{card:'Ten of Cups'},{card:'Queen of Cups'}]);
assert.deepEqual([...q1.steps], ['19 + 10 = 29','2 + 9 = 11','11 is Justice.']);
assert.equal(C.quintessence([{card:'The Sun'},{card:'Ten of Cups'},{card:'Queen of Cups'}],{courtValues:'eleven'}).sum, 42);
assert.equal(C.quintessence([{card:'The Fool'},{card:'The World'}],{foolValue:22}).sum, 43);
assert.equal(C.quintessence([{card:'The Sun'},{card:'Ten of Cups'}],{reduction:'modulo'}).number, 7);
assert.equal(C.quintessence([{card:'The Sun'}],{majorValues:'exclude'}).card, null);
assert.match(C.technique({spreadType:'single',positions:['Today'],draws:draws(['The Sun'])},{}).shadow.note, /none is invented/);

// ---- 9. Spread builder ------------------------------------------------------
const good = C.validateSpread({ title:'Kitchen Table', positions:['Me','The house','The door'],
  adjacency:[[0,1],[1,2],[1,2]], columns:3 });
assert.ok(good.ok && good.value.adjacency.length === 2, 'pairs deduped');
assert.equal(C.validateSpread({title:'x',positions:Array(16).fill('p')}).ok, false);
assert.equal(C.validateSpread({title:'x',positions:['a'],adjacency:[[0,3]]}).ok, false);
assert.equal(C.validateSpread({title:'',positions:['a']}).ok, false);
assert.equal(C.validateSpread({title:'x',positions:['']}).ok, false);
const roundTrip = C.spreadFromUrlParam(C.spreadToUrlParam(good.value));
assert.ok(roundTrip.ok && roundTrip.value.title === 'Kitchen Table');
assert.deepEqual(JSON.parse(JSON.stringify(roundTrip.value.adjacency)), [[0,1],[1,2]]);
assert.equal(C.spreadFromUrlParam('not-a-spread!!!').ok, false);
assert.deepEqual(JSON.parse(JSON.stringify(C.parseAdjacency('1-2, 2-3',3).pairs)), [[0,1],[1,2]]);
assert.ok(C.parseAdjacency('one-two',3).errors.length);
const customTech = C.technique({ spreadType:'custom', spread:good.value, positions:good.value.positions,
  draws:draws(['Two of Wands','Three of Cups','The Star']) }, {});
assert.equal(customTech.pairs.length, 2, 'custom adjacency drives dignities');
assert.ok(t.spreadBoardHtml('custom', draws(['Two of Wands','Three of Cups','The Star']),
  good.value.positions, good.value).includes('spread-custom'));
const sharedCustom = t.validatedSharedReading({ spreadType:'custom', spread:good.value,
  publicId:'VEIL-TEST1234', draws:[{card:'The Sun'},{card:'The Moon',reversed:true},{card:'The Star'}] });
assert.ok(sharedCustom && sharedCustom.positions[1] === 'The house');
assert.equal(t.validatedSharedReading({ spreadType:'custom', spread:{title:'x',positions:['a','b']},
  draws:[{card:'The Sun'}] }), null);

// ---- 3. Contact map ----------------------------------------------------------
const rows = C.contactMap(
  [{card:'Two of Wands'},{card:'Ace of Cups'},{card:'The Magician'},{card:'Queen of Wands'}],
  ['A','B','C','D'],
  [{name:'Mars',lon:5.24},{name:'Mercury',lon:100},{name:'Venus',lon:355}],
  [{name:'Sun',lon:8.1},{name:'Moon',lon:120}]);
assert.deepEqual(JSON.parse(JSON.stringify(rows[0].natal)), [{body:'Mars',lon:5.24,sign:'Aries',degree:5.2}]);
assert.equal(rows[0].transits[0].body, 'Sun');
assert.equal(rows[1].natal.length + rows[1].transits.length, 0, 'broad Ace claims no contacts');
assert.equal(rows[2].ruler.natal.sign, 'Cancer');
assert.ok(rows[3].natal.some(c=>c.body==='Venus') && rows[3].natal.some(c=>c.body==='Mars'), 'court span wraps 0 Aries');
const aiC = C.aiContacts(rows, true);
assert.ok(aiC.length <= 12 && aiC.every(c=>!('lon' in c) && c.degree < 30));
assert.equal(C.aiContacts(rows, false).some(c=>c.kind==='natal'), false);
// Real engine fixture: 2026-12-16 the Sun is in Sagittarius III.
const sky = ctx.AstrologyEngine.getPlanetSet(new Date('2026-12-16T18:00:00Z'));
assert.equal(C.contactMap([{card:'Ten of Wands'}],['Now'],[],sky)[0].transits[0].body, 'Sun');

// ---- 6. Sky windows ------------------------------------------------------------
const instants = ctx.AstrologyEngine.seasonInstants(2026);
assert.ok(Math.abs(instants.decemberSolstice - Date.UTC(2026,11,21,20,50)) < 15*60000);
const moon = C.moonWindow(7, new Date('2026-12-16T12:00:00Z'));
assert.ok(moon.waxing && moon.nextFull > moon.nextNew - 20*86400000 && /estimate/.test(moon.note));

// ---- 10. Timing ------------------------------------------------------------------
const tm = C.timing({ positions:C.BUILTIN_SPREADS.celtic, draws:celtic.draws },
  { sunLon:264.8, moonAge:7, moonPhase:'First Quarter' });
assert.equal(tm.outcome, 'The Sun', 'final outcome, not possible outcome');
const disagree = C.timing({ positions:['Now','Final Outcome'],
  draws:[{card:'Eight of Wands'},{card:'Ten of Pentacles'}] }, { sunLon:264.8, moonAge:7 });
assert.match(disagree.agreement, /disagree|silent|tied|methods/i);
assert.ok(!JSON.stringify([tm,disagree]).match(/January|February|March|April|May \d|June|July|August|September|October|November|December|\d{4}-\d{2}/),
  'no exact predicted dates');
assert.match(disagree.caveat, /No exact dates/);

// ---- 4. Physical decks --------------------------------------------------------------
assert.equal(C.resolveCard('3 cups'), 'Three of Cups');
assert.equal(C.resolveCard('q w'), 'Queen of Wands');
assert.equal(C.resolveCard('10 p'), 'Ten of Pentacles');
assert.equal(C.resolveCard('queen'), '', 'ambiguous entry never guesses');
assert.equal(C.matchCards('high pr')[0], 'The High Priestess');
const deck = C.validateDeck({ id:'deck-1', name:'Worn deck', kind:'original', significator:'Queen of Cups',
  interview:[{question:'voice',card:'The Hermit',reversed:false},{question:'hack',card:'The Sun',reversed:false}],
  imageMap:{ 'sun':'assets/original/sun.webp', 'moon':'https://evil.invalid/x.png', 'star':'assets/../x.png' },
  cardBack:'javascript:alert(1)', aspect:.62 });
assert.ok(deck.ok && deck.value.interview.length === 1);
assert.deepEqual(JSON.parse(JSON.stringify(deck.value.imageMap)), { sun:'assets/original/sun.webp' });
assert.equal(deck.value.cardBack, '');
assert.equal(C.cardId('The High Priestess'), 'high-priestess');

// ---- 5. Clarifier bounds (core) -------------------------------------------------------
const left = C.remainingDeck(celtic.draws, ['The Hermit']);
assert.equal(left.length, 67);
assert.ok(!left.includes('The Sun'));
assert.ok(left.includes(C.pickClarifier(celtic.draws, ['The Hermit'], () => .5).card));
assert.equal(C.LIMITS.clarifiersPerReading, 1);
assert.equal(C.LIMITS.followUpsPerReading, 2);
assert.ok(!('anything' in C.FOLLOW_UPS));

// ---- 2. Journal --------------------------------------------------------------------------
const jReadings = [
  { id:'a', intention:'Should I take the studio job this winter?', journal:{ revisitDate:'2026-12-01' } },
  { id:'b', intention:'The studio job this winter — yes or no?', journal:{ outcome:'partly', happened:'Synthetic.' } },
  { id:'c', intention:'What does the garden need?', journal:null },
];
assert.equal(C.sameQuestion(jReadings, jReadings[0])[0].reading.id, 'b');
assert.equal(C.journalDue(jReadings, '2026-12-16').length, 1);
assert.equal(C.normalizeJournal({ outcome:'<script>', revisitDate:'tomorrow' }), null);

// Storage pruning keeps journaled readings.
t.APP.readings = Array.from({length:205}, (_,i)=>({ id:'r'+i, createdAt:'2026-01-01', draws:[],
  journal: i >= 200 ? { happened:'kept' } : null }));
t.persistReadings();
assert.equal(t.APP.readings.length, 200);
assert.ok(t.APP.readings.some(r=>r.id==='r204' && r.journal.happened === 'kept'), 'oldest journaled survives');
assert.ok(!store.get('veil.readings').includes('interpretation'));

// ---- 7. Portable grimoire ------------------------------------------------------------------
const reading = { id:'reading-1', publicId:'VEIL-TEST1234', createdAt:'2026-12-16T12:00:00.000Z',
  spreadType:'custom', spread:{ ...good.value, id:'spread-1' }, positions:good.value.positions,
  draws:draws(['Two of Wands','Three of Cups','The Star']), intention:'A synthetic question',
  aiText:'Synthetic AI text.', source:'physical', deckId:'deck-1', significator:'Queen of Cups',
  shadow:{card:'The Hermit',reversed:false},
  clarifier:{card:'The Moon',reversed:true,positionIndex:1,text:'Synthetic clarifier.',ai:false},
  followUps:[{type:'next-step',text:'Synthetic.',ai:false}],
  journal:{ firstImpression:'Synthetic first thought.', firstImpressionBeforeAi:true,
    countsAs:'A letter arrives.', revisitDate:'2027-01-10', happened:'', outcome:'too-soon' },
  chartSummary:{ sun:'Taurus', moon:'Pisces', rising:'Leo', aspects:[] } };
const state = { readings:[reading], decks:[deck.value], spreads:[{...good.value,id:'spread-1'}],
  favorites:{ cards:{ 'The Sun':{id:'The Sun',kind:'cards'} }, reference:{} },
  settings:{ textSize:'large', motion:'off' } };
const exported = C.exportGrimoire(state);
const back = C.validateGrimoire(JSON.parse(JSON.stringify(exported)));
assert.ok(back.ok && back.skipped.readings === 0);
assert.equal(back.value.readings[0].journal.firstImpressionBeforeAi, true);
assert.equal(back.value.readings[0].clarifier.card, 'The Moon');
assert.equal(back.value.settings.motion, 'off');
assert.match(C.grimoireMarkdown(state), /Kitchen Table[\s\S]*What would count/);
// Conflicts and all three merge choices.
const current = { readings:[{...back.value.readings[0]}], decks:back.value.decks,
  spreads:back.value.spreads, favorites:back.value.favorites };
assert.equal(C.grimoireConflicts(current, back.value).readings, 1);
assert.equal(C.mergeGrimoire(current, back.value, 'keep-mine').readings.length, 1);
assert.equal(C.mergeGrimoire(current, back.value, 'keep-both', ()=>'copy-1').readings.length, 2);
const changed = JSON.parse(JSON.stringify(back.value));
changed.readings[0].intention = 'Imported wins';
assert.equal(C.mergeGrimoire(current, changed, 'use-imported').readings[0].intention, 'Imported wins');
// XSS: markup fields are dropped, text stays text for the escaper.
const evil = JSON.parse(JSON.stringify(exported));
evil.readings[0].intention = '<script>alert(1)</script>';
evil.readings[0].interpretation = '<img src=x onerror=alert(1)>';
evil.readings[0].draws[0] = { card:{ name:'Two of Wands', image:'javascript:alert(1)', meaning_up:'<script>' }, reversed:false };
evil.decks[0].imageMap = { sun:'https://evil.invalid/x.png' };
evil.favorites.cards['<script>'] = {};
const evilBack = C.validateGrimoire(evil);
assert.ok(evilBack.ok);
assert.ok(!('interpretation' in evilBack.value.readings[0]));
assert.deepEqual(JSON.parse(JSON.stringify(evilBack.value.readings[0].draws[0])), { card:'Two of Wands', reversed:false });
assert.deepEqual(JSON.parse(JSON.stringify(evilBack.value.decks[0].imageMap)), {});
assert.ok(!('<script>' in evilBack.value.favorites.cards));
assert.equal(C.validateGrimoire({ format:'nope' }).ok, false);
// Encryption round trip and wrong passphrase.
const sealed = await C.encryptText(JSON.stringify(exported), 'synthetic passphrase');
assert.ok(!sealed.includes('synthetic question'));
assert.equal(JSON.parse(await C.decryptText(sealed, 'synthetic passphrase')).readings.length, 1);
await assert.rejects(() => C.decryptText(sealed, 'wrong passphrase'), /did not open/);
await assert.rejects(() => C.encryptText('x', 'short'), /at least 8/);

// ---- Client payload: contacts and deck only, journal never --------------------------------
t.APP.currentChart = { natal:[{name:'Sun',sign:'Taurus',lon:35},{name:'Moon',sign:'Pisces',lon:340},
  {name:'Mars',sign:'Aries',lon:5.2}], ascLon:120, aspects:[] };
F._store().decks = [deck.value];
ctx.document.querySelector('#chartSummaryToggle').checked = true;
let payload = t.tarotPayload({ ...reading, createdAt:new Date().toISOString() });
assert.equal(payload.spread.title, 'Kitchen Table');
assert.ok(payload.contacts.some(c=>c.body==='Mars' && c.card==='Two of Wands'));
assert.equal(payload.deck.name, 'Worn deck');
assert.ok(!JSON.stringify(payload).includes('Synthetic first thought'), 'journal never sent');
assert.ok(!JSON.stringify(payload).match(/birth|city/i));
els['#chartSummaryToggle'].checked = false;
payload = t.tarotPayload({ ...reading, createdAt:new Date().toISOString() });
assert.equal(payload.chart, null);
assert.ok(!('contacts' in payload), 'toggle off means no contacts');
els['#chartSummaryToggle'].checked = true;

// Reading tools render all layers, escaped.
t.APP.currentReading = { ...reading, intention:'<script>alert(1)</script>' };
F.renderReadingTools(t.APP.currentReading);
const toolsHtml = ctx.document.querySelector('#readingTools').innerHTML;
for (const s of ['Show your work','Cards and sky','Timing, carefully','One clarifier','Text-only','Journal this reading','Quintessence'])
  assert.ok(toolsHtml.includes(s), s);
assert.ok(!toolsHtml.includes('<script>alert'));

// ---- Server: structured only, bounded, mocked ---------------------------------------------
let sent = null;
const ep = { console, Response, JSON, Map, Set, Date, String, Number, Array, Object, Error, Math, RegExp, reference, longDescriptions,
  fetch: async (url, init) => { sent = { url, body:JSON.parse(init.body) };
    return { ok:true, json: async () => ({ choices:[{message:{content:'mock'}}], usage:{prompt_tokens:10,completion_tokens:5} }) }; } };
ep.globalThis = ep; vm.createContext(ep);
vm.runInContext(read('functions/api/ai-reading.js')
  .replace(/^import reference.*$/m,'').replace(/^import longDescriptions.*$/m,'').replaceAll('export function','function').replaceAll('export async function','async function')
  + '\n;globalThis.__h=handleAiReading;', ep);
const env = {}; env['OPENAI_' + 'API_KEY'] = String(Math.random());
let ipN = 0;
const call = body => ep.__h({ headers:{ get:()=>'192.0.2.' + (++ipN) }, json: async () => body }, env);
const customBody = { kind:'tarot', spreadType:'custom', publicId:'VEIL-CUSTOM1',
  spread:{ title:'Kitchen Table', positions:good.value.positions, adjacency:[[0,1],[1,2]] },
  intention:'Synthetic', source:'physical', shadow:{card:'The Hermit',reversed:false},
  deck:{ name:'Worn deck', significator:'Queen of Cups', interview:[{question:'voice',card:'The Hermit',reversed:false}] },
  contacts:[{card:'Two of Wands',kind:'natal',body:'Mars',sign:'Aries',degree:5.2}],
  draws:[{card:'Two of Wands',reversed:false},{card:'Three of Cups',reversed:true},{card:'The Star',reversed:false}],
  context:{ season:'Samhain' } };
assert.equal((await call(customBody)).status, 200);
let prompt = sent.body.messages[1].content;
for (const s of ['Kitchen Table',"linked in the spread's design",'natal Mars at 5.2° Aries','deck interview','physical deck','Base (shadow)'])
  assert.ok(prompt.includes(s), s);
assert.equal((await call({ ...customBody, spread:{ title:'x', positions:Array(16).fill('p') } })).status, 400);
assert.equal((await call({ ...customBody, contacts:[{card:'Two of Wands',kind:'natal',body:'Pluto',sign:'Aries',degree:99}] })).status, 400);
assert.equal((await call({ ...customBody, deck:{ name:'x', interview:[{question:'anything',card:'The Sun',reversed:false}] } })).status, 400);
assert.equal((await call({ ...customBody, shadow:{card:'The Star',reversed:false} })).status, 400, 'shadow not on table');
const clarBody = { kind:'clarifier', spreadType:'custom', publicId:'VEIL-CLAR0001',
  spread:customBody.spread, draws:customBody.draws, intention:'Synthetic',
  positionIndex:1, clarifier:{card:'The Moon',reversed:true} };
assert.equal((await call(clarBody)).status, 200);
assert.equal(sent.body.max_completion_tokens, 400);
assert.equal((await call(clarBody)).status, 409, 'one clarifier per reading, server-side');
assert.equal((await call({ ...clarBody, publicId:'VEIL-CLAR0002', clarifier:{card:'The Star',reversed:false} })).status, 400);
const fu = { kind:'followup', spreadType:'three', publicId:'VEIL-FOLLOW01', followUpType:'next-step',
  draws:customBody.draws, intention:'Synthetic' };
assert.equal((await call({ ...fu, followUpType:'write my essay' })).status, 400, 'menu only, no open chat');
assert.equal((await call(fu)).status, 200);
assert.equal(sent.body.max_completion_tokens, 500);
assert.equal((await call(fu)).status, 200);
assert.equal((await call(fu)).status, 409, 'two follow-ups per reading, server-side');
// Birth chart without a birth time is a real AI reading, angles unknown.
assert.equal((await call({ kind:'chart', publicId:'VEIL-CHART1', ascendant:null, midheaven:null,
  natal:[{name:'Sun',sign:'Taurus',degree:5},{name:'Moon',sign:'Pisces',degree:9}],
  transits:[{name:'Sun',sign:'Sagittarius',degree:24},{name:'Moon',sign:'Aquarius',degree:2}], aspects:[] })).status, 200);
assert.match(sent.body.messages[1].content, /do not guess one/);

// ---- Ease, delight, accessibility (static) --------------------------------------------------
const html = read('index.html'), features = read('veil-features.js'),
  css = read('veil.css'), app = read('app.js'), sw = read('sw.js'), ledger = read('ledger.js');
// The single home wall became four rooms (2026-12-17); every old place is
// still reachable, and an old #home bookmark lands in Today.
for (const id of ['today-room','read-room','grimoire-room','learn-room','physical','today','journal','builder','grimoire','runes','mirror','study','search','settings','trust','safety','readingTools','cardNames','modalLong','easeBtn','brandLogo','currentDecan'])
  assert.ok(html.includes(`id="${id}"`), id);
assert.ok(app.includes("id === 'home' ? 'today-room'"), 'old #home bookmark still lands');
for (const s of ['Quick reading · 3 cards','Enter physical cards','Cards, spreads, reference, glossary, runes, tools','Display and ease',
  'first impression','speechSynthesis','Stop','no dragging','Text-only reading','Pick up where you left off',
  'Turn it off under Settings','Skip','Cut the deck'])
  assert.ok((features+html+ledger).includes(s), s);
assert.ok(!/onclick=/.test(features+app));
assert.ok(!/streak|coins|limited time|act now|premium|upgrade now/i.test(
  features.split(String.fromCharCode(10)).filter(l=>!l.trim().startsWith('//')).join(' ')), 'no dark patterns');
for (const s of ['body.motion-off','body.text-larger','body.contrast-high','prefers-reduced-motion',
  'spread-custom','veilReveal','overflow-x:auto'])
  assert.ok(css.includes(s), s);
assert.ok(sw.includes('the-decan-ledger-v14') && sw.includes('veil-features.js') && sw.includes('brand.js') && sw.includes('MAX_RUNTIME_ENTRIES'));
assert.ok(app.includes('AI is the reading on success'));
assert.ok(!html.includes('Up to 25 readings'));
console.log('PASS technique, journal, contacts, physical decks, bounded clarifier/follow-ups, sky windows, grimoire+encryption, text-first data, builder, timing, server caps, ease/accessibility');
