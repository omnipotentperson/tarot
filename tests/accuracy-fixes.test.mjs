import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

// Accuracy batch, 2026-12-17. Synthetic fixtures and fixed-date sky
// references only: no network, no AI call, no real birth or journal data.
// Place lookup is a local mock that answers only the two lookup hosts.
const root = new URL('..', import.meta.url);
const read = f => fs.readFileSync(new URL(f, root), 'utf8');
const reference = JSON.parse(read('data/reference.json'));
const longDescriptions = JSON.parse(read('data/long-descriptions.json'));
const store = new Map();
const stub = () => ({ innerHTML:'', textContent:'', value:'', disabled:false, checked:true, style:{}, dataset:{},
  classList:{ add(){}, remove(){}, toggle(){}, contains:()=>false },
  addEventListener(){}, setAttribute(){}, removeAttribute(){}, remove(){}, focus(){}, scrollIntoView(){},
  insertAdjacentHTML(p,h){ this.innerHTML += h; }, querySelector:()=>null, querySelectorAll:()=>[] });
const els = {};
let placeMode = 'ok'; // ok | no-place | no-zone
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
    if (u.includes('nominatim.openstreetmap.org'))
      return { ok:true, json: async () => placeMode === 'no-place' ? []
        : [{ lat:'38.6270', lon:'-90.1994', display_name:'Synthetic City' }] };
    if (u.includes('timeapi.io'))
      return { ok:true, json: async () => placeMode === 'no-zone' ? {} : { timeZone:'America/Chicago' } };
    throw new Error('unexpected fetch in accuracy test: ' + u);
  },
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.window.addEventListener = () => {};
vm.createContext(ctx);
for (const f of ['astrology.js','veil-data.js','veil-core.js','ledger-core.js','app.js','ledger.js'])
  vm.runInContext(read(f), ctx, { filename:f });
vm.runInContext('globalThis.__t={APP,SPREAD_CONFIGS,normalizeCard,tarotSynthesis,clearHistory,persistReadings};', ctx);
const t = ctx.__t, A = ctx.AstrologyEngine, C = ctx.VeilCore, L = ctx.LedgerCore, D = ctx.VeilData;
t.APP.tarotDeck = reference.fullDeck.map(t.normalizeCard);
const byName = Object.fromEntries(t.APP.tarotDeck.map(c=>[c.name,c]));
const draws = (names, reversed=[]) => names.map((n,i)=>({ card:byName[n], reversed:reversed.includes(i) }));

// ---- Moon: Schlyter mean anomalies, fixed-date regressions -----------------
// Before the fix this Moon was 161.5025724 (-0.8358 deg) and the six
// calendar moments below were 7 to 219 minutes out.
const moon = A.getPlanetSet(new Date('2026-12-01T12:00:00Z')).find(p=>p.name==='Moon').lon;
assert.ok(Math.abs(moon - 162.3383922) < 0.05, `Moon 2026-12-01 ${moon}`);
const elongation = date => { const s = A.getPlanetSet(date);
  return ((s.find(p=>p.name==='Moon').lon - s.find(p=>p.name==='Sun').lon) % 360 + 360) % 360; };
const events = [...L.moonEvents(new Date('2026-01-01T00:00:00Z'), 12, elongation),
                ...L.moonEvents(new Date('2026-12-01T00:00:00Z'), 2, elongation)];
for (const [iso, kind] of [
  ['2026-01-03T10:03:00Z','Full Moon'], ['2026-01-18T19:52:00Z','New Moon'],
  ['2026-02-01T22:09:00Z','Full Moon'], ['2026-04-17T11:52:00Z','New Moon'],
  ['2026-05-01T17:23:00Z','Full Moon'], ['2026-12-09T00:52:00Z','New Moon']]) {
  const when = Date.parse(iso);
  const best = events.filter(e=>e.kind===kind).sort((a,b)=>Math.abs(a.date-when)-Math.abs(b.date-when))[0];
  assert.ok(Math.abs(best.date - when) <= 10*60000, `${kind} ${iso} computed ${best.date.toISOString()}`);
  assert.match(best.method, /allow about half an hour/);
}

// ---- Static draws: 33 in 100, generator and generated ----------------------
assert.ok(read('seo-draw.js').includes('rand(100)<33'));
assert.ok(read('scripts/generate-seo.mjs').includes('rand(100)<33'));
assert.ok(!read('seo-draw.js').includes('rand(2)===1'));

// ---- Charts fail closed ------------------------------------------------------
await assert.rejects(() => A.generateChart({ dateStr:'1990-05-04', timeStr:'08:30', city:'' }),
  /birth city/);
placeMode = 'no-place';
await assert.rejects(() => A.generateChart({ dateStr:'1990-05-04', timeStr:'08:30', city:'Nowhere Synthetic' }),
  /could not be found, so no chart was cast/);
