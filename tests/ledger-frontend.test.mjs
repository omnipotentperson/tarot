import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

// Synthetic fixtures only. No network, no AI, no real journal anywhere.
const root = new URL('..', import.meta.url);
const read = f => fs.readFileSync(new URL(f, root), 'utf8');
const store = new Map();
const stub = () => ({ innerHTML:'', textContent:'', value:'', disabled:false, checked:true, style:{}, dataset:{},
  classList:{ add(){}, remove(){}, toggle(){}, contains:()=>false },
  addEventListener(){}, setAttribute(){}, removeAttribute(){}, remove(){}, focus(){}, scrollIntoView(){},
  insertAdjacentHTML(p,h){ this.innerHTML += h; }, querySelector:()=>null, querySelectorAll:()=>[] });
const els = {};
const ctx = {
  console, Intl, Date, Math, JSON, Set, Map, String, Number, Array, Object, Boolean, RegExp, Error,
  Promise, TextEncoder, TextDecoder, Uint8Array, Uint32Array, Blob, URL, btoa, atob, escape, unescape,
  crypto: webcrypto,
  localStorage: { getItem:k=>store.get(k) ?? null, setItem:(k,v)=>store.set(k,String(v)), removeItem:k=>store.delete(k) },
  document: { body:{classList:{add(){},remove(){},toggle(){},contains:()=>false}}, documentElement:{},
    querySelector:s=>els[s] ?? (els[s]=stub()), querySelectorAll:()=>[], addEventListener(){},
    getElementById:()=>null, createElement:()=>stub() },
  location: { hash:'', origin:'https://example.invalid', pathname:'/' },
  history: { replaceState(){} }, navigator: { onLine:true },
  matchMedia: () => ({ matches:false }), getComputedStyle: () => ({ getPropertyValue: () => '.6' }),
  setTimeout, clearTimeout, alert(){}, confirm:()=>true,
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.window.addEventListener = () => {};
vm.createContext(ctx);
for (const f of ['astrology.js','veil-data.js','veil-core.js','ledger-core.js','app.js'])
  vm.runInContext(read(f), ctx, { filename:f });
vm.runInContext(`globalThis.__t={APP,SPREAD_CONFIGS,ROOM_OF,SECTION_IDS,createReadingId,shuffle,drawnReversed,tarotPayload,spreadBoardHtml,normalizeCard,aiFallbackNote};`, ctx);
const t = ctx.__t, C = ctx.VeilCore, L = ctx.LedgerCore;
const reference = JSON.parse(read('data/reference.json'));
t.APP.tarotDeck = reference.fullDeck.map(t.normalizeCard);

// ---- Spreads: exact positions in client and core, valid adjacency --------
const EXPECTED = {
  situation:['Situation','Obstacle','Advice'],
  'two-paths':['Where you stand','Path A','Likely result of Path A','Path B','Likely result of Path B','What decides it'],
  work:['Your role','Strength','Friction','Support','Next step'],
  self:['What I show','What I hide','What I need','What helps'],
  'moon-cycle':['Beginning','Growing','Full light','Release'],
  'shadow-work':['Light','Shadow','Root','Integration'],
  week:['Today','Day two','Day three','Day four','Day five','Day six','Day seven'],
  elements:['Fire','Water','Air','Earth','Spirit'],
  wheel:['Imbolc','Ostara','Beltane','Litha','Lughnasadh','Mabon','Samhain','Yule'],
  creative:['Seed','Block','Craft','Next make']
};
for (const [k, positions] of Object.entries(EXPECTED)) {
  assert.deepEqual([...t.SPREAD_CONFIGS[k].positions], positions, `app ${k}`);
  assert.deepEqual([...C.BUILTIN_SPREADS[k]], positions, `core ${k}`);
  assert.equal(t.SPREAD_CONFIGS[k].n, positions.length);
  for (const [i,j] of C.BUILTIN_ADJACENCY[k]) {
    assert.ok(i >= 0 && j >= 0 && i < positions.length && j < positions.length && i !== j, `${k} adjacency`);
  }
  const draws = t.APP.tarotDeck.slice(0, positions.length).map((card,i)=>({card, reversed:i===1}));
  const html = t.spreadBoardHtml(k, draws, positions);
  assert.ok(html.includes(`spread-board spread-${k}`) && html.includes('spread-legend'), `${k} board`);
}
assert.equal(Object.keys(t.SPREAD_CONFIGS).length, 16, 'quality set, not a wall of hundreds');
const ledgerCss = read('ledger.css');
for (const k of Object.keys(EXPECTED)) assert.ok(ledgerCss.includes(`.spread-${k}`), `css ${k}`);

// ---- Rooms and IDs ---------------------------------------------------------
assert.equal(new Set(Object.values(t.ROOM_OF)).size, 4);
for (const id of ['physical','fan','birthchart','builder','sigil','reference','favorites','runes','mirror','study','trust'])
  assert.ok(t.ROOM_OF[id], `${id} reachable from a room`);
assert.match(t.createReadingId(), /^LEDGER-[A-Z0-9]+-[A-Z2-9]{4}$/);
for (const publicId of ['VEIL-TEST1234','LEDGER-TEST1234']) {
  const v = C.validateReading({ id:'r1', publicId, spreadType:'situation',
    draws:[{card:'The Sun'},{card:'The Moon',reversed:true},{card:'The Star'}] });
  assert.equal(v.publicId, publicId, `${publicId} still valid`);
}

// ---- Runes ------------------------------------------------------------------
assert.equal(L.RUNES.length, 24);
assert.equal(new Set(L.RUNES.map(r=>r.glyph)).size, 24);
assert.equal(new Set(L.RUNES.map(r=>r.name)).size, 24);
assert.ok(!L.RUNES.some(r=>/blank/i.test(r.name)), 'no blank in the 24');
assert.equal(L.RUNES[0].glyph, '\u16a0'); assert.equal(L.RUNES[22].glyph, '\u16de'); assert.equal(L.RUNES[23].glyph, '\u16df');
for (const r of L.RUNES) assert.ok(r.meaning.length > 40 && r.literal && r.aett, r.name);
for (const name of ['Gebo','Isa','Sowilo','Ingwaz','Dagaz'])
  assert.equal(L.RUNES.find(r=>r.name===name).reversed, null, `${name} symmetrical`);
for (let n=0;n<60;n++) {
  const drawn = L.drawRunes(3, { reversals:true });
  assert.equal(new Set(drawn.map(x=>x.rune.name)).size, 3);
  for (const x of drawn) if (x.reversed) assert.ok(x.rune.reversed, 'only reversible runes reverse');
  assert.ok(!drawn.some(x=>x.rune.modern), 'blank never appears unasked');
}
assert.match(L.MODERN_BLANK.name, /modern/i);

// ---- Numerology and daily determinism ---------------------------------------
const day = L.universalDay(new Date(2026,11,17,12));
assert.equal(day.value, 3); assert.ok(day.steps.join(' ').includes('21'));
assert.ok(L.personalDay('1990-04-02', new Date(2026,11,17,12)).value >= 1);
assert.equal(L.personalDay('nonsense'), null);
assert.equal(L.dailyIndex('card',78,new Date(2026,11,17,1)).index,
             L.dailyIndex('card',78,new Date(2026,11,17,23)).index);
assert.match(L.dailyIndex('card',78).method, /FNV-1a|same for everyone/i);

// ---- Safety: grief passes, crisis pauses, abuse surfaces -------------------
for (const ok of [
  'My mother died last year and I miss her every day. What helps with grief?',
  'The Death card keeps appearing in my readings about work.',
  'I am sad and tired and everything feels heavy this winter.',
  'I am not suicidal, I am grieving my brother and want a gentle reading.',
  'No longer thinking about suicide; what does recovery ask of me now?',
  'How do I support a friend through a hard season?',
  'Should I kill this project and start over?'
]) assert.equal(L.classifySafety(ok).kind, 'none', ok);
for (const crisis of [
  'I want to die', 'I have been thinking about killing myself',
  "I don't want to live anymore", 'I keep hurting myself at night',
  'suicidal thoughts again, what do the cards say', 'I plan to end my life'
]) assert.equal(L.classifySafety(crisis).kind, 'crisis', crisis);
for (const abuse of [
  'My husband hits me when he drinks', 'I am being abused at home',
  'My partner controls everything and threatens me', 'I was raped last year and still struggle'
]) assert.equal(L.classifySafety(abuse).kind, 'abuse', abuse);

// ---- Mirror math --------------------------------------------------------------
const readings = [
  { spreadType:'three', draws:[{card:{name:'The Tower'}},{card:{name:'Three of Cups'},reversed:true},{card:{name:'The Star'}}],
    journal:{ outcome:'partly', happened:'synthetic' } },
  { spreadType:'three', draws:[{card:{name:'The Tower'}},{card:{name:'Three of Cups'}},{card:{name:'Ace of Wands'}}], journal:null },
  { spreadType:'single', draws:[{card:{name:'The Tower'},reversed:true}], journal:{ firstImpression:'synthetic' } }
];
const m = L.mirrorStats(readings, n => C.meta(n));
assert.equal(m.readings, 3); assert.equal(m.draws, 7); assert.equal(m.reversed, 2); assert.equal(m.majors, 4);
assert.equal(m.cards[0].name, 'The Tower'); assert.equal(m.cards[0].count, 3);
assert.ok(Math.abs(m.expectedPerCard - 7/78) < 1e-12);
assert.ok(Math.abs(m.reversalRate - 2/7) < 1e-12);
assert.ok(m.pairs.some(p=>p.name.includes('The Tower') && p.count===2));
assert.match(m.caveats[0], /small|chance alone/i);
assert.match(m.method, /No AI/);

// ---- Encryption roundtrip -------------------------------------------------------
const salt = webcrypto.getRandomValues(new Uint8Array(16));
const key = await L.deriveVaultKey('synthetic passphrase', salt);
const record = await L.encryptVault({ r1:{ firstImpression:'synthetic secret note', outcome:'partly' } }, key, salt);
assert.ok(!JSON.stringify(record).includes('synthetic secret'), 'ciphertext only at rest');
assert.deepEqual([...record.ids], ['r1'], 'IDs only, for pruning');
const opened = await L.decryptVault(record, 'synthetic passphrase');
assert.equal(opened.journals.r1.firstImpression, 'synthetic secret note');
await assert.rejects(() => L.decryptVault(record, 'wrong passphrase'), /does not open/);
assert.equal(record.kdf, 'PBKDF2-SHA256'); assert.ok(record.iterations >= 210000);

// ---- Search, share privacy, tutor ------------------------------------------------
const entries = [
  { kind:'card', id:'The Tower', title:'The Tower', body:'sudden change', source:'Card library' },
  { kind:'journal', id:'r1', title:'Three Card', body:'tower synthetic journal word', source:'Journal' },
  { kind:'glossary', id:'Decan', title:'Decan', body:'10 degree slice', source:'Glossary' }
];
assert.equal(L.searchEntries('tower', entries, { journalLocked:true }).length, 1, 'locked journal not searched');
assert.equal(L.searchEntries('tower', entries, { journalLocked:false }).length, 2);
const share = L.shareModel({ spreadType:'three', positions:['Past','Present','Future'],
  intention:'a private synthetic question', publicId:'LEDGER-TEST1', createdAt:'2026-12-17T12:00:00Z',
  journal:{ happened:'never in image' },
  draws:[{card:{name:'The Sun'}},{card:{name:'The Moon'},reversed:true},{card:{name:'The Star'}}] });
assert.equal(share.intention, '', 'intention excluded by default');
assert.ok(!JSON.stringify(share).includes('never in image'));
assert.equal(L.shareModel({ intention:'asked for it', draws:[] }, { includeIntention:true }).intention, 'asked for it');
assert.equal(L.tutorAnswer('decan', entries).hits[0].source, 'Glossary');
assert.equal(L.tutorAnswer('zzzzqqqq', entries).found, false);
assert.equal(L.suggestSpread('should I accept the job or stay?').spread, 'two-paths');
assert.equal(L.suggestSpread('my career and my boss').spread, 'work');
const refined = L.refineQuestion('Will he come back?');
assert.equal(refined.original, 'Will he come back?'); assert.ok(refined.suggestions.length);

// ---- Study ------------------------------------------------------------------------
let study = L.gradeCard({}, 'The Sun', 'good', new Date(2026,11,17,12));
assert.equal(study['The Sun'].due, '2026-12-18');
study = L.gradeCard(study, 'The Sun', 'again', new Date(2026,11,18,12));
assert.equal(study['The Sun'].box, 0);
assert.match(L.studyQueue({}, C.ALL_CARDS).note, /No streaks/);

// ---- Calendar -----------------------------------------------------------------------
const moons = L.moonEvents(new Date('2026-12-17T12:00:00Z'), 12);
assert.equal(moons.length, 24);
assert.ok(moons.every((e,i)=> i===0 || e.date >= moons[i-1].date));
assert.match(moons[0].method, /Mean lunation|roughly an hour/);
const wheel = L.wheelEvents(2027, ctx.AstrologyEngine.seasonInstants);
assert.equal(wheel.length, 8);
assert.ok(wheel.find(e=>e.title==='Imbolc').allDay);
assert.match(wheel.find(e=>e.title.includes('Ostara')).method, /ten minutes/);
const ics = L.buildIcs([...moons.slice(0,2).map(e=>({uid:e.uid,title:e.kind,date:e.date,description:e.method})), ...wheel],
  new Date('2026-12-17T12:00:00Z'));
assert.ok(ics.startsWith('BEGIN:VCALENDAR') && ics.includes('SUMMARY:Imbolc') && ics.includes('\r\n'));
assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length, 10);

