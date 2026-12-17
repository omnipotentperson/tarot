// The Decan Ledger — static reference-page generator (Node, no dependencies).
// Source material is only the site's bundled data (data/reference.json,
// veil-data.js) plus the human-written templates in this file. No network,
// no AI, no trackers. Run:  node scripts/generate-seo.mjs
// Config: BASE_URL (default https://thedecanledger.com), SEO_YEAR (default 2027).
// thedecanledger.com is registered (expires 2027-12-17); DNS/redirects are
// still gated — see docs/operations.md. Regenerating never deploys anything.
import {readFileSync, writeFileSync, mkdirSync, rmSync, existsSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.BASE_URL || 'https://thedecanledger.com').replace(/\/+$/,'');
const YEAR = Number(process.env.SEO_YEAR || 2027);
const STAMP = '17 December 2026';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const json = p => JSON.parse(readFileSync(join(ROOT,p),'utf8'));
const deck = json('data/reference.json').fullDeck;
const images = json('data/card-images.json');
globalThis.window = globalThis;
eval(readFileSync(join(ROOT,'veil-data.js'),'utf8'));      // sets globalThis.VeilData
eval(readFileSync(join(ROOT,'astrology.js'),'utf8'));      // sets window.AstrologyEngine
const D = globalThis.VeilData, A = globalThis.AstrologyEngine;
if (deck.length !== 78) throw new Error(`expected 78 cards, got ${deck.length}`);

const SUPPORT = [['Cash App','https://cash.app/$toyz4me'],['Venmo','https://venmo.com/u/whatsina_name'],['PayPal','https://www.paypal.me/thefunkodeity']];
const pages = []; // {path,title,desc,body,draw,safety}
const add = (path,title,desc,body,opts={}) => pages.push({path,title,desc,body,...opts});
const prefix = p => '../'.repeat(p.split('/').length-1);
const linkList = (p,items) => `<ul class="index-list">${items.map(([href,label,note])=>`<li><a href="${prefix(p)}${esc(href)}">${esc(label)}</a>${note?` <span>${esc(note)}</span>`:''}</li>`).join('')}</ul>`;
const drawBox = (positions,label) => `<section class="draw" data-draw aria-label="${esc(label)}">
<h2>Draw here</h2>
<p>The draw runs in your browser with cryptographic randomness. There is no question box on this page and nothing about the draw is sent anywhere.</p>
<script type="application/json" data-positions>${JSON.stringify(positions).replace(/</g,'\\u003c')}</script>
<p><label><input type="checkbox" data-reversals checked> Allow reversed cards</label></p>
<p><button type="button" data-draw-button>Draw ${positions.length===1?'one card':positions.length+' cards'}</button></p>
<div data-draw-result aria-live="polite"><p>No cards drawn yet.</p></div>
<noscript><p>Drawing needs JavaScript. The meanings and positions above work without it.</p></noscript></section>`;

function correspondence(card){
  const m = D.MAJORS.find(x=>x[0]===card.name);
  if (m) return {rows:[['Number',String(m[1])],['Element used for dignities',m[2]],
    ['Golden Dawn-style attribution',`${m[4]} (${m[3]})`],...(m[5]?[['Later link, noted not led with',m[5]]]:[])],
    note:'Traditions differ. This site states its convention instead of pretending there is only one.'};
  const d = D.DECANS.find(x=>x[0]===card.name);
  if (d){ const start=(D.SIGNS.indexOf(d[1])*30)+(d[2]-1)*10;
    return {rows:[['Suit element',D.SUIT_ELEMENT[card.suit]],['Decan',`${d[1]} ${['I','II','III'][d[2]-1]}`],
      ['Zodiac span',`${(d[2]-1)*10}°–${d[2]*10}° ${d[1]} (longitude ${start}°–${start+10}°)`],['Chaldean ruler',d[3]]],
      note:'One of the 36 decans: twelve signs × three 10° faces, assigned to the numbered cards 2–10.'}; }
  const span = D.COURT_SPANS[card.name];
  if (span){ const at=l=>`${l%30}° ${D.SIGNS[Math.floor(((l%360)+360)%360/30)]}`;
    return {rows:[['Suit element',D.SUIT_ELEMENT[card.suit]],['Court span',`${at(span[0])} to ${at(span[1])} (30°)`]],
      note:'King, Queen and Knight spans start 20° into one sign and end 20° into the next in this convention.'}; }
  return {rows:[['Suit element',D.SUIT_ELEMENT[card.suit]],['Elemental quadrant',D.QUADRANTS[card.suit].join(', ')]],
    note:'Aces and Pages hold a whole elemental quadrant here. That is too broad for a contact claim, so this site shows it for reference only.'};
}

