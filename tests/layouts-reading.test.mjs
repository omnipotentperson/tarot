import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Synthetic fixtures only; AI is mocked, no network, no keys.
const root = new URL('..', import.meta.url);
const read = f => fs.readFileSync(new URL(f, root), 'utf8');
const store = new Map();
const stub = () => ({ innerHTML:'', textContent:'', value:'', disabled:false, checked:true, style:{}, dataset:{},
  classList:{ add(){}, remove(){}, toggle(){}, contains:()=>false },
  addEventListener(){}, setAttribute(){}, removeAttribute(){}, remove(){}, focus(){},
  insertAdjacentHTML(pos, html){ this.innerHTML += html; }, querySelector:()=>null, querySelectorAll:()=>[] });
const els = {};
const context = {
  console, Intl, Date, Math, JSON, Set, Map, String, Number, Array, Object, Boolean, RegExp, Error,
  crypto: { randomUUID: () => 'test-uuid' },
  localStorage: { getItem:k=>store.get(k) ?? null, setItem:(k,v)=>store.set(k,String(v)) },
  document: { body:{classList:{add(){},remove(){},contains:()=>false}}, documentElement:{},
    querySelector:s=>els[s] ?? (els[s]=stub()), querySelectorAll:()=>[], addEventListener(){}, getElementById:()=>null },
  matchMedia: () => ({ matches:false }), getComputedStyle: () => ({ getPropertyValue: () => '.6' }),
  setTimeout, clearTimeout,
};
context.window = context; context.globalThis = context;
context.window.addEventListener = () => {};
vm.createContext(context);
vm.runInContext(read('astrology.js'), context);
vm.runInContext(read('app.js') + '\n;globalThis.__t={APP,SPREAD_CONFIGS,buildCardMarkup,spreadBoardHtml,composeReadingHtml,validatedSharedReading,enhanceTarotReading,regenerateDeeperReading,grimoireBoardHtml,boardSpreadType,normalizeCard};', context);
const t = context.__t;
const reference = JSON.parse(read('data/reference.json'));
t.APP.tarotDeck = reference.fullDeck.map(t.normalizeCard);
const byName = Object.fromEntries(t.APP.tarotDeck.map(c=>[c.name,c]));
const NAMES = ['The High Priestess','Knight of Pentacles','Four of Pentacles','The Moon','The Star','Eight of Wands','Queen of Cups','The Tower','Nine of Swords','The Sun'];
const drawsFor = n => NAMES.slice(0,n).map((name,i)=>({card:byName[name], reversed:[1,3,7].includes(i)}));

// Every board: DOM order is position order, numbered, legend + toggle for
// multi-card spreads, accessible labels carry position, name, orientation.
for (const [type, cfg] of Object.entries(t.SPREAD_CONFIGS)) {
  const html = t.spreadBoardHtml(type, drawsFor(cfg.n), cfg.positions);
  assert.ok(html.includes(`spread-board spread-${type}`), type);
  let at = -1;
  cfg.positions.forEach((pos,i) => {
    const i2 = html.indexOf(`pos-${i+1}"`);
    assert.ok(i2 > at, `${type} DOM order at ${i+1}`); at = i2;
    assert.ok(html.includes(pos), `${type} ${pos}`);
  });
  if (cfg.n > 1) {
    assert.ok(html.includes('data-spread-view="board"') && html.includes('data-spread-view="list"'), type+' toggle');
    assert.ok(html.includes(`spread-legend legend-${type}`), type+' legend');
    assert.ok(html.includes('aria-label="') && html.includes(', reversed. Open card details"'), type+' aria reversed');
  } else assert.ok(!html.includes('spread-legend'), 'daily has no legend');
}
assert.equal(t.boardSpreadType('fan'), 'single');
assert.ok(t.spreadBoardHtml('fan', drawsFor(1), ['Chosen Card']).includes('spread-single'));

// Artwork is data-driven: no deck filenames/sizes in layout markup.
const card = t.buildCardMarkup({card:{...byName['The Sun'], image:'assets/other-deck/sun.webp'}, reversed:true}, 'Answer', 4, 5);
assert.ok(card.includes('assets/other-deck/sun.webp') && !/width="\d+" height=/.test(card));

const reading = { publicId:'VEIL-SYNTHETIC', createdAt:new Date().toISOString(), spreadType:'celtic',
  positions:t.SPREAD_CONFIGS.celtic.positions, draws:drawsFor(10), intention:'A synthetic question', chartSummary:null };

// Pending: calm wait only, no template, no card notes presented as final.
const pending = t.composeReadingHtml(reading, 'pending');
assert.ok(pending.includes('Reading the cards') && pending.includes('role="status"'));
assert.ok(!pending.includes('one movement') && !pending.includes('Card notes'));

// AI success IS the reading; patterns then card notes follow; no template.
reading.aiText = 'MOCKED AI OPENING.\n\nMocked second paragraph.';
const ai = t.composeReadingHtml(reading, 'ai');
assert.ok(ai.indexOf('MOCKED AI OPENING') < ai.indexOf('Patterns in the spread'));
assert.ok(ai.indexOf('Patterns in the spread') < ai.indexOf('Card notes'));
assert.ok(!ai.includes('one movement') && !ai.includes('Local reading') && !ai.includes('Deeper reading:'));