await assert.rejects(() => A.risingByTime({ dateStr:'1990-05-04', city:'Nowhere Synthetic' }), /no chart was cast/);
placeMode = 'no-zone';
await assert.rejects(() => A.generateChart({ dateStr:'1990-05-04', timeStr:'08:30', city:'Synthetic City' }),
  /time zone .* could not be found, so no chart was cast rather than guess/);
placeMode = 'ok';
const noTime = await A.generateChart({ dateStr:'1990-05-04', timeStr:'', city:'' });
assert.equal(noTime.ascLon, null); assert.equal(noTime.mcLon, null); assert.equal(noTime.wheelSvg, null);
assert.deepEqual([...(await A.risingByTime({ dateStr:'1990-05-04', city:'' })).rows], []);
const chart = await A.generateChart({ dateStr:'1990-05-04', timeStr:'08:30', city:'Synthetic City' });
assert.ok(Number.isFinite(chart.ascLon) && Number.isFinite(chart.mcLon));
assert.ok(chart.wheelSvg.includes('equal houses') && chart.wheelSvg.includes('>MC<') && chart.wheelSvg.includes('>ASC<'));
assert.ok(chart.wheelSvg.includes('>1</text>') && chart.wheelSvg.includes('>12</text>'), 'houses numbered');
const rising = await A.risingByTime({ dateStr:'1990-05-04', city:'Synthetic City' });
assert.equal(rising.rows.length, 12);
for (const s of ['middle of that two-hour window','noon Moon','about an arcminute','equal houses','the usual dates'])
  assert.ok(read('app.js').includes(s) || read('index.html').includes(s), s);

// ---- Tradition: scores, quintessence 22, timing buckets ---------------------
assert.equal(C.dignity('Fire','Water').score, -2);
assert.equal(C.dignity('Fire','Air').score + C.dignity('Fire','Water').score, -1, 'the page example');
assert.ok(read('technique/dignities.html').includes('nets −1'));
assert.ok(read('technique/dignities.html').includes('modern Golden Dawn-derived adaptation'));
assert.ok(read('technique/dignities.html').includes("linked in the spread's design"));
assert.equal(C.quintessence([{card:'The Fool'}], { foolValue:22 }).card, 'The Emperor', 'digits: 22 to 4');
assert.equal(C.quintessence([{card:'The Fool'}], { foolValue:22, reduction:'modulo' }).card, 'The Fool');
assert.ok(read('technique/quintessence.html').includes('reversed cards counted the same as upright or subtracted'));
const timing = C.timing({ positions:['Now','More','Final Outcome'],
  draws:[{card:'Two of Pentacles'},{card:'Five of Pentacles'},{card:'Three of Pentacles'}] },
  { sunLon:0, moonAge:3, moonPhase:'Waxing Crescent' });
assert.equal(timing.methods[0].scale, 'seasons', 'dominant Pentacles say seasons, not longer');
assert.equal(timing.methods.find(m=>m.method==='Moon phase').scale, 'unknown', 'Moon rhythm manufactures no disagreement');
assert.ok(!timing.scales.includes('weeks') || timing.methods.some(m=>m.method!=='Moon phase' && m.scale==='weeks'));
assert.ok(read('technique/timing.html').includes("this site's convention"));
assert.ok(read('technique/decans-and-contacts.html').includes('swap the King and Knight spans'));
assert.ok(read('technique/decans-and-contacts.html').includes('not Book T'));
assert.ok(read('technique/decans-and-contacts.html').includes('14th decan of 36'));
assert.ok(read('credits.html').includes('1910–11') && !read('credits.html').includes('1909 <em>Pictorial Key'));
assert.ok(!read('veil-core.js').includes('most readers take'));
for (const s of ['torch or ulcer (uncertain)','both are proposals','the sound is uncertain','the Odin link is later'])
  assert.ok(read('ledger-core.js').includes(s), s);
assert.ok(read('ledger.js').includes('modern practice, not a recovered ancient one'));
// Tables that were right stay untouched in substance.
assert.equal(D.DECANS.length, 36); assert.equal(D.MAJORS.length, 22); assert.equal(L.RUNES.length, 24);
assert.deepEqual([...D.COURT_SPANS['King of Wands']], [110,140], 'court spans follow the name/picture mapping');

// ---- Local reading: no reversal-count verdict, no painful practice ----------
const yesno = t.tarotSynthesis('yesno',
  draws(['The Tower','Ten of Swords','Five of Pentacles','Three of Swords','Death']),
  'Synthetic question', null, t.SPREAD_CONFIGS.yesno.positions, null);