// ---- Cards -----------------------------------------------------------------
for (const [i,card] of deck.entries()){
  const p=`cards/${slug(card.name)}.html`, c=correspondence(card), img=images[card.name];
  const prev=deck[(i+77)%78], next=deck[(i+1)%78];
  add(p,`${card.name} tarot card meaning`,
    `${card.name}: upright and reversed meanings, a plain description of the 1909 Pamela Colman Smith image, and its stated correspondence.`,
    `<p class="kicker">${esc(card.arcana)}${card.suit!=='major'?` · ${esc(card.suit[0].toUpperCase()+card.suit.slice(1))}`:''}</p>
<h1>${esc(card.name)}</h1>
${img?`<figure><img data-card-img src="../${esc(img)}" alt="${esc(card.name)}, 1909 card illustration by Pamela Colman Smith" width="360" height="620" loading="lazy" decoding="async"><figcaption>Illustration by Pamela Colman Smith, first published 1909. See <a href="../credits.html">credits</a> for source and limits.</figcaption></figure>`:''}
<p class="lede">${esc(card.desc)}</p>
<h2>Upright</h2><p>${esc(card.meaning_up)}</p>
<h2>Reversed</h2><p>${esc(card.meaning_rev)}</p>
<p>A reversal is a reading convention, not a fact about the card. <a href="../technique/reversals.html">How this site treats reversals</a>.</p>
<h2>What is in the picture</h2><p>${esc(D.LONG_DESCRIPTIONS[card.name]||card.desc)}</p>
<h2>Correspondence, with the convention named</h2>
<table><caption>${esc(card.name)} correspondence used by The Decan Ledger</caption><tbody>
${c.rows.map(([k,v])=>`<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('\n')}</tbody></table>
<p>${esc(c.note)} <a href="../technique/decans-and-contacts.html">Decans and contacts, with the maths</a>.</p>
${drawBox(['One card'],`One-card draw`)}
<p><a href="../index.html">Open the full reader</a> for spreads, technique layers and a local journal.</p>
<nav aria-label="Neighbouring cards"><p><a href="${slug(prev.name)}.html">← ${esc(prev.name)}</a> · <a href="index.html">All 78 cards</a> · <a href="${slug(next.name)}.html">${esc(next.name)} →</a></p></nav>`,{draw:true});
}
add('cards/index.html','All 78 tarot cards','Plain upright and reversed meanings, image descriptions and stated correspondences for all 78 cards.',
`<h1>All 78 cards</h1><p class="lede">Short meanings from the site's own bundled data, a plain description of each 1909 Pamela Colman Smith image, and the correspondence convention named rather than hidden.</p>
${['Major','Wands','Cups','Swords','Pentacles'].map(g=>`<h2>${g==='Major'?'Major Arcana':g}</h2>${linkList('cards/index.html',deck.filter(c=>g==='Major'?c.suit==='major':c.suit===g.toLowerCase()).map(c=>[`cards/${slug(c.name)}.html`,c.name,c.desc]))}`).join('\n')}`);

// ---- Spreads ---------------------------------------------------------------
export const SPREADS = {
 single:['Daily Card',['Your card for today'],'One card, read closely. A single card is a prompt for the day, not a verdict on it.'],
 three:['Three Card',['Past','Present','Future'],'The plainest narrative spread: what led here, what is here, and where the current line points if nothing changes.'],
 celtic:['Celtic Cross',['The Present','The Challenge','The Foundation','The Past','Possible Outcome','Near Future','Your Attitude','External Influences','Hopes and Fears','Final Outcome'],'Ten cards for a question with real moving parts. Read the centre first, then the cross around it, then the staff.'],
 horseshoe:['Horseshoe',['Past Influences','Present Situation','Hidden Influences','Obstacles','External Influences','Best Course','Most Likely Outcome'],'Seven cards in an arc: context on the left, pressure in the middle, a course of action and its likely landing on the right.'],
 relationship:['Relationship',['You','Your Partner','The Connection','Strengths','Challenges','Potential'],'Six cards about a connection between two people. It cannot tell you what another person secretly thinks; it can give you language for what you already notice.'],
 yesno:['Yes / No, with its working shown',['The Situation','What Helps','What Hinders','Hidden Factor','Answer'],'Five cards rather than a coin flip, so the answer arrives with the reasons around it. Treat the last card as a lean, not a ruling.'],
 situation:['Situation, Obstacle, Advice',['Situation','Obstacle','Advice'],'Three cards for a stuck practical question. The advice card is the one to act on; the first two stop it floating free.'],
 'two-paths':['Two Paths',['Where you stand','Path A','Likely result of Path A','Path B','Likely result of Path B','What decides it'],'Name both options before you draw. The last card is usually about a value or a constraint, not a third option.'],
 work:['Work',['Your role','Strength','Friction','Support','Next step'],'Five cards about a job, a project or a working relationship, ending in one step small enough to take.'],
 self:['Self',['What I show','What I hide','What I need','What helps'],'A quiet four-card check-in. “What I hide” means unspoken, not shameful.'],
 'moon-cycle':['Moon Cycle',['Beginning','Growing','Full light','Release'],'Four cards across one lunar month. Draw at any phase and read the positions as stages, not dates.'],
 'shadow-work':['Shadow Work',['Light','Shadow','Root','Integration'],'Four cards for a pattern you keep meeting. Reflection only: this is not therapy, and heavy material belongs with a person, not a deck.'],
 week:['Week Ahead',['Today','Day two','Day three','Day four','Day five','Day six','Day seven'],'One card a day for seven days. Best used as a morning prompt you revisit at night, which is also how you find out whether it helped.'],
 elements:['Elements',['Fire','Water','Air','Earth','Spirit'],'Drive, feeling, thought, body and what holds them together. Compare each card with the element of its position.'],
 wheel:['Wheel of the Year',['Imbolc','Ostara','Beltane','Litha','Lughnasadh','Mabon','Samhain','Yule'],'Eight cards, one for each festival. A year read in seasons rather than months; festival dates and their limits are on the seasons pages.'],
 creative:['Creative',['Seed','Block','Craft','Next make'],'Four cards for a piece of work: what it is, what is in the way, the skill it asks for, and the next thing to actually make.']};
for (const [key,[title,positions,intro]] of Object.entries(SPREADS)){
  add(`spreads/${key}.html`,`${title} tarot spread`,`${title}: ${positions.length} positions (${positions.join(', ')}), with a working draw on the page and nothing sent anywhere.`,
`<p class="kicker">${positions.length} card${positions.length>1?'s':''}</p><h1>${esc(title)}</h1>
<p class="lede">${esc(intro)}</p>
<h2>Positions</h2><ol>${positions.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>
<p>Read each card in its position first, then look for repeats: suits, numbers, reversals, and cards that argue with each other. <a href="../technique/dignities.html">Elemental dignities</a> and <a href="../technique/quintessence.html">quintessence</a> are optional layers, explained with their maths.</p>
${drawBox(positions,`${title} draw`)}
<p><a href="../index.html">Open this in the full reader</a> for the board layout, technique layers, printable sheet and local journal.</p>
<p><a href="index.html">All spreads</a></p>`,{draw:true});
}
add('spreads/index.html','Tarot spreads','Sixteen spreads with named positions and a working draw on each page. No account, no question sent anywhere.',
`<h1>Spreads</h1><p class="lede">Sixteen spreads, each with its positions stated and a working draw on the page.</p>
${linkList('spreads/index.html',Object.entries(SPREADS).map(([k,[t,pos]])=>[`spreads/${k}.html`,t,`${pos.length} cards`]))}`);

// ---- Technique -------------------------------------------------------------
const TECH = {
 dignities:['Elemental dignities','How neighbouring elements strengthen or weaken a card, with the table shown.',
 `<p class="lede">A card is read with its neighbours. Fire and Air feed each other, Water and Earth support each other, Fire and Water fight, Air and Earth grind.</p>
<table><caption>Pair rules used here</caption><thead><tr><th scope="col">Pair</th><th scope="col">Effect</th></tr></thead><tbody>
<tr><td>Same element</td><td>Strongly reinforced</td></tr><tr><td>Fire–Air, Water–Earth</td><td>Supported</td></tr>
<tr><td>Fire–Earth, Air–Water</td><td>Neutral</td></tr><tr><td>Fire–Water, Air–Earth</td><td>Weakened</td></tr></tbody></table>
<h2>The maths</h2><p>Adjacency comes from the board geometry of the spread, not from list order. Each neighbouring pair is scored once (+2 same, +1 supported, 0 neutral, −1 weakened in plain terms), and a card's note is the sum of its pairs. Example: a Wands card (Fire) between Swords (Air, +1) and Cups (Water, −1) nets 0 — helped on one side, damped on the other, and the site says both instead of hiding them in the total.</p>
<p>Suit elements are Wands Fire, Cups Water, Swords Air, Pentacles Earth. Major Arcana elements follow the stated Golden Dawn-style table on each <a href="../cards/index.html">card page</a>.</p>`],
 quintessence:['Quintessence','Adding a spread down to one Major Arcana card, including where conventions disagree.',
 `<p class="lede">The quintessence reduces a whole spread to one Major Arcana card: the reading under the reading.</p>
<h2>The maths</h2><p>Add the numbers. Majors use their printed number (Fool 0, World 21), numbered cards their pip, and courts either 11–14 or 0 depending on convention. If the total is over 21, add its digits until it lands on a Major.</p>
<p>Worked example: The Tower (16) + Seven of Swords (7) + The Star (17) = 40. 4 + 0 = 4, The Emperor. A total of exactly 22 is read as The Fool by some readers and reduced to 4 by others.</p>
<p>Because readers genuinely disagree about courts, reversals (subtract, or ignore orientation) and 22, the reader lets you choose the convention and shows the sum it used. A number you cannot check is decoration.</p>`],
 'decans-and-contacts':['Decans and contacts','The 36 decans, court spans, and what counts as a real contact with a chart.',
 `<p class="lede">Each sign splits into three 10° faces called decans: 12 × 3 = 36, assigned to the numbered cards 2–10 with Chaldean rulers, starting with the Two of Wands as Mars in Aries I.</p>
<h2>The maths</h2><p>A longitude's decan is floor(longitude ÷ 10), 0–35. Mars at 133° is 13° Leo, decan 13, Leo II — the Six of Wands, ruled by Jupiter. A <em>contact</em> here means a planet actually sits inside a drawn card's span; near misses and whole-quadrant Aces and Pages are shown for reference and never claimed as contacts.</p>
<p>Kings, Queens and Knights hold 30° spans starting 20° into one sign. Sign Majors hold their sign; planetary and elemental Majors are matched by planet or element, and labelled as such.</p>
<p>Planet longitudes come from the site's own low-precision engine, good to a fraction of a degree for this purpose — which is why a planet within about a degree of a decan edge should be read as on the edge, not firmly inside.</p>`],
 timing:['Timing, honestly','What tarot timing conventions can and cannot say, with the arithmetic shown.',
 `<p class="lede">Timing is the least reliable thing readers ask cards for. This site shows the convention and its uncertainty instead of a confident date.</p>
<h2>The conventions</h2><p>Suit speed is the common one: Wands days, Swords weeks, Cups months, Pentacles seasons or years, scaled by the pip. Three of Wands ≈ three days; Three of Pentacles ≈ three seasons. Decan timing is stricter: a numbered card points at the roughly ten days the Sun spends in its decan — the Six of Wands is about 10°–20° Leo, early August — but it cannot say which year.</p>
<p>Both are conventions laid over a random draw. Use them to set a date to revisit a question, which is useful, rather than as a promise, which they are not.</p>`],
 reversals:['Reversals','Four honest ways to read an upside-down card, and the option to not use them.',
 `<p class="lede">A reversed card is upside down because the shuffle put it there. What it means is a convention you choose.</p>
<ul><li><strong>Blocked or delayed:</strong> the upright meaning, obstructed.</li><li><strong>Turned inward:</strong> private rather than public.</li>
<li><strong>Excess or shortage:</strong> too much or too little of the upright quality.</li><li><strong>Not used:</strong> many good readers read everything upright.</li></ul>
<p>Each <a href="../cards/index.html">card page</a> gives a reversed meaning in the blocked/inward family, and every draw on this site has a switch to turn reversals off. In a 78-card deck with fair orientation, about half a spread reversing is ordinary, not an omen: for seven cards the chance of four or more reversed is exactly 50%.</p>`],
 clarifiers:['Clarifiers','When one more card helps, and when it is just asking again.',
 `<p class="lede">A clarifier is one extra card drawn on a position you cannot read. One.</p>
<p>It helps when a card is genuinely ambiguous in its position. It does not help when you dislike the answer: drawing until you get a card you like is not a reading, and the maths is blunt — with 78 cards, the chance at least one of three extra draws is among, say, ten cards you would accept is about 34%, so persistence manufactures agreement.</p>
<p>The reader allows one clarifier per reading and records it as a clarifier, so the journal shows what actually happened.</p>`],
 'outcome-journal':['The outcome journal','Writing down what happened, so readings can be checked instead of remembered kindly.',
 `<p class="lede">Memory edits readings in their favour. A journal with outcomes does not.</p>
<p>Keep four things: the question as asked, the cards and positions, what you thought it meant at the time, and a date to revisit. When you revisit, mark plainly whether it landed, partly landed, or missed, and what actually happened.</p>
<h2>Reading your own numbers</h2><p>Small samples lie. Eight of ten readings “landing” sounds like 80%, but the honest 95% range for 8/10 runs roughly from 49% to 94%. Count recurring cards the same way: in twenty three-card spreads a given card is expected about 0.77 times, so seeing it three times is mildly interesting, not proof the deck is speaking in code. The local Mirror shows counts with these caveats attached, on your device only.</p>`]};
for (const [k,[t,d,b]] of Object.entries(TECH)) add(`technique/${k}.html`,t,d,`<h1>${esc(t)}</h1>\n${b}\n<p><a href="index.html">All technique</a> · <a href="../index.html">Open the reader</a></p>`);
add('technique/index.html','Tarot technique, with the maths shown','Dignities, quintessence, decans, timing, reversals, clarifiers and the outcome journal — rules stated, arithmetic shown.',
`<h1>Technique</h1><p class="lede">Every layer the reader can switch on, explained plainly, with its maths and its limits.</p>
${linkList('technique/index.html',Object.entries(TECH).map(([k,[t,d]])=>[`technique/${k}.html`,t,d]))}`);

// ---- Seasons ---------------------------------------------------------------
const fmt = d => d.toISOString().slice(0,16).replace('T',' ') + ' UTC';
const day = d => d.toISOString().slice(0,10);
const seasons = y => A.seasonInstants(y);
{ // Mean Moon: the engine's own synodic model, labelled as mean, not true.
  const syn=29.530588853, epoch=(2451550.25972-2440587.5)*86400000, rows=[];
  for(let k=Math.ceil((Date.UTC(YEAR,0,1)-epoch)/(syn*86400000)); ; k++){
    const nm=new Date(epoch+k*syn*86400000), fm=new Date(nm.getTime()+syn/2*86400000);
    if(nm.getUTCFullYear()>YEAR && fm.getUTCFullYear()>YEAR) break;
    if(nm.getUTCFullYear()===YEAR) rows.push([nm,'New Moon (mean)']);
    if(fm.getUTCFullYear()===YEAR) rows.push([fm,'Full Moon (mean)']);}
  rows.sort((a,b)=>a[0]-b[0]);
  add('seasons/moon-phases.html',`Moon phases ${YEAR}, with the model named`,
   `Approximate mean new and full Moons for ${YEAR}, how the 29.530588853-day model works, and how far it can be from the true Moon.`,
`<h1>Moon phases</h1><p class="lede">The Moon's age is the time since new Moon, counted in a mean synodic month of 29.530588853 days from a known new Moon (Julian Day 2451550.25972).</p>
<p><strong>Honest limit:</strong> that is a <em>mean</em> Moon. The real Moon speeds up and slows down, so a true new or full Moon can fall hours — up to roughly half a day — either side of these instants, and the calendar date can shift near midnight or in your time zone. Good enough to plan a reading by; not an almanac.</p>
<h2>Mean new and full Moons, ${YEAR}</h2>
<table><caption>Approximate, UTC</caption><thead><tr><th scope="col">Date</th><th scope="col">Phase</th></tr></thead><tbody>
${rows.map(([d,n])=>`<tr><td>${day(d)}</td><td>${n}</td></tr>`).join('\n')}</tbody></table>
<p>Quarter phases fall about 7.4 days after each new and full Moon. The reader shows today's phase and age from the same model. <a href="../spreads/moon-cycle.html">Moon Cycle spread</a>.</p>`);
}
add('seasons/solstices-and-equinoxes.html','Solstices and equinoxes, computed',
 'Equinox and solstice instants computed from apparent solar longitude, with the method and accuracy stated.',
`<h1>Solstices and equinoxes</h1>
<p class="lede">These are computed, not copied from a table: the instants the Sun's apparent longitude crosses 0°, 90°, 180° and 270°, found by bisection on a low-precision solar series after Meeus.</p>
<p>Checked against published 2026 instants, all four landed within about ten minutes. Read them as accurate to roughly ten minutes, in UTC; your local date may differ.</p>
${[YEAR-1,YEAR,YEAR+1].map(y=>{const s=seasons(y);return `<h2>${y}</h2><table><caption>Computed season instants, ${y}</caption><tbody>
<tr><th scope="row">March equinox</th><td>${fmt(s.marchEquinox)}</td></tr>
<tr><th scope="row">June solstice</th><td>${fmt(s.juneSolstice)}</td></tr>
<tr><th scope="row">September equinox</th><td>${fmt(s.septemberEquinox)}</td></tr>
<tr><th scope="row">December solstice</th><td>${fmt(s.decemberSolstice)}</td></tr></tbody></table>`}).join('\n')}
<p>Northern-hemisphere season names are a convention; the instants themselves are the same everywhere.</p>`);
const FEST = [
 ['imbolc','Imbolc','fixed','1 February (often kept 1–2 February)','First stirrings: light returning, seeds and plans still indoors. A good festival for asking what is quietly starting.'],
 ['ostara','Ostara','marchEquinox','the March equinox','Balance tipping toward light. Planting, beginnings, and the first version of a thing.'],
 ['beltane','Beltane','fixed','1 May','Fire, growth and appetite. What wants energy, company or nerve.'],
 ['litha','Litha','juneSolstice','the June solstice','The longest day in the north: full light, and the turn hidden inside it.'],
 ['lughnasadh','Lughnasadh','fixed','1 August','First harvest. What the work has actually produced so far, counted honestly.'],
 ['mabon','Mabon','septemberEquinox','the September equinox','Balance tipping toward dark. Gratitude, storing, and choosing what to keep.'],
 ['samhain','Samhain','fixed','31 October – 1 November','Endings and the dead, in the traditions that keep it. What is finished, and what it taught.'],
 ['yule','Yule','decemberSolstice','the December solstice','The longest night in the north, and the light beginning again from inside it.']];
for (const [k,name,kind,when,note] of FEST){
  const computed = kind!=='fixed';
  add(`seasons/${k}.html`,`${name} — date and a plain note`,
   `${name}: ${computed?`computed ${when} instants`:`conventional date, ${when}`}, what the festival marks, and a spread to use.`,
`<h1>${name}</h1><p class="lede">${esc(note)}</p>
<h2>When</h2>
${computed?`<p>${name} is kept at ${when}. Computed instants (UTC, accurate to roughly ten minutes — <a href="solstices-and-equinoxes.html">method</a>):</p>
<ul>${[YEAR-1,YEAR,YEAR+1].map(y=>`<li>${y}: ${fmt(seasons(y)[kind])}</li>`).join('')}</ul>`
:`<p>${name} is a cross-quarter festival, kept by convention on ${esc(when)} in the northern hemisphere. That is a calendar convention, not an astronomical instant: the exact midpoint between solstice and equinox falls a few days later, and traditions differ on which to keep. This page will not pretend one of them is the true date.</p>`}
<p>Southern-hemisphere readers generally shift the wheel six months; the dates above are northern.</p>
<p><a href="../spreads/wheel.html">Wheel of the Year spread</a> · <a href="index.html">All seasons</a></p>`);
}
{ // Retrogrades from the engine's own longitudes: sign of daily motion.
  const planets=['Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune'], out={};
  const lon=(n,t)=>A.getPlanetSet(new Date(t)).find(p=>p.name===n).lon;
  const diff=(a,b)=>{let d=(a-b)%360; return d>180?d-360:d<-180?d+360:d;};
  for(const n of planets){ out[n]=[]; let start=null, prev=null;
    for(let t=Date.UTC(YEAR-1,5,1); t<=Date.UTC(YEAR+1,6,1); t+=86400000){
      const v=diff(lon(n,t+86400000),lon(n,t));
      if(prev!==null && prev>=0 && v<0) start=t;
      if(prev!==null && prev<0 && v>=0 && start){ if(start<=Date.UTC(YEAR,11,31) && t>=Date.UTC(YEAR,0,1)) out[n].push([start,t]); start=null; }
      prev=v; } }
  add('seasons/retrogrades.html',`Retrogrades ${YEAR}, approximate and labelled`,
   `Approximate retrograde periods for ${YEAR} computed from this site's own planet longitudes, with the method and error stated.`,
`<h1>Retrogrades</h1>
<p class="lede">A planet is retrograde when its apparent longitude decreases. These periods are computed that way, day by day, from the same low-precision engine the reader uses — no copied table.</p>
<p><strong>Honest limit:</strong> station dates are approximate. Expect Mercury within about a day and the slow outer planets within several days of an ephemeris. Pluto is not in this engine, so it is not listed rather than guessed.</p>
<h2>Approximate periods touching ${YEAR}</h2>
<table><caption>Retrograde periods, UTC dates, approximate</caption><thead><tr><th scope="col">Planet</th><th scope="col">Stations retrograde</th><th scope="col">Stations direct</th></tr></thead><tbody>
${planets.flatMap(n=>out[n].length?out[n].map(([s,e])=>`<tr><td>${n}</td><td>around ${day(new Date(s))}</td><td>around ${day(new Date(e))}</td></tr>`):[`<tr><td>${n}</td><td colspan="2">No station pair found touching ${YEAR} by this scan</td></tr>`]).join('\n')}
</tbody></table>
<p>Retrograde motion is geometry, not a planet reversing. What you make of it is tradition; the dates above are the part that can be checked.</p>`);
}
add('seasons/eclipses.html','Eclipses — why this site lists no dates yet',
 'What an eclipse needs geometrically, and why this engine cannot yet give eclipse dates it would stand behind.',
`<h1>Eclipses</h1>
<p class="lede">This page deliberately lists no eclipse dates.</p>
<p>An eclipse needs a new or full Moon close to a lunar node, and a useful listing needs the type, magnitude and where on Earth it is visible. This site's Moon is a mean synodic model for phases and a low-precision longitude for charts; it has no lunar latitude, no node distance worth trusting to eclipse limits, and no visibility geometry. Dates produced from that would look precise and be wrong in the details that matter.</p>
<p>When a proper eclipse calculation is added and checked against a published catalogue, the dates will appear here with the method beside them. Until then, use a national almanac or space-agency eclipse page, and treat any tarot site's unlabelled eclipse table with suspicion — including, if it ever appears, this one.</p>
<p><a href="moon-phases.html">Moon phases, with the model named</a> · <a href="index.html">All seasons</a></p>`);
add('seasons/index.html','Seasons, Moon and sky','Moon phases, solstices, the eight festivals, retrogrades and eclipses — computed where this engine can, and labelled where it cannot.',
`<h1>Seasons</h1><p class="lede">Computed where the maths here is good enough, conventional where the date is a convention, and empty where neither is true.</p>
${linkList('seasons/index.html',[['seasons/moon-phases.html','Moon phases','mean model, limits stated'],['seasons/solstices-and-equinoxes.html','Solstices and equinoxes','computed, ~10 minutes'],['seasons/retrogrades.html','Retrogrades','approximate'],['seasons/eclipses.html','Eclipses','why no dates yet'],...FEST.map(([k,n])=>[`seasons/${k}.html`,n])])}`);

// ---- Legal / info ----------------------------------------------------------
const info = (file,t,d,b,opts) => add(file,t,d,`<h1>${esc(t)}</h1>\n${b}`,opts);
info('privacy.html','Privacy','Local-first storage, what the optional AI reading sends, cookies, logs and third parties — plainly.',
`<p class="lede">The Decan Ledger is local-first. There is no account, no advertising, and no third-party tracking script anywhere on this site.</p>
<h2>What stays on your device</h2><p>Readings, journal entries, decks, custom spreads, settings, age confirmation and local statistics are stored in your browser's local storage on your device. Clearing site data deletes them, which is why the reader offers export. Optional journal encryption happens on your device; a forgotten passphrase cannot be recovered by anyone, including us.</p>
<h2>What leaves your device, and when</h2>
<ul><li><strong>Optional AI reading, only when you ask for one:</strong> the cards, positions, the intention or question you typed, and limited structured reading context are sent to this site's server and on to the AI provider to produce the text. Do not type anything into a question that you would not send to a third-party service. The local reading needs none of this.</li>
<li><strong>Chart place lookup, only when you use it:</strong> the place name you type is sent to a geocoding service to get coordinates and time zone.</li>
<li><strong>Hosting:</strong> the host necessarily processes ordinary request data such as IP address and browser type to serve pages and resist abuse. Abuse limits may use short-lived counters and hashed signals rather than a profile of you.</li>
<li><strong>Aggregate counters in the app:</strong> the site counts a few enumerated events itself — a room viewed, a reading started or finished by spread name, a local fallback by reason. Each count is one event name and one value from a fixed list. No cookie, no identifier, no question, no cards, no journal, and the support and safety page is never counted because no value for it exists. These reference pages send no counters at all.</li>
<li><strong>Fonts in the app</strong> load from Google Fonts, so Google sees an ordinary font request; these reference pages use system fonts and load nothing from anyone else. Card art is served by this site; only if the local image list itself fails to load does the app fall back to public-domain art on Wikimedia Commons.</li></ul>
<h2>Cookies</h2><p>No advertising or analytics cookies — the counters above set none. Local storage is used as described above. No bot-check script is loaded in this build: if the AI service ever asks for a bot check, you simply get the local reading. If a bot check is added later, it will be named here first and may set its own strictly functional token.</p>
<h2>Sharing</h2><p>A share link or image contains what you chose to share. Intentions are excluded from share images by default; check before you send one.</p>
<h2>Children</h2><p>This site is for adults, 18 and over.</p>
<p>Last updated ${STAMP}. Material changes will be dated here rather than made quietly.</p>`);
info('terms.html','Terms of use','Adults only, entertainment and reflection, fair use of the site, and no promises a card draw cannot keep.',
`<p class="lede">Plain terms for a free tarot and astrology site.</p>
<ul><li><strong>Adults only.</strong> You must be 18 or older to use The Decan Ledger.</li>
<li><strong>Entertainment and reflection.</strong> Readings, charts and dates here are for entertainment and personal reflection. They are not medical, mental-health, legal, financial or other professional advice, and they do not predict the future. See <a href="disclaimers.html">disclaimers</a>.</li>
<li><strong>Your decisions are yours.</strong> Do not make health, safety, legal or money decisions on the basis of a card draw.</li>
<li><strong>Fair use.</strong> Do not scrape, hammer, or automate the optional AI reading, evade its daily limits, or use the site to harm or harass anyone. Limits may change to keep the free site alive.</li>
<li><strong>Your material.</strong> Journal entries and spreads you create are yours and live on your device. Export them if they matter; we cannot restore what we never held.</li>
<li><strong>Availability.</strong> The site is provided as-is, free, with no warranty and no promise it will always be up. Optional AI readings may be unavailable, capped, or replaced by the local reading at any time.</li>
<li><strong>Support payments</strong> are voluntary gifts toward running costs, not purchases of readings, outcomes or priority.</li></ul>
<p>Last updated ${STAMP}.</p>`);
info('disclaimers.html','Disclaimers','Not medical, legal or financial advice; not a prediction; astronomy limits stated.',
`<p class="lede">Tarot is a mirror people talk to. This site builds a careful one and claims no more than that.</p>
<ul><li>Nothing here is medical, mental-health, legal, financial, or professional advice of any kind.</li>
<li>Readings do not predict events, reveal another person's thoughts, find lost objects, or diagnose anything.</li>
<li>Optional AI text can be wrong, generic, or confidently beside the point. The cards, positions and maths are shown so you can check it.</li>
<li>Astronomy here is low-precision and labelled: season instants to roughly ten minutes, a mean Moon that can be hours from the true one, approximate retrograde stations, and no eclipse dates at all until they can be done properly.</li>
<li>Correspondences, timing and reversals are traditions with variants. The site names the convention it uses.</li>
<li>If you are in crisis or unsafe, a deck is the wrong tool. <a href="support-and-safety.html">Support and safety</a> lists people who can actually help.</li></ul>
<p>For adults 18 and over. Last updated ${STAMP}.</p>`);
info('accessibility.html','Accessibility','Text-first readings, keyboard use, motion and contrast settings, and known limits.',
`<p class="lede">Built to be usable without sight, without a mouse, on a small phone, and on a bad day.</p>
<ul><li>Every card has a plain description of its image, and readings have a text-first view.</li>
<li>These reference pages work at 320 pixels wide, with system fonts, no trackers, visible focus, and draws announced to screen readers.</li>
<li>The reader offers text size, contrast and reduced-motion settings, and respects your system's reduced-motion preference.</li>
<li>Colour is never the only signal; positions and orientations are named in words.</li></ul>
<h2>Known limits</h2><p>The chart wheel is a picture; its placements are also given as text, but the text is the accessible version, not the wheel. Some app screens are dense, and this is a small free site tested by its maker rather than certified against WCAG. The aim is WCAG 2.2 AA habits, honestly described, not a badge.</p>
<p>Last updated ${STAMP}.</p>`);
info('help.html','Help and status','Offline use, lost journal entries, AI limits, and how to check what the site is doing.',
`<h2>Does it work offline?</h2><p>The reader is a progressive web app: after a first load, local readings, the journal and reference data work offline. Optional AI readings and place lookup need a connection.</p>
<h2>Where did my journal go?</h2><p>It lives in one browser on one device. Clearing site data, private browsing, or a new phone means a new, empty journal. Export a backup from the grimoire and keep it somewhere you control; encrypted exports need the passphrase you set.</p>
<h2>Why is the AI reading unavailable or capped?</h2><p>It costs real money per reading, so it has a visible daily allowance per visitor and a small global daily budget. When either is used up, the full local reading is still there. Nothing is paywalled behind it.</p>
<h2>Are the dates exact?</h2><p>Season instants to about ten minutes; the Moon is a mean model; retrogrades are approximate; eclipses are not listed. Each <a href="seasons/index.html">seasons page</a> says so where it matters.</p>
<h2>Status</h2><p>There is no separate status service. If the local reader loads, the core site is up; if only the AI reading fails, that is the cap or the provider, and the local reading is unaffected.</p>`);
info('credits.html','Credits and licences','Pamela Colman Smith, the data, the fonts, and what is honestly not known.',
`<h2>Card images</h2><p>The 78 card illustrations are by <strong>Pamela Colman Smith</strong>, first published in 1909 in London, with Arthur Edward Waite's accompanying book. Smith drew the deck, including the fully illustrated minor arcana that made it the template for most decks since, and she is credited here by name rather than under a publisher's brand.</p>
<p>Files are fetched from Wikimedia Commons copies of the 1909 <em>Pictorial Key to the Tarot</em> images. Honest limits: the exact scan, restoration and colouring history of each Commons file has not been audited file by file, modern card backs are not Smith's work, and public-domain status is jurisdiction-dependent. The repository's asset licence file records what is known and what is not.</p>
<h2>Words and data</h2><p>Card meanings, image descriptions, spreads added by this site, and these pages are original plain-language writing bundled with the site, not copied from a book and not mass-generated. Correspondences follow the Golden Dawn-style convention named on each page; the tradition is older than all of us and belongs to no one here.</p>
<h2>Maths</h2><p>Low-precision solar and planetary series in the tradition of Jean Meeus, <em>Astronomical Algorithms</em>, implemented in this site's own code with accuracy stated where the numbers appear.</p>
<h2>Fonts and code</h2><p>The app uses Cinzel, Cinzel Decorative and EB Garamond from Google Fonts under the SIL Open Font License; these pages use your system fonts. Site code is the maker's own unless a file says otherwise.</p>
<p>Last updated ${STAMP}.</p>`);
info('support-and-safety.html','Support and safety','Crisis, domestic violence and sexual assault resources, verified 17 December 2026. No tracking on this page.',
`<p><button type="button" data-quick-exit>Leave this page quickly</button></p>
<p class="lede">If things are bad right now, put the cards down and talk to a person. This page has no tracking, no draw and no account. The button above, or pressing Escape twice, replaces this page in the current tab; it cannot erase browser history or a monitored device.</p>
<h2>If you are in immediate danger</h2><p>Call your local emergency number — 911 in the United States.</p>
<h2>Suicidal thoughts or crisis (United States)</h2>
<ul><li><strong>988 Suicide &amp; Crisis Lifeline:</strong> call or text <a href="tel:988">988</a>, 24/7. Spanish: press 2, or text AYUDA to 988. Veterans: press 1, or text 838255. <a href="https://988lifeline.org/get-help/what-to-expect/" rel="noopener noreferrer">988lifeline.org</a></li>
<li><strong>Crisis Text Line:</strong> text HOME to 741741 (HOLA for Spanish), 24/7. <a href="https://www.crisistextline.org/get-help-hub/" rel="noopener noreferrer">crisistextline.org</a></li></ul>
<h2>Domestic or relationship abuse (United States)</h2>
<p><strong>National Domestic Violence Hotline:</strong> call <a href="tel:+18007997233">1-800-799-7233</a>, text START to 88788, or chat at <a href="https://www.thehotline.org/get-help/" rel="noopener noreferrer">thehotline.org</a>, 24/7. Their warning is worth repeating: internet use can be monitored and is impossible to erase completely.</p>
<h2>Sexual assault (United States)</h2>
<p><strong>RAINN National Sexual Assault Hotline:</strong> call <a href="tel:+18006564673">800-656-4673</a>, text HOPE to 64673, or chat via <a href="https://rainn.org/help-and-healing/hotline/" rel="noopener noreferrer">rainn.org</a>, 24/7, English and Spanish.</p>
<h2>Outside the United States</h2>
<p>Find A Helpline (findahelpline.com) is a maintained directory of verified helplines by country; its <a href="https://findahelpline.com/verification" rel="noopener noreferrer">verification page</a> explains how listings are checked. For immediate danger, your local emergency number comes first.</p>
<p>Resources re-verified against the organisations' own sites on ${STAMP}. Numbers can change; the linked official page wins over this one.</p>`,{draw:true,safety:true});

// ---- Render ----------------------------------------------------------------
function render(pg){
  const pre=prefix(pg.path), url=`${BASE}/${pg.path}`;
  const ld={'@context':'https://schema.org','@type':'WebPage',name:`${pg.title} — The Decan Ledger`,description:pg.desc,url,isPartOf:{'@type':'WebSite',name:'The Decan Ledger',url:`${BASE}/`}};
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(pg.title)} — The Decan Ledger</title>
<meta name="description" content="${esc(pg.desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="The Decan Ledger">
<meta property="og:title" content="${esc(pg.title)} — The Decan Ledger">
<meta property="og:description" content="${esc(pg.desc)}">
<meta property="og:url" content="${esc(url)}">
<meta name="twitter:card" content="summary">
<link rel="icon" href="${pre}assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${pre}seo.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g,'\\u003c')}</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header><a class="brand" href="${pre}index.html">The Decan Ledger</a>
<nav aria-label="Reference"><a href="${pre}cards/index.html">Cards</a> <a href="${pre}spreads/index.html">Spreads</a> <a href="${pre}technique/index.html">Technique</a> <a href="${pre}seasons/index.html">Seasons</a></nav></header>
<main id="main">
${pg.body}
</main>
<footer>
<p><a href="${pre}privacy.html">Privacy</a> · <a href="${pre}terms.html">Terms</a> · <a href="${pre}disclaimers.html">Disclaimers</a> · <a href="${pre}accessibility.html">Accessibility</a> · <a href="${pre}help.html">Help</a> · <a href="${pre}credits.html">Credits</a> · <a href="${pre}support-and-safety.html">Support and safety</a></p>
<p>For adults 18 and over. Entertainment and reflection, not medical, legal or financial advice.</p>
${pg.safety?'':`<p class="support">Free, no account, no ads. If it is useful and you can spare it: ${SUPPORT.map(([n,u])=>`<a href="${esc(u)}" rel="noopener noreferrer">${n}</a>`).join(' · ')}</p>`}
</footer>
${pg.draw?`<script src="${pre}seo-draw.js" defer></script>`:''}
</body>
</html>
`;
}
export function main(){
  for(const d of ['cards','spreads','technique','seasons']) rmSync(join(ROOT,d),{recursive:true,force:true});
  for(const pg of pages){ mkdirSync(join(ROOT,dirname(pg.path)),{recursive:true}); writeFileSync(join(ROOT,pg.path),render(pg)); }
  const drawDeck = deck.map(c=>[c.name,c.meaning_up,c.meaning_rev,slug(c.name)]);
  writeFileSync(join(ROOT,'seo-draw.js'),`// Generated by scripts/generate-seo.mjs — do not edit by hand.
// Local draw only: cryptographic randomness, no network, no storage, no question.
'use strict';
const DECK=${JSON.stringify(drawDeck)};
function rand(n){const a=new Uint32Array(1),lim=Math.floor(4294967296/n)*n;let x;do{crypto.getRandomValues(a);x=a[0];}while(x>=lim);return x%n;}
document.querySelectorAll('img[data-card-img]').forEach(i=>i.addEventListener('error',()=>{const f=i.closest('figure');(f||i).remove();}));
document.querySelectorAll('[data-draw]').forEach(box=>{
  const positions=JSON.parse(box.querySelector('[data-positions]').textContent);
  const out=box.querySelector('[data-draw-result]'), base=location.pathname.includes('/cards/')||location.pathname.includes('/spreads/')?'../':'';
  box.querySelector('[data-draw-button]').addEventListener('click',()=>{
    const pool=DECK.slice(), rev=box.querySelector('[data-reversals]').checked, list=document.createElement('ol');
    positions.forEach(pos=>{
      const c=pool.splice(rand(pool.length),1)[0], r=rev&&rand(2)===1, li=document.createElement('li');
      const strong=document.createElement('strong'); strong.textContent=pos+': ';
      const a=document.createElement('a'); a.href=base+'cards/'+c[3]+'.html'; a.textContent=c[0]+(r?' (reversed)':'');
      li.append(strong,a,document.createTextNode(' — '+(r?c[2]:c[1]))); list.append(li);});
    out.replaceChildren(list);});});
const exit=()=>location.replace('/');
document.querySelectorAll('[data-quick-exit]').forEach(b=>b.addEventListener('click',exit));
let lastEsc=0; addEventListener('keydown',e=>{if(e.key==='Escape'&&document.querySelector('[data-quick-exit]')){const n=Date.now(); if(n-lastEsc<600)exit(); lastEsc=n;}});
`);
  const urls=['',...pages.map(p=>p.path)];
  writeFileSync(join(ROOT,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u=>`  <url><loc>${esc(BASE+'/'+u)}</loc></url>`).join('\n')}\n</urlset>\n`);
  writeFileSync(join(ROOT,'robots.txt'),`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${BASE}/sitemap.xml\n`);
  console.log(`generated ${pages.length} pages + sitemap (${urls.length} urls), base ${BASE}, year ${YEAR}`);
  return pages.length;
}
if (import.meta.url === `file://${process.argv[1]}`) main();