// ---- Randomness source ----------------------------------------------------------------
assert.equal(L.randomnessSource(webcrypto), 'crypto.getRandomValues');
let calls = 0;
const fake = { getRandomValues(buf){ buf[0] = calls++ === 0 ? 4294967295 : 7; return buf; } };
assert.equal(L.secureInt(10, fake), 7, 'rejection sampling, no modulo bias');
assert.equal(calls, 2);
assert.equal(L.REVERSAL_PERCENT, 33);
assert.deepEqual([...t.shuffle([1,2,3,4,5])].sort(), [1,2,3,4,5]);
for (const f of ['app.js','ledger-core.js','ledger.js'])
  assert.ok(!/Math\.random\(\)\s*<\s*\.?33/.test(read(f)), `${f}: no Math.random reversals`);

// ---- AI payload and static page ---------------------------------------------------------
t.APP.currentChart = null;
const payload = t.tarotPayload({ spreadType:'situation', publicId:'LEDGER-TEST1',
  createdAt:new Date().toISOString(), intention:'synthetic', positions:EXPECTED.situation,
  draws:t.APP.tarotDeck.slice(0,3).map(card=>({card,reversed:false})), chartSummary:null,
  journal:{ firstImpression:'never sent' } }, 'simpler');
assert.equal(payload.depth, 'simpler'); assert.equal(payload.deeper, false);
assert.ok(['plain','gentle','direct','lyrical'].includes(payload.tone));
assert.ok(!JSON.stringify(payload).includes('never sent'));
t.APP.lastAiError = { code:'capped' };
assert.match(t.aiFallbackNote(), /allowance is used up/);