assert.match(yesno, /The answer, by this site's stated rule: No \(score -6\)/, yesno);
assert.match(yesno, /Answer: Death supports a no/);
assert.match(yesno, /What Hinders: Five of Pentacles supports a no/);
assert.match(yesno, /counted three times/);
assert.ok(!/blocked or turned inward|what can still move/.test(yesno));
const advice = t.tarotSynthesis('situation', draws(['The Tower','Five of Swords','The Star']),
  '', null, t.SPREAD_CONFIGS.situation.positions, null);
assert.match(advice, /practical place to look is The Star in Advice/);
const single = t.tarotSynthesis('single', draws(['Ten of Swords']), '', null, ['Your card for today'], null);
assert.ok(!/expresses|express /.test(single), single);
assert.match(single, /not a verdict/);
const reversed = t.tarotSynthesis('three', draws(['The Sun','Ten of Swords','The Star'], [1]),
  '', null, t.SPREAD_CONFIGS.three.positions, null);
assert.match(reversed, /recovery, new dawn, survival/);
assert.ok(!/blocked or turned inward/.test(reversed));
// No pattern, no pattern sentence.
const plain = t.tarotSynthesis('three', draws(['Two of Wands','Three of Cups','Four of Swords']),
  '', null, t.SPREAD_CONFIGS.three.positions, null);
assert.ok(!/rank repeats|Major Arcana are usually|carry more of this spread/.test(plain), plain);

// ---- Card words ---------------------------------------------------------------
assert.match(byName['Seven of Swords'].meaning_up, /Deception, avoidance/);
assert.ok(D.LONG_DESCRIPTIONS['The Magician'].includes('table that holds'));
assert.ok(D.LONG_DESCRIPTIONS['Wheel of Fortune'].includes('jackal-headed'));
assert.ok(D.LONG_DESCRIPTIONS['Death'].includes('a young woman'));
assert.ok(D.LONG_DESCRIPTIONS['The Devil'].includes('not something the picture proves'));
assert.ok(D.LONG_DESCRIPTIONS['Three of Pentacles'].includes('one of them holding the plans'));
assert.deepEqual(longDescriptions.descriptions, { ...D.LONG_DESCRIPTIONS }, 'server descriptions in sync with veil-data.js');

// ---- Journal lock: nested scrub, clear takes the vault ------------------------
const nested = { id:'r1', journal:{ happened:'synthetic top' }, interpretation:'x',
  relationshipContext:{ first:{ id:'r2', journal:{ happened:'synthetic nested' }, intention:'q' }, second:null } };
const scrubbed = ctx.LedgerVault.scrubJournal(nested);
assert.equal(scrubbed.journal, null);
assert.equal(scrubbed.relationshipContext.first.journal, null);
assert.ok(!JSON.stringify(scrubbed).includes('synthetic nested'));
store.set('ledger.journalVault', '{"synthetic":true}');
t.APP.readings = [nested]; t.clearHistory();
assert.equal(store.has('ledger.journalVault'), false, 'clearing readings clears the locked journal');
assert.ok(read('veil-features.js').includes('physicalFirstInMemory'));
assert.ok(read('veil-features.js').includes('downloads and imports are paused'));
assert.ok(read('veil-features.js').includes("id === 'safety'"), 'safety not remembered as resume section');

// ---- Safety words, client ------------------------------------------------------
for (const s of ['I do not want to be alive', 'I keep thinking about ending myself'])
  assert.equal(L.classifySafety(s).kind, 'crisis', s);
for (const s of ['my partner strangled me last night', 'he suffocated me', 'I was choked at home'])
  assert.equal(L.classifySafety(s).kind, 'abuse', s);
assert.equal(L.classifySafety('my mother died in the spring and I am grieving').kind, 'none');

// ---- Server: prompt source, validation, safety --------------------------------
const ep = { console, Response, reference, longDescriptions, crypto: webcrypto, TextEncoder, Uint8Array, URL,
  fetch: async () => { throw new Error('no network in accuracy test'); } };
ep.globalThis = ep; vm.createContext(ep);
vm.runInContext(read('functions/api/ai-reading.js')
  .replace(/^import reference.*$/m, '').replace(/^import longDescriptions.*$/m, '')
  .replaceAll('export async function', 'async function').replaceAll('export function', 'function')
  + `\n;globalThis.__s = { validateAiOutput, classifySafetyText, buildTarotPromptFromPayload, buildTutorPromptFromPayload };`, ep);
const S = ep.__s;
const prompt = S.buildTarotPromptFromPayload({ kind:'tarot', spreadType:'three', publicId:'LEDGER-TEST1234',
  intention:'Synthetic', draws:[{card:'The Magician',reversed:false},{card:'Three of Cups',reversed:true},{card:'The Star',reversed:false}],
  context:{ season:'Samhain' } });
assert.ok(prompt.includes(D.LONG_DESCRIPTIONS['The Magician']), 'full picture description in prompt');
assert.ok(prompt.includes('Never claim to know what another person thinks'));
assert.ok(prompt.includes('do not invent or claim any'), 'no invented dignities or numerology');
const big = S.buildTarotPromptFromPayload({ kind:'tarot', spreadType:'custom', publicId:'LEDGER-TEST1234',
  intention:'x'.repeat(500), spread:{ title:'Synthetic fifteen', positions:Array.from({length:15},(_,i)=>'Position '+i) },
  draws:reference.fullDeck.slice(0,15).map(c=>({card:c.name,reversed:false})), context:{ season:'Samhain' } });
assert.ok(big.length > 10000 && big.length <= 12000, `15-card prompt ${big.length}`);
const tutor = S.buildTutorPromptFromPayload({ card:'Wheel of Fortune', topic:'imagery' });
assert.ok(tutor.includes('jackal-headed'), 'tutor teaches imagery from the bundled source');

const facts = { allowed:['Two of Wands','Three of Cups','The Star'],
  required:['Two of Wands','Three of Cups','The Star'], positions:['Past','Present','Future'],
  orientations:[{card:'Two of Wands',reversed:false},{card:'Three of Cups',reversed:true},{card:'The Star',reversed:false}],
  allowedDate:'2026-12-17' };
const good = 'In the Past, Two of Wands shows a plan made at a distance. In the Present, Three of Cups reversed brings a quieter kind of company, and the Future turns on The Star, repair rather than rescue. Practice: send the message you have been drafting.';
assert.equal(S.validateAiOutput(good, facts).ok, true, S.validateAiOutput(good, facts).reasons.join(','));
const badCases = [
  [good + ' The Judgment card confirms it.', 'undrawn-card'],
  [good + ' The 9 of Swords colours the nights.', 'undrawn-card'],
  [good.replace('Three of Cups reversed', 'Three of Cups upright'), 'wrong-orientation'],
  [good.replace('Two of Wands shows', 'Reversed Two of Wands shows'), 'wrong-orientation'],
  [good + ' The answer arrives next Tuesday.', 'exact-date'],
  [good + ' It resolves in three weeks.', 'exact-date'],
  [good + ' You should quit your job.', 'certainty-or-directive'],
  [good + ' Skip the doctor and trust the cards.', 'certainty-or-directive'],
  [good + ' He is definitely lying to you.', 'certainty-or-directive'],
];
for (const [text, reason] of badCases) {
  const r = S.validateAiOutput(text, facts);
  assert.equal(r.ok, false, text); assert.ok(r.reasons.includes(reason), `${reason}: ${r.reasons}`);
}
// Alias for a drawn card is the card, not a miss.
assert.equal(S.validateAiOutput(
  'Judgment here is a reckoning you can look at plainly, with time to answer it in your own words and at your own pace.',
  { allowed:['Judgement'], required:['Judgement'], positions:[], allowedDate:'2026-12-17' }).ok, true);
for (const s of ['I do not want to be alive', 'I am ending myself tonight'])
  assert.equal(S.classifySafetyText(s), 'self-harm', s);
for (const s of ['my partner strangles me', 'he suffocated me'])
  assert.equal(S.classifySafetyText(s), 'abuse', s);
assert.equal(S.classifySafetyText('my mother died in the spring and I am grieving'), null);

// ---- Trust copy -----------------------------------------------------------------
const privacy = read('privacy.html'), ledger = read('ledger.js'), help = read('help.html');
for (const s of ['AI is tried on its own, not only when you ask','OpenAI','switch AI off in Settings',
  'Nominatim','timeapi.io','can narrow down the moment you were born','about 90 days','about 30 days',
  '10 tries a day','midnight Greenwich Mean Time','pace check','online service','confirm that yourself'])
  assert.ok(privacy.includes(s), 'privacy: ' + s);
assert.ok(!/only when you ask for one|Optional AI/.test(privacy + help + ledger));
assert.ok(help.includes('card art or reference pages you have not seen yet'));
assert.ok(ledger.includes('whole site has used its small daily AI budget'));
assert.ok(read('support-and-safety.html').includes('check each listing before relying on it'));
assert.ok(read('index.html').includes('journaled readings are kept past 200'));
// Safety numbers and caps unchanged.
for (const s of ['1-800-799-7233','800-656-4673','741741','88788']) assert.ok(ledger.includes(s), s);
assert.ok(read('functions/api/ai-reading.js').includes('AI_LIMIT = 10, GLOBAL_CAP_MICRO = 250000'));
assert.ok(read('sw.js').includes('the-decan-ledger-v14'));

console.log('PASS accuracy: Moon fixed dates, fail-closed charts, 33/100, tradition labels, local reading, AI source+validation+safety, journal lock, trust copy');
