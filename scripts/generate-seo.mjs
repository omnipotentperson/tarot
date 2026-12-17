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
// Astronomy Engine is a UMD bundle: in this module context it exports
// through module.exports, so capture and republish it as the global
// astrology.js looks for.
{
  const m = { exports: {} };
  new Function('module','exports', readFileSync(join(ROOT,'astronomy-engine.min.js'),'utf8'))(m, m.exports);
  globalThis.Astronomy = m.exports;
}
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
<p>The draw happens in your browser, with a fair shuffle no one can predict or steer, and a card is reversed 33 times in 100 when reversals are on. There is no question box on this page and nothing about the draw is sent anywhere.</p>
<script type="application/json" data-positions>${JSON.stringify(positions).replace(/</g,'\\u003c')}</script>
<p><label><input type="checkbox" data-reversals checked> Allow reversed cards</label></p>
<p><button type="button" data-draw-button>Draw ${positions.length===1?'one card':positions.length+' cards'}</button></p>
<div data-draw-result aria-live="polite"><p>No cards drawn yet.</p></div>
<noscript><p>Drawing here needs your browser's interactive features turned on. The meanings and positions above work without them.</p></noscript></section>`;

function correspondence(card){
  const m = D.MAJORS.find(x=>x[0]===card.name);
  if (m) return {rows:[['Number',String(m[1])],['Element used for dignities (this site’s working table)',m[2]],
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
      note:'King, Queen and Knight spans start 20° into one sign and end 20° into the next, matched here to the card’s own name and picture, following Book T. Tables that map by Golden Dawn office and rank swap the King and Knight spans; the Queens are the same either way.'}; }
  return {rows:[['Suit element',D.SUIT_ELEMENT[card.suit]],['Elemental quadrant',D.QUADRANTS[card.suit].join(', ')]],
    note:'Aces and Pages get the three signs of their element here, as this site’s broad reference grouping, not Book T. That is too broad for a contact claim, so this site shows it for reference only.'};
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
<p><a href="../index.html">Open the full reader</a> for spreads, extra layers of technique and a journal kept on your device.</p>
<nav aria-label="Neighbouring cards"><p><a href="${slug(prev.name)}.html">← ${esc(prev.name)}</a> · <a href="index.html">All 78 cards</a> · <a href="${slug(next.name)}.html">${esc(next.name)} →</a></p></nav>`,{draw:true});
}
add('cards/index.html','All 78 tarot cards','Plain upright and reversed meanings, image descriptions and stated correspondences for all 78 cards.',
`<h1>All 78 cards</h1><p class="lede">Short meanings in the site's own words, a plain description of each 1909 Pamela Colman Smith image, and the correspondence convention named rather than hidden.</p>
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
<p><a href="../index.html">Open this in the full reader</a> for the full layout, extra layers of technique, a printable sheet and a journal kept on your device.</p>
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
<h2>The maths</h2><p>Only positions linked in the spread's design are judged, not merely cards next to each other in a list. Each linked pair is scored once (+2 same, +1 supported, 0 neutral, −2 weakened), and a card's note is the sum of its pairs. Example: a Wands card (Fire) linked to Swords (Air, +1) and Cups (Water, −2) nets −1 — helped on one side, damped harder on the other, and the site says both instead of hiding them in the total.</p>
<p>This scheme is a modern Golden Dawn-derived adaptation with this site's own scores. Fire with Earth and Air with Water counting as neutral is the modern working, not a quotation from the Golden Dawn. Suit elements are Wands Fire, Cups Water, Swords Air, Pentacles Earth, and the elements used for planetary Majors are this site's working table, stated on each <a href="../cards/index.html">card page</a>.</p>`],
 quintessence:['Quintessence','Adding a spread down to one Major Arcana card, including where conventions disagree.',
 `<p class="lede">The quintessence reduces a whole spread to one Major Arcana card: the reading under the reading.</p>
<h2>The maths</h2><p>Add the numbers. Numbered cards use their pip. In the reader you choose the rest: courts excluded, counted Page 11 to King 14, or counted Page 1 to King 4; Majors counted by their printed number or excluded; The Fool as 0 or 22; reversed cards counted the same as upright or subtracted; and reduction by adding digits, by subtracting 22s, or by stopping at 22.</p>
<p>Worked example: The Tower (16) + Seven of Swords (7) + The Star (17) = 40. 4 + 0 = 4, The Emperor. With reversed cards subtracted, a reversed Seven of Swords would take 7 away instead: 16 − 7 + 17 = 26, and 2 + 6 = 8, Strength.</p>
<p>The defaults here are the most widely used working: reversals counted the same as upright, and the digits added. The choices disagree most at exactly 22: adding digits turns 22 into 4, The Emperor, even when The Fool was counted as 22; subtracting 22s turns 22 into 0, The Fool; and stopping at 22 keeps it as 22, read as The Fool. The reader shows the sum it used, step by step, under the settings you picked. A number you cannot check is decoration.</p>`],
 'decans-and-contacts':['Decans and contacts','The 36 decans, court spans, and what counts as a real contact with a chart.',
 `<p class="lede">Each sign splits into three 10° faces called decans: 12 × 3 = 36, assigned to the numbered cards 2–10 with Chaldean rulers, starting with the Two of Wands as Mars in Aries I.</p>
<h2>The maths</h2><p>To find a longitude's decan, divide the longitude by 10 and drop the fraction: a number from 0 to 35, counting from zero. Mars at 133° is 13° Leo, number 13 in that count and the 14th decan of 36, Leo II — the Six of Wands, ruled by Jupiter. A <em>contact</em> here means a planet actually sits inside a drawn card's span; near misses and whole-quadrant Aces and Pages are shown for reference and never claimed as contacts.</p>
<p>Kings, Queens and Knights hold 30° spans starting 20° into one sign, matched here to the card's own name and picture, following Book T; tables that map by Golden Dawn office and rank swap the King and Knight spans, and the Queens are the same either way. Aces and Pages get the three signs of their element as this site's broad reference grouping, not Book T. Sign Majors hold their sign; planetary and elemental Majors are matched by planet or element, and labelled as such.</p>
<p>Planet longitudes come from a proper ephemeris worked out on this device (Astronomy Engine, built on the VSOP87 series), checked against published values to within about an arcminute for every body across 1900–2050 — far inside the tenth of a degree these pages show. A planet within a fraction of a degree of a decan edge can still sit either side of it in truth.</p>
<p>Sources: the decan faces and court spans follow <em>Book T</em> (Liber LXXVIII), the Golden Dawn tarot text as printed in <em>The Equinox</em> Vol. I No. 8 (1912); the planet places follow the VSOP87 series of Bretagnon and Francou as implemented in Astronomy Engine. See <a href="../credits.html">credits</a>.</p>`],
 timing:['Timing, honestly','What tarot timing conventions can and cannot say, with the arithmetic shown.',
 `<p class="lede">Timing is the least reliable thing readers ask cards for. This site shows the convention and its uncertainty instead of a confident date.</p>
<h2>The conventions</h2><p>Suit speed is a common one, and the version here is this site's convention: Wands days, Swords weeks, Cups months, Pentacles seasons, with this site's own ranges, scaled by the pip. Other readers give Pentacles years. Three of Wands ≈ three days; Three of Pentacles ≈ three seasons in the convention used here. Decan timing is stricter: a numbered card points at the roughly ten days the Sun spends in its decan — the Six of Wands is about 10°–20° Leo, early August — but it cannot say which year.</p>
<p>Both are conventions laid over a random draw. Use them to set a date to revisit a question, which is useful, rather than as a promise, which they are not.</p>`],
 reversals:['Reversals','Four honest ways to read an upside-down card, and the option to not use them.',
 `<p class="lede">A reversed card is upside down because the shuffle put it there. What it means is a convention you choose.</p>
<ul><li><strong>Blocked or delayed:</strong> the upright meaning, obstructed.</li><li><strong>Turned inward:</strong> private rather than public.</li>
<li><strong>Excess or shortage:</strong> too much or too little of the upright quality.</li><li><strong>Not used:</strong> many good readers read everything upright.</li></ul>
<p>Each <a href="../cards/index.html">card page</a> gives a reversed meaning in the blocked/inward family, and every draw on this site has a switch to turn reversals off. On this site a drawn card is reversed 33 times in 100, so reversals are ordinary, not an omen: for seven cards, three or more reversed happens about 42% of the time, and four or more about 17%.</p>`],
 clarifiers:['Clarifiers','When one more card helps, and when it is just asking again.',
 `<p class="lede">A clarifier is one extra card drawn on a position you cannot read. One.</p>
<p>It helps when a card is genuinely ambiguous in its position. It does not help when you dislike the answer: drawing until you get a card you like is not a reading, and the maths is blunt — with 78 cards, the chance at least one of three extra draws is among, say, ten cards you would accept is about 34%, so persistence manufactures agreement.</p>
<p>The reader allows one clarifier per reading and records it as a clarifier, so the journal shows what actually happened.</p>`],
 'outcome-journal':['The outcome journal','Writing down what happened, so readings can be checked instead of remembered kindly.',
 `<p class="lede">Memory edits readings in their favour. A journal with outcomes does not.</p>
<p>Keep four things: the question as asked, the cards and positions, what you thought it meant at the time, and a date to revisit. When you revisit, mark plainly whether it landed, partly landed, or missed, and what actually happened.</p>
<h2>Reading your own numbers</h2><p>Small samples lie. Eight of ten readings “landing” sounds like 80%, but the honest 95% range for 8/10 runs roughly from 49% to 94%. Count recurring cards the same way: in twenty three-card spreads a given card is expected about 0.77 times, so seeing it three times is mildly interesting, not proof the deck is speaking in code. The Mirror on your device shows counts with these caveats attached, and they go nowhere else.</p>`]};
for (const [k,[t,d,b]] of Object.entries(TECH)) add(`technique/${k}.html`,t,d,`<h1>${esc(t)}</h1>\n${b}\n<p><a href="index.html">All technique</a> · <a href="../index.html">Open the reader</a></p>`);
add('technique/index.html','Tarot technique, with the maths shown','Dignities, quintessence, decans, timing, reversals, clarifiers and the outcome journal — rules stated, arithmetic shown.',
`<h1>Technique</h1><p class="lede">Every layer the reader can switch on, explained plainly, with its maths and its limits.</p>
${linkList('technique/index.html',Object.entries(TECH).map(([k,[t,d]])=>[`technique/${k}.html`,t,d]))}`);

// ---- Seasons ---------------------------------------------------------------
const fmt = d => d.toISOString().slice(0,16).replace('T',' ') + ' Greenwich Mean Time';
const day = d => d.toISOString().slice(0,10);
const seasons = y => A.seasonInstants(y);
{ // Real Moon moments: bisected on the Sun-Moon elongation from the
  // site's own ephemeris (the same sums the reader and calendar use).
  const elong = dt => { const s = A.getPlanetSet(dt);
    return ((s.find(p=>p.name==='Moon').lon - s.find(p=>p.name==='Sun').lon) % 360 + 360) % 360; };
  const syn=29.530588853, epoch=(2451550.25972-2440587.5)*86400000, rows=[];
  const moment = (meanDate, target) => {
    const diff = t => { let x = ((elong(new Date(t)) - target) % 360 + 360) % 360; return x > 180 ? x - 360 : x; };
    let lo = meanDate.getTime() - 2*86400000, hi = meanDate.getTime() + 2*86400000;
    if(!(diff(lo) < 0 && diff(hi) > 0)) return meanDate;
    for(let i=0;i<50;i++){ const mid=(lo+hi)/2; if(diff(mid) < 0) lo=mid; else hi=mid; }
    return new Date((lo+hi)/2); };
  for(let k=Math.ceil((Date.UTC(YEAR,0,1)-epoch)/(syn*86400000)); ; k++){
    const nmMean=new Date(epoch+k*syn*86400000), fmMean=new Date(nmMean.getTime()+syn/2*86400000);
    if(nmMean.getUTCFullYear()>YEAR && fmMean.getUTCFullYear()>YEAR) break;
    const nm = moment(nmMean, 0), fm = moment(fmMean, 180);
    if(nm.getUTCFullYear()===YEAR) rows.push([nm,'New Moon']);
    if(fm.getUTCFullYear()===YEAR) rows.push([fm,'Full Moon']);}
  rows.sort((a,b)=>a[0]-b[0]);
  add('seasons/moon-phases.html',`Moon phases ${YEAR}, with the working shown`,
   `New and full Moons for ${YEAR} worked out from the real Sun and Moon, how the sums work, and how far they can be from the true Moon.`,
`<h1>Moon phases</h1><p class="lede">Each moment below is the instant the Moon's real distance from the Sun reaches 0 degrees (new) or 180 degrees (full), found from this site's own sky sums \u2014 the same sums the reader and the calendar file use.</p>
<p><strong>Honest limit:</strong> the moments come from the site's real ephemeris and agree with published 2026 moments to within a few minutes; allow a few minutes either way rather than treating them as observatory times, and remember the calendar date can shift in your time zone. The Moon's age in days, where the reader shows it, is still counted on the average 29.530588853-day cycle and is labelled approximate.</p>
<h2>New and full Moons, ${YEAR}</h2>
<table><caption>Moments, Greenwich Mean Time</caption><thead><tr><th scope="col">Date and time</th><th scope="col">Phase</th></tr></thead><tbody>
${rows.map(([d,n])=>`<tr><td>${fmt(d)}</td><td>${n}</td></tr>`).join('\n')}</tbody></table>
<p>Quarter phases fall about 7.4 days after each new and full Moon. The reader shows today's phase from the Moon's real distance from the Sun at this moment. <a href="../spreads/moon-cycle.html">Moon Cycle spread</a>.</p>`);
}
add('seasons/solstices-and-equinoxes.html','Solstices and equinoxes, worked out',
 'Equinox and solstice moments worked out from the Sun\'s apparent longitude, with the method and accuracy stated.',
`<h1>Solstices and equinoxes</h1>
<p class="lede">These are worked out here, not copied from a table: the moments the Sun's apparent longitude crosses 0°, 90°, 180° and 270°, from the site's ephemeris (Astronomy Engine, built on the VSOP87 series).</p>
<p>Checked against published 2026 moments, all four agree to within a few minutes. Times are Greenwich Mean Time — London time in winter, an hour behind London in summer — so the date where you are may differ.</p>
${[YEAR-1,YEAR,YEAR+1].map(y=>{const s=seasons(y);return `<h2>${y}</h2><table><caption>Season moments worked out for ${y}</caption><tbody>
<tr><th scope="row">March equinox</th><td>${fmt(s.marchEquinox)}</td></tr>
<tr><th scope="row">June solstice</th><td>${fmt(s.juneSolstice)}</td></tr>
<tr><th scope="row">September equinox</th><td>${fmt(s.septemberEquinox)}</td></tr>
<tr><th scope="row">December solstice</th><td>${fmt(s.decemberSolstice)}</td></tr></tbody></table>`}).join('\n')}
<p>Northern-hemisphere season names are a convention; the moments themselves are the same everywhere.</p>`);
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
   `${name}: ${computed?`the moments of ${when}, worked out here`:`conventional date, ${when}`}, what the festival marks, and a spread to use.`,
`<h1>${name}</h1><p class="lede">${esc(note)}</p>
<h2>When</h2>
${computed?`<p>${name} is kept at ${when}. The moments below are worked out by this site, agreeing with published moments to within a few minutes (<a href="solstices-and-equinoxes.html">how</a>). Times are Greenwich Mean Time — London time in winter, an hour behind London in summer — so the date where you are may differ:</p>
<ul>${[YEAR-1,YEAR,YEAR+1].map(y=>`<li>${y}: ${fmt(seasons(y)[kind])}</li>`).join('')}</ul>`
:`<p>${name} is a cross-quarter festival, kept by convention on ${esc(when)} in the northern hemisphere. That is a calendar convention, not a moment in the sky: the exact midpoint between solstice and equinox falls a few days later, and traditions differ on which to keep. This page will not pretend one of them is the true date.</p>`}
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
   `Approximate retrograde periods for ${YEAR}, worked out from this site's own planet longitudes, with the method and error stated.`,
`<h1>Retrogrades</h1>
<p class="lede">A planet is retrograde when its apparent longitude decreases. These periods are worked out that way, day by day, from the same ephemeris the reader uses — no copied table.</p>
<p><strong>Honest limit:</strong> station dates are approximate. Expect Mercury within about a day and the slow outer planets within several days of an ephemeris. Pluto is not in those sums, so it is not listed rather than guessed.</p>
<h2>Approximate periods touching ${YEAR}</h2>
<table><caption>Retrograde periods, Greenwich Mean Time dates, approximate</caption><thead><tr><th scope="col">Planet</th><th scope="col">Stations retrograde</th><th scope="col">Stations direct</th></tr></thead><tbody>
${planets.flatMap(n=>out[n].length?out[n].map(([s,e])=>`<tr><td>${n}</td><td>around ${day(new Date(s))}</td><td>around ${day(new Date(e))}</td></tr>`):[`<tr><td>${n}</td><td colspan="2">No pair of turning points touching ${YEAR} was found</td></tr>`]).join('\n')}
</tbody></table>
<p>Retrograde motion is geometry, not a planet reversing. What you make of it is tradition; the dates above are the part that can be checked.</p>`);
}
add('seasons/eclipses.html','Eclipses — why this site lists no dates yet',
 'What an eclipse needs in the sky, and why this site cannot yet give eclipse dates it would stand behind.',
`<h1>Eclipses</h1>
<p class="lede">This page deliberately lists no eclipse dates.</p>
<p>An eclipse needs a new or full Moon close to a lunar node, and a useful listing needs the type, magnitude and where on Earth it is visible. This site's Moon places are real, but the site does not work out the Moon's latitude, its distance from the nodes to eclipse limits, or where on Earth an eclipse could be seen. Dates produced from that would look precise and be wrong in the details that matter.</p>
<p>When a proper eclipse calculation is added and checked against a published catalogue, the dates will appear here with the method beside them. Until then, use a national almanac or space-agency eclipse page, and treat any tarot site's unlabelled eclipse table with suspicion — including, if it ever appears, this one.</p>
<p><a href="moon-phases.html">Moon phases, with the working shown</a> · <a href="index.html">All seasons</a></p>`);
add('seasons/index.html','Seasons, Moon and sky','Moon phases, solstices, the eight festivals, retrogrades and eclipses — worked out where this site can, and labelled where it cannot.',
`<h1>Seasons</h1><p class="lede">Worked out where the maths here is good enough, conventional where the date is a convention, and empty where neither is true.</p>
${linkList('seasons/index.html',[['seasons/moon-phases.html','Moon phases','real Moon, limits stated'],['seasons/solstices-and-equinoxes.html','Solstices and equinoxes','worked out, within minutes'],['seasons/retrogrades.html','Retrogrades','approximate'],['seasons/eclipses.html','Eclipses','why no dates yet'],...FEST.map(([k,n])=>[`seasons/${k}.html`,n])])}`);