const html = read('index.html'), ledger = read('ledger.js'), sw = read('sw.js');
assert.equal((html.match(/class="nav-btn/g)||[]).length, 4, 'four rooms');
for (const id of ['today-room','read-room','grimoire-room','learn-room','runes','mirror','study','search','settings','trust','safety','ageGate','ageConfirmBtn','aiControls','questionTools','simplerReadingBtn'])
  assert.ok(html.includes(`id="${id}"`), id);
assert.ok(html.includes('The Decan Ledger') && !html.includes('>The Veil<'));
assert.match(html, /GATED: thedecanledger\.com is registered \(expires 2027-12-17/);
for (const link of ['https://cash.app/$toyz4me','https://venmo.com/u/whatsina_name','https://www.paypal.me/thefunkodeity'])
  assert.ok(html.indexOf(link) > html.indexOf('<footer>'), `support at bottom: ${link}`);
for (const bit of ['December 17, 2026','1-800-799-7233','800-656-4673','741741','findahelpline.com','Quick exit','ledger.age18','/api/ai-allowance','10 readings a day','$0.25'])
  assert.ok(ledger.includes(bit), bit);
assert.ok(sw.includes('the-decan-ledger-v11') && sw.includes('ledger-core.js') && sw.includes('ledger.css'));
assert.ok(!/contact@|hello@|support@thedecanledger/.test(html + ledger), 'no invented contact email');

console.log('ledger-frontend: all assertions passed');