// Local fallback is plainly labelled and complete.
const local = t.composeReadingHtml({...reading, aiText:''}, 'local',
  'Local reading — the AI reading is unavailable right now, so this was woven on your device from the cards themselves.');
assert.ok(local.includes('reading-source') && local.includes('AI reading is unavailable'));
assert.ok(local.includes('one movement') && local.includes('Card notes'));

// Legacy saved HTML is never re-shown; structured cards + aiText recompose.
const legacy = {...reading, interpretation:'<p>OLD TEMPLATE</p><script>x</script>', baseInterpretation:'<p>OLD</p>'};
const recomposed = t.composeReadingHtml(legacy, legacy.aiText ? 'ai' : 'local');
assert.ok(!recomposed.includes('OLD TEMPLATE') && !recomposed.includes('<script>') && recomposed.includes('MOCKED AI OPENING'));

// Shared links: AI text leads when present, labelled local when absent.
const sharedAi = t.validatedSharedReading({ spreadType:'three', publicId:'VEIL-TEST1234', intention:'Synthetic',
  aiText:'SHARED AI TEXT.', draws:[{card:'The Sun'},{card:'The Moon',reversed:true},{card:'The Star'}] });
assert.ok(sharedAi.interpretation.indexOf('SHARED AI TEXT') < sharedAi.interpretation.indexOf('Card notes'));
assert.ok(!sharedAi.interpretation.includes('one movement'));
const sharedLocal = t.validatedSharedReading({ spreadType:'three', publicId:'VEIL-TEST1234',
  draws:[{card:'The Sun'},{card:'The Moon',reversed:true},{card:'The Star'}] });
assert.ok(sharedLocal.interpretation.includes('Local reading') && sharedLocal.interpretation.includes('no AI text'));

// Fan readings use the same composer and board.
const fan = { publicId:'VEIL-SYNTHETIC', spreadType:'fan', positions:['Chosen Card'],
  draws:[{card:byName['The Moon'], reversed:true}], intention:'Intuitive fan draw', chartSummary:null, aiText:'FAN AI.' };
assert.ok(t.composeReadingHtml(fan,'ai').includes('FAN AI.'));

// Mocked enhance: success promotes AI, failure lands on labelled local.
t.APP.currentReading = reading; t.APP.readings = [reading];
context.fetch = async () => ({ ok:true, json: async () => ({ content:[{text:'ENHANCED MOCK.'}] }) });
await t.enhanceTarotReading(reading);
assert.equal(reading.aiText, 'ENHANCED MOCK.');
assert.ok(els['#readingText'].innerHTML.includes('ENHANCED MOCK.') && !els['#readingText'].innerHTML.includes('one movement'));
const r2 = {...reading, aiText:'', draws:drawsFor(10)}; t.APP.currentReading = r2; t.APP.readings = [r2];
context.fetch = async () => ({ ok:false, status:503 });
await t.enhanceTarotReading(r2);
assert.ok(els['#readingText'].innerHTML.includes('Local reading — the AI reading is unavailable'));

// Regenerate failure keeps the current reading; success replaces it whole.
const before = r2.interpretation;
await t.regenerateDeeperReading();
assert.equal(r2.interpretation, before);
context.fetch = async () => ({ ok:true, json: async () => ({ content:[{text:'DEEPER MOCK.'}] }) });
await t.regenerateDeeperReading();
assert.ok(r2.interpretation.includes('DEEPER MOCK.') && !r2.interpretation.includes('one movement'));

// Print/grimoire board reuses spread class + position areas, upright text.
const print = t.grimoireBoardHtml(reading);
assert.ok(print.includes('grimoire-cards spread-celtic') && print.includes('pos-10') && print.includes('The Challenge') && print.includes('↻ Reversed'));

// CSS geometry + orientation + deck variables.
const css = read('styles.css'), app = read('app.js');
assert.ok(!/\.tarot-card-inner\.reversed\{transform/.test(css), 'tile never rotates');
assert.ok(css.includes('.tarot-card-inner.reversed .card-img-wrap img') && css.includes('rotate(180deg)'));
for (const s of ['--card-aspect: .6','--card-fit: cover','--card-back:','aspect-ratio:var(--card-aspect)',
  'grid-template-areas:". . . . p10"','rotate(90deg)','rotate(270deg)','". p3 p4 p5 ."',
  '"p1 . p2" "p4 p3 p5" ". p6 ."','"p1 p2 p3 p4" ". p5 p5 ."','.spread-board.view-list',
  '@media (max-width:600px)','prefers-reduced-motion','reading-pending'])
  assert.ok(css.includes(s), s);
assert.ok(!css.includes('114px;height:190px') && !app.includes('width="114"'), 'no baked card size');
assert.ok(app.includes("getPropertyValue('--card-aspect')"), 'fan follows deck aspect');
// Renamed build: new cache, brand module precached, card back optional so
// a missing binary cannot reject the whole offline install.
const sw = read('sw.js');
assert.ok(sw.includes('the-decan-ledger-v11') && sw.includes("'./brand.js'"));
assert.ok(sw.includes("const OPTIONAL = ['./assets/card-back.png']") && sw.includes('.catch(() => {})'));
assert.ok(!/const ASSETS = \[[^\]]*card-back/.test(sw), 'card back not in required precache');
assert.ok(read('index.html').includes('id="modalContext"'));
console.log('PASS spread boards, reversed artwork only, pending/AI/local, legacy+shared+fan, mocked enhance/regenerate, print, deck variables');