// ---- Legal / info ----------------------------------------------------------
const info = (file,t,d,b,opts) => add(file,t,d,`<h1>${esc(t)}</h1>\n${b}`,opts);
info('privacy.html','Privacy','What stays on your device, when AI is tried on its own and what it sends, and who else is involved — plainly.',
`<p class="lede">The Decan Ledger keeps your readings and journal on your device. There is no account, no advertising, and no one else is brought in to track you anywhere on this site.</p>
<h2>What stays on your device</h2><p>Readings, journal entries, decks, custom spreads, settings, your own confirmation that you are 18 or over, and your own counts are saved by your browser on your device. Clearing what your browser has saved for this site deletes them, which is why the reader lets you download a copy. If you choose to lock your journal, the locking happens on your device; a forgotten passphrase cannot be recovered by anyone, including us.</p>
<h2>What leaves your device, and when</h2>
<ul><li><strong>AI is tried on its own, not only when you ask.</strong> In the reader, drawing cards, the fan, entering physical cards, and casting a chart each try AI when you are online, as do the clarifier, follow-up, simpler, and deeper buttons. You can switch AI off in Settings: then readings are made on this device only and nothing is sent for a reading. The AI company is <strong>OpenAI</strong>, reached through this site. A card reading sends the spread and positions (a spread you built yourself goes as its title and position names), the drawn cards and base card, your question, the reading date, season and sky summary, tone and depth, a deck name and significator and deck interview cards if you use them, and any saved readings you linked, with their cards and questions. Only with the chart box above the draw ticked does it add Sun, Moon, Rising, transit aspects, and planets that actually fall in a drawn card's span, with their degrees. A chart reading sends the planetary signs and degrees, Rising and Midheaven when known, today's transits, and the aspects between them. Your typed birth date, birth time, and city are not sent to AI — but planet degrees, the Moon's especially, can narrow down the moment you were born. Journal notes and deck notes are never sent. Do not type anything into a question that you would not send to another company. These reference pages try no AI at all.</li>
<li><strong>Daily AI limits:</strong> 10 tries a day per visitor — readings, charts, clarifiers, follow-ups, and text this site throws away for failing its checks all count — and $0.25 a day for the whole site, both resetting at midnight Greenwich Mean Time.</li>
<li><strong>Chart place lookup, only when you cast a chart with a place:</strong> the place name you type is sent to Nominatim, the OpenStreetMap place finder, to find it on the map, and the place it finds is sent to timeapi.io for the time zone. Your typed birth date and time go to neither.</li>
<li><strong>Putting the site online:</strong> the company that hosts the site necessarily sees the ordinary details every visit sends, such as the internet address your connection comes from and the kind of browser you use, so it can show the pages and resist abuse.</li>
<li><strong>Simple tallies and limit markers in the reader:</strong> the site keeps plain totals for about 90 days — a room viewed, a reading started or finished by spread name, and a reading made on your device when AI could not be used, by the broad reason why — with no question, no cards, and no journal. To hold the daily limits it also keeps, for that day only, a scrambled marker for each visitor with counts and the recent times of tries, and scrambled markers that remember a reading already had its clarifier or follow-ups for about 30 days. A scrambled marker is not your name or address, but it is how the site recognises the same visitor that day. The support and safety page is not in the tallies at all — but your browser's own history and the hosting company still see that a page was asked for, as with any site. These reference pages send no tallies at all.</li>
<li><strong>Listening:</strong> Listen uses your browser's own voice, and some browsers make that voice with an online service, so the reading words may leave the device for speech.</li>
<li><strong>Fonts in the reader</strong> come from Google Fonts, so Google sees an ordinary request for them; these reference pages use the lettering already on your device and load nothing from anyone else. Card art comes from this site; only if this site's own list of card pictures fails to arrive does the reader use the public-domain art on Wikimedia Commons.</li></ul>
<h2>Following you around</h2><p>Nothing here is left in your browser for advertising or to track your visits. What is saved on your device is described above. The pace check that slows down too many AI tries too fast is this site's own check, not the AI company's. No “prove you are a person” widget is loaded now: if one is added later, it will be named here first and may leave a small, strictly necessary pass in your browser so the check can work.</p>
<h2>Sharing and downloads</h2><p>A share link carries the question, date, cards, and reading text in the link itself, so anyone with the link sees them. A share image carries the title, date, cards, and positions, your question only if you tick the box, and never journal notes. Downloads are your grimoire, not everything this browser remembers; the download page lists what each file holds.</p>
<h2>Children</h2><p>This site is for adults, 18 and over. In the reader you simply confirm that yourself, with no identity check; these reference pages do not ask.</p>
<p>Last updated ${STAMP}. Material changes will be dated here rather than made quietly.</p>`);
info('terms.html','Terms of use','Adults only, entertainment and reflection, fair use of the site, and no promises a card draw cannot keep.',
`<p class="lede">Plain terms for a free tarot and astrology site.</p>
<ul><li><strong>Adults only.</strong> You must be 18 or older to use The Decan Ledger.</li>
<li><strong>Entertainment and reflection.</strong> Readings, charts and dates here are for entertainment and personal reflection. They are not medical, mental-health, legal, financial or other professional advice, and they do not predict the future. See <a href="disclaimers.html">disclaimers</a>.</li>
<li><strong>Your decisions are yours.</strong> Do not make health, safety, legal or money decisions on the basis of a card draw.</li>
<li><strong>Fair use.</strong> Do not use automated tools to copy the site in bulk, overload it, or drive the AI readings, and do not evade its daily limits, or use the site to harm or harass anyone. Limits may change to keep the free site alive.</li>
<li><strong>Your material.</strong> Journal entries and spreads you create are yours and live on your device. Export them if they matter; we cannot restore what we never held.</li>
<li><strong>Availability.</strong> The site is provided as-is, free, with no warranty and no promise it will always be up. AI readings may be unavailable, reach a daily limit, fail this site's checks, or give way to the reading your device makes, at any time.</li>
<li><strong>Support payments</strong> are voluntary gifts toward running costs, not purchases of readings, outcomes or priority.</li></ul>
<p>Last updated ${STAMP}.</p>`);
info('disclaimers.html','Disclaimers','Not medical, legal or financial advice; not a prediction; astronomy limits stated.',
`<p class="lede">Tarot is a mirror people talk to. This site builds a careful one and claims no more than that.</p>
<ul><li>Nothing here is medical, mental-health, legal, financial, or professional advice of any kind.</li>
<li>Readings do not predict events, reveal another person's thoughts, find lost objects, or diagnose anything.</li>
<li>AI text can be wrong, generic, or confidently beside the point. The cards, positions and maths are shown so you can check it.</li>
<li>The astronomy here is a real ephemeris and says where its limits are: season moments and Moon moments checked to within a few minutes of published values, planet places to about an arcminute, retrograde turning points still approximate, and no eclipse dates at all until they can be done properly.</li>
<li>Correspondences, timing and reversals are traditions with variants. The site names the convention it uses.</li>
<li>If you are in crisis or unsafe, a deck is the wrong tool. <a href="support-and-safety.html">Support and safety</a> lists people who can actually help.</li></ul>
<p>For adults 18 and over. Last updated ${STAMP}.</p>`);
info('accessibility.html','Accessibility','Text-first readings, keyboard use, motion and contrast settings, and known limits.',
`<p class="lede">Built to be usable without sight, without a mouse, on a small phone, and on a bad day.</p>
<ul><li>Every card has a plain description of its image, and readings have a text-only view with every position, card, orientation, picture description and meaning in ordered text. The interpretation and tools stay in the reading above it; the table does not repeat them. Listen uses your browser's own voice, and some browsers make that voice with an online service.</li>
<li>These reference pages work on a narrow phone screen, use the lettering already on your device, track no one, show clearly where the keyboard is, and announce draws to screen readers.</li>
<li>The reader offers text size, contrast and reduced-motion settings, and respects the setting on your device that asks for less movement.</li>
<li>Colour is never the only signal; positions and orientations are named in words.</li></ul>
<h2>Known limits</h2><p>The chart wheel is a picture; its placements are also given as text, but the text is the accessible version, not the wheel. Some screens in the reader are dense, and this is a small free site tested by its maker rather than formally checked against the recognised accessibility guidelines. The aim is to follow those guidelines (known as WCAG 2.2 AA) honestly, not to claim a badge.</p>
<p>Last updated ${STAMP}.</p>`);
info('help.html','Help and status','Offline use, lost journal entries, AI limits, and how to check what the site is doing.',
`<h2>Does it work offline?</h2><p>Partly, and plainly. After a first visit, readings made on your device, the journal, and what your browser has already saved work without a connection. AI, place lookup, and card art or reference pages you have not seen yet may need one.</p>
<h2>When is AI used?</h2><p>In the reader, drawing cards, the fan, entering physical cards, and casting a chart each try AI (OpenAI) on their own when you are online — there is no separate AI button; to keep everything on this device, switch AI off in Settings and nothing is sent for a reading. <a href="privacy.html">Privacy</a> lists exactly what is sent. These reference pages try no AI at all.</p>
<h2>Where did my journal go?</h2><p>It lives in one browser on one device. Clearing what your browser has saved for this site, private browsing, or a new phone means a new, empty journal. Export a backup from the grimoire and keep it somewhere you control; a locked backup needs the passphrase you set, and downloads pause while the journal is locked so notes are never left out quietly.</p>
<h2>Why is the AI reading unavailable or limited?</h2><p>It costs real money per try, so there are 10 tries a day per visitor — readings, charts, clarifiers, follow-ups, and text thrown away for failing this site's checks all count — and a $0.25 daily budget for the whole site, both resetting at midnight Greenwich Mean Time. AI can also be switched off, not answering, slowed by this site's own pace check after too many tries too fast, or thrown away when its text does not match the cards actually drawn. In every case a reading made on your device appears and says so. Nothing is hidden behind a payment.</p>
<h2>Are the dates exact?</h2><p>The moments the seasons change and the new and full Moon moments are worked out from the site's ephemeris and checked within a few minutes of published values for 2026, though the Moon's age in days is counted on the average cycle; retrogrades are approximate; eclipses are not listed. Each <a href="seasons/index.html">seasons page</a> says so where it matters.</p>
<h2>Status</h2><p>There is no separate page reporting whether the site is working. If the reader opens, the main site is working. If only AI fails, it may be either daily limit, this site's pace check, AI being switched off or not answering, its text failing the site's checks, or your connection — the note on the reading says which, and the reading your device makes is unaffected.</p>`);
info('credits.html','Credits and licences','Pamela Colman Smith, the writing, the fonts, and what is honestly not known.',
`<h2>Card images</h2><p>The 78 card illustrations are by <strong>Pamela Colman Smith</strong>, first published in 1909 in London, with Arthur Edward Waite's accompanying <em>Key to the Tarot</em>; the fuller <em>Pictorial Key to the Tarot</em> followed in 1910–11. Smith drew the deck, including the fully illustrated minor arcana that made it the template for most decks since, and she is credited here by name rather than under a publisher's brand.</p>
<p>The pictures come from Wikimedia Commons copies of the <em>Pictorial Key to the Tarot</em> images (the deck itself was first published in 1909; the <em>Pictorial Key</em> followed in 1910–11). Honest limits: the exact scan, restoration and colouring history of each Commons picture has not been checked picture by picture, modern card backs are not Smith's work, and whether they are in the public domain depends on where you live. A licence note kept with the site's source material records what is known and what is not.</p>
<h2>Words and correspondences</h2><p>Card meanings, image descriptions, spreads added by this site, and these pages are original plain-language writing kept with the site, not copied from a book and not turned out in bulk by a machine. Correspondences follow the Golden Dawn-style convention named on each page; the tradition is older than all of us and belongs to no one here.</p>
<h2>Sources</h2><p>The decan, court-card and letter correspondences follow <em>Book T</em> (Liber LXXVIII), the Golden Dawn tarot text as printed in <em>The Equinox</em> Vol. I No. 8 (1912) — including its court-card spans, matched here to each card's own name and picture, as the decans and contacts page explains. Card meanings and picture descriptions are this site's plain retelling in the tradition of Arthur Edward Waite's <em>The Pictorial Key to the Tarot</em> (1910–11), not quotations from it. The rune set is the Elder Futhark in its usual order. Where a method is a modern adaptation rather than the printed tradition — the dignity points and the Aces and Pages quadrants — the page that uses it says so.</p>
<h2>Maths</h2><p>Planet and Moon places from Astronomy Engine by Don Cross (MIT licence), a truncated VSOP87 ephemeris, checked against published values to within about an arcminute across 1900–2050. The fallback sums kept for older contexts follow Paul Schlyter's <em>How to compute planetary positions</em>. The accuracy is stated where the numbers appear.</p>
<h2>Fonts and the site itself</h2><p>The reader uses Cinzel, Cinzel Decorative and EB Garamond from Google Fonts under the SIL Open Font License; these pages use the lettering already on your device. The site is the maker's own work unless a page says otherwise.</p>
<p>Last updated ${STAMP}.</p>`);
info('support-and-safety.html','Support and safety','Crisis, domestic violence and sexual assault resources, checked 17 December 2026. Not in the site’s tallies.',
`<p><button type="button" data-quick-exit>Leave this page quickly</button></p>
<p class="lede">If things are bad right now, put the cards down and talk to a person. This page is not in the site's tallies and has no draw and no account — but your browser's own history and the company that puts this site online still see that a page was asked for, as with any site. The button above, or pressing Escape twice, replaces this page in the current tab; it cannot erase browser history or a monitored device.</p>
<h2>If you are in immediate danger</h2><p>Call your local emergency number — 911 in the United States.</p>
<h2>Suicidal thoughts or crisis (United States)</h2>
<ul><li><strong>988 Suicide &amp; Crisis Lifeline:</strong> call or text <a href="tel:988">988</a>, 24/7. Spanish: press 2, or text AYUDA to 988. Veterans: press 1, or text 838255. <a href="https://988lifeline.org/get-help/what-to-expect/" rel="noopener noreferrer">988lifeline.org</a></li>
<li><strong>Crisis Text Line:</strong> text HOME to 741741 (HOLA for Spanish), 24/7. <a href="https://www.crisistextline.org/get-help-hub/" rel="noopener noreferrer">crisistextline.org</a></li></ul>
<h2>Domestic or relationship abuse (United States)</h2>
<p><strong>National Domestic Violence Hotline:</strong> call <a href="tel:+18007997233">1-800-799-7233</a>, text START to 88788, or chat at <a href="https://www.thehotline.org/get-help/" rel="noopener noreferrer">thehotline.org</a>, 24/7. Their warning is worth repeating: internet use can be monitored and is impossible to erase completely.</p>
<h2>Sexual assault (United States)</h2>
<p><strong>RAINN National Sexual Assault Hotline:</strong> call <a href="tel:+18006564673">800-656-4673</a>, text HOPE to 64673, or chat via <a href="https://rainn.org/help-and-healing/hotline/" rel="noopener noreferrer">rainn.org</a>, 24/7, English and Spanish.</p>
<h2>Outside the United States</h2>
<p>Find A Helpline (findahelpline.com) is a directory of helplines by country; its <a href="https://findahelpline.com/verification" rel="noopener noreferrer">verification page</a> explains how listings are checked. It is a directory, not a crisis service, so check each listing before relying on it — what a helpline costs, when it answers, and how private it is vary. For immediate danger, your local emergency number comes first.</p>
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
      const c=pool.splice(rand(pool.length),1)[0], r=rev&&rand(100)<33, li=document.createElement('li');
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
