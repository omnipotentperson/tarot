const STORAGE_KEYS = {
  readings: 'veil.readings',
  favorites: 'veil.favorites',
  theme: 'veil.theme',
  sharedReading: 'veil.sharedReading',
  printMode: 'veil.printMode'
};
const SPREAD_CONFIGS = {
  single: { icon:'🌙', title:'Daily Card', n:1, positions:['Your card for today'], desc:'1 card · Daily guidance' },
  three: { icon:'⚖️', title:'Three Card', n:3, positions:['Past','Present','Future'], desc:'3 cards · Past · Present · Future' },
  celtic: { icon:'✛', title:'Celtic Cross', n:10, positions:['The Present','The Challenge','The Foundation','The Past','Possible Outcome','Near Future','Your Attitude','External Influences','Hopes and Fears','Final Outcome'], desc:'10 cards · Full reading' },
  horseshoe: { icon:'🌟', title:'Horseshoe', n:7, positions:['Past Influences','Present Situation','Hidden Influences','Obstacles','External Influences','Best Course','Most Likely Outcome'], desc:'7 cards · Life overview' },
  relationship: { icon:'🔮', title:'Relationship', n:6, positions:['You','Your Partner','The Connection','Strengths','Challenges','Potential'], desc:'6 cards · Partnership' },
  yesno: { icon:'⚡', title:'Yes / No', n:5, positions:['The Situation','What Helps','What Hinders','Hidden Factor','Answer'], desc:'5 cards · Quick answer' }
};
const APP = {
  data: null,
  cardImageMap: {},
  tarotDeck: [],
  currentSpread: 'single',
  libFilter: 'all',
  refTab: 'candles',
  horoTab: 'daily',
  currentReading: null,
  currentChart: null,
  currentRefItems: [],
  favorites: loadJSON(STORAGE_KEYS.favorites, {cards:{}, reference:{}}),
  readings: loadJSON(STORAGE_KEYS.readings, []),
  deferredPrompt: null
};

function loadJSON(key, fallback){ try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function saveJSON(key, value){ localStorage.setItem(key, JSON.stringify(value)); }
function $(sel, root=document){ return root.querySelector(sel); }
function $$(sel, root=document){ return Array.from(root.querySelectorAll(sel)); }
function escapeHtml(str=''){ return String(str).replace(/[&<>\"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s])); }
function safeImageUrl(url=''){
  // Card art is either a bundled asset or the Wikimedia fallback built in
  // this file. Anything else (shared links, tampered storage) is dropped.
  const u = String(url || '');
  return (/^assets\/[A-Za-z0-9._\/-]+$/.test(u) && !u.includes('..')) ||
    u.startsWith('https://commons.wikimedia.org/wiki/Special:FilePath/') ? u : '';
}
function bindActivatable(el, fn){
  el.addEventListener('click', fn);
  el.addEventListener('keydown', e => { if(e.key==='Enter' || e.key===' '){ e.preventDefault(); fn(e); } });
}
function slugify(s=''){ return s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''); }
function sample(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
function shuffle(arr){ const copy=[...arr]; for(let i=copy.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [copy[i],copy[j]]=[copy[j],copy[i]]; } return copy; }
function sectionEl(id){ return document.getElementById(id); }
function createReadingId(){
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2,6).toUpperCase();
  return `VEIL-${stamp}-${rand}`;
}
function readingIdentifier(reading){
  if(!reading) return '';
  if(reading.publicId) return reading.publicId;
  return `VEIL-${String(reading.id || '').replace(/[^a-z0-9]/gi,'').slice(0,8).toUpperCase()}`;
}
function normalizeReadingId(id=''){ return id.trim().toUpperCase(); }
function findReadingByIdentifier(id){
  const normalized = normalizeReadingId(id);
  if(!normalized) return null;
  return APP.readings.find(reading => normalizeReadingId(readingIdentifier(reading)) === normalized || normalizeReadingId(reading.id || '') === normalized);
}

async function init(){
  initSeasonTheme();
  updateChartSummaryToggle();
  try {
    await loadCardImageMap();
    await loadReferenceData();
  } catch(e) {
    console.error(e);
    const box = $('#dataError');
    if(box){ box.classList.remove('hidden'); $('#dataRetryBtn')?.addEventListener('click', () => location.reload(), {once:true}); }
    return;
  }
  $('#dataError')?.classList.add('hidden');
  bindEvents();
  setupRisingRowDelegation();
  renderSpreadCards();
  renderLibrary();
  renderReference();
  renderFavorites();
  renderHistory();
  initTodayEnergy();
  initMoonWidget();
  renderSeasonReference();
  if(!maybeHandleSharedReading()) openSectionFromHash();
  registerServiceWorker();
  buildInitialFan();
}
function openSectionFromHash(){
  const id = location.hash.replace('#','');
  if(['draws','fan','library','astrology','birthchart','reference','sigil','favorites'].includes(id)) showSection(id, $(`[data-section="${id}"]`), false);
}

async function loadCardImageMap(){
  try {
    const res = await fetch('./data/card-images.json');
    if(res.ok) {
      APP.cardImageMap = await res.json();
    }
  } catch(e) {
    console.warn('Could not load card image mapping, falling back to defaults:', e);
  }
}

async function loadReferenceData(){
  const refRes = await fetch('./data/reference.json');
  if(!refRes.ok) throw new Error(`Reference data failed to load (${refRes.status})`);
  APP.data = await refRes.json();
  APP.tarotDeck = (APP.data.fullDeck || APP.data.fallbackDeck || []).map(normalizeCard);
  if(APP.tarotDeck.length < 22) throw new Error('Reference data arrived incomplete');
}

function normalizeCard(card){
  const name = card.name;
  return {
    name,
    suit: (card.suit || card.arcana || 'major').toLowerCase(),
    arcana: card.arcana || (card.suit ? 'Minor' : 'Major'),
    meaning_up: card.meaning_up || card.upright || card.meaningUp || card.meaning || 'Insight unfolds through attention.',
    meaning_rev: card.meaning_rev || card.reversed || card.meaningRev || 'A blocked or inverted form of the upright meaning.',
    desc: card.desc || card.description || 'A tarot archetype.',
    image: getCardImageUrl(name, publicDomainRwsImage(name) || card.image || card.img || '')
  };
}

function getCardImageUrl(cardName, fallbackUrl){
  if(APP.cardImageMap && APP.cardImageMap[cardName]){
    return APP.cardImageMap[cardName];
  }
  return fallbackUrl || '';
}

function publicDomainRwsImage(cardName=''){
  const major = {
    'The Fool':'Pictorial Key to the Tarot 00 The Fool.jpg',
    'The Magician':'Pictorial Key to the Tarot 01 The Magician.jpg',
    'The High Priestess':'Pictorial Key to the Tarot 02 The High Priestess.jpg',
    'The Empress':'Pictorial Key to the Tarot 03 The Empress.jpg',
    'The Emperor':'Pictorial Key to the Tarot 04 The Emperor.jpg',
    'The Hierophant':'Pictorial Key to the Tarot 05 The Hierophant.jpg',
    'The Lovers':'Pictorial Key to the Tarot 06 The Lovers.jpg',
    'The Chariot':'Pictorial Key to the Tarot 07 The Chariot.jpg',
    'Strength':'Pictorial Key to the Tarot 08 Strength.jpg',
    'The Hermit':'Pictorial Key to the Tarot 09 The Hermit.jpg',
    'Wheel of Fortune':'Pictorial Key to the Tarot 10 Wheel of Fortune.jpg',
    'Justice':'Pictorial Key to the Tarot 11 Justice.jpg',
    'The Hanged Man':'Pictorial Key to the Tarot 12 The Hanged Man.jpg',
    'Death':'Pictorial Key to the Tarot 13 Death.jpg',
    'Temperance':'Pictorial Key to the Tarot 14 Temperance.jpg',
    'The Devil':'Pictorial Key to the Tarot 15 The Devil.jpg',
    'The Tower':'Pictorial Key to the Tarot 16 The Tower.jpg',
    'The Star':'Pictorial Key to the Tarot 17 The Star.jpg',
    'The Moon':'Pictorial Key to the Tarot 18 The Moon.jpg',
    'The Sun':'Pictorial Key to the Tarot 19 The Sun.jpg',
    'Judgement':'Pictorial Key to the Tarot 20 Judgement.jpg',
    'Judgment':'Pictorial Key to the Tarot 20 Judgement.jpg',
    'The World':'Pictorial Key to the Tarot 21 The World.jpg'
  };
  if(major[cardName]) return commonsImage(major[cardName]);
  const match = cardName.match(/^(Ace|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Page|Knight|Queen|King) of (Wands|Cups|Swords|Pentacles)$/i);
  if(!match) return '';
  const rankMap = {Ace:'01',Two:'02',Three:'03',Four:'04',Five:'05',Six:'06',Seven:'07',Eight:'08',Nine:'09',Ten:'10',Page:'11',Knight:'12',Queen:'13',King:'14'};
  const suitMap = {Wands:'Wands',Cups:'Cups',Swords:'Swords',Pentacles:'Pentacles'};
  const rank = match[1].charAt(0).toUpperCase()+match[1].slice(1).toLowerCase();
  const suit = match[2].charAt(0).toUpperCase()+match[2].slice(1).toLowerCase();
  return commonsImage(`Pictorial Key to the Tarot ${suitMap[suit]} ${rankMap[rank]}.jpg`);
}

function commonsImage(fileName){
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileName)}?width=360`;
}

function bindEvents(){
  $('#mainNav').addEventListener('click', e => {
    const btn = e.target.closest('[data-section]');
    if(!btn) return;
    showSection(btn.dataset.section, btn);
  });
  $('#drawBtn').addEventListener('click', drawSpread);
  $('#fanShuffleBtn').addEventListener('click', buildInitialFan);
  $('#libSearch').addEventListener('input', renderLibrary);
  $$('.lib-filter-btn').forEach(btn => btn.addEventListener('click', () => {
    APP.libFilter = btn.dataset.libFilter;
    $$('.lib-filter-btn').forEach(b => b.classList.toggle('active', b===btn));
    renderLibrary();
  }));
  $('#loadHoroscopeBtn').addEventListener('click', loadHoroscope);
  $$('.horoscope-tabs .tab-btn').forEach(btn => btn.addEventListener('click', () => {
    APP.horoTab = btn.dataset.horoTab;
    $$('.horoscope-tabs .tab-btn').forEach(b=>b.classList.toggle('active', b===btn));
    loadHoroscope();
  }));
  $('#generateChartBtn').addEventListener('click', generateBirthChart);
  $$('.chart-tabs .tab-btn').forEach(btn => btn.addEventListener('click', () => {
    $$('.chart-tabs .tab-btn').forEach(b=>b.classList.toggle('active', b===btn));
    $('#bcChartView').classList.toggle('hidden', btn.dataset.bcTab !== 'chart');
    $('#bcPlanetsView').classList.toggle('hidden', btn.dataset.bcTab !== 'planets');
  }));
  $$('.ref-tab').forEach(btn => btn.addEventListener('click', () => {
    APP.refTab = btn.dataset.refTab;
    $$('.ref-tab').forEach(b=>b.classList.toggle('active', b===btn));
    $('#refSearch').value = '';
    renderReference();
  }));
  $('#refSearch').addEventListener('input', renderReference);
  $('#forgeSigilBtn').addEventListener('click', forgeSigil);
  $('#downloadSigilBtn').addEventListener('click', downloadSigil);
  $('#printSigilBtn').addEventListener('click', () => printSection('sigilResult', 'Sigil'));
  $('#printReadingBtn').addEventListener('click', () => printSection('draws', 'Tarot Reading'));
  $('#shareReadingBtn').addEventListener('click', shareReading);
  $('#printLibraryBtn').addEventListener('click', () => printSection('library', 'Card Library'));
  $('#printReferenceBtn').addEventListener('click', () => printSection('reference', 'Reference Guide'));
  $('#printAstroBtn').addEventListener('click', () => printSection('astrology', 'Astrology Result'));
  $('#printChartBtn').addEventListener('click', () => printSection('birthchart', 'Birth Chart'));
  $('#printFavoritesBtn').addEventListener('click', () => printSection('favorites', 'Favorites'));
  $('#printFanBtn').addEventListener('click', () => printSection('fan', 'Fan Draw'));
  $$('#cardModal [data-close-modal], #refModal [data-close-modal]').forEach(btn => btn.addEventListener('click', closeModals));
  $('#cardModal').addEventListener('click', e => { if(e.target.id==='cardModal') closeModals(); });
  $('#refModal').addEventListener('click', e => { if(e.target.id==='refModal') closeModals(); });
  $('#copyReadingBtn')?.addEventListener('click', copyReading);
  $('#deeperReadingBtn')?.addEventListener('click', regenerateDeeperReading);
  $('#clearHistoryBtn')?.addEventListener('click', clearHistory);
  $('#chartSummaryToggle')?.addEventListener('change', updateChartSummaryToggle);
  document.addEventListener('keydown', handleModalKeys);
  $('#installBtn').addEventListener('click', installApp);
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); APP.deferredPrompt = e; $('#installBtn').classList.remove('hidden');
  });
}

function showSection(id, btn, updateHash=true){
  $$('.section').forEach(s => s.classList.toggle('visible', s.id===id));
  $$('.nav-btn').forEach(b => {
    const on = b===btn || b.dataset.section===id;
    b.classList.toggle('active', on);
    if(on) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
  });
  if(updateHash && !location.hash.startsWith('#reading=')) history.replaceState(null,'',`#${id}`);
  if(id === 'fan' && !$('#fanWrapper').children.length) buildInitialFan();
  sectionEl(id).scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block:'start'});
}

function renderSpreadCards(){
  $('#spreadGrid').innerHTML = Object.entries(SPREAD_CONFIGS).map(([key, cfg]) => `
    <button class="spread-card ${key===APP.currentSpread?'selected':''}" type="button" data-spread="${key}">
      <span class="spread-icon">${cfg.icon}</span>
      <span class="spread-name">${cfg.title}</span>
      <span class="spread-count">${cfg.desc}</span>
    </button>`).join('');
  $$('#spreadGrid .spread-card').forEach(btn => btn.addEventListener('click', ()=>{
    APP.currentSpread = btn.dataset.spread;
    $$('#spreadGrid .spread-card').forEach(b=>b.classList.toggle('selected', b===btn));
    updateRelationshipTools();
  }));
  updateRelationshipTools();
}
function updateRelationshipTools(){
  $('#relationshipTools')?.classList.toggle('hidden', APP.currentSpread !== 'relationship');
}

function buildCardMarkup(draw, position=''){
  return `<div class="tarot-card-wrap">
    ${position ? `<div class="meta-copy" style="margin-bottom:6px;font-family:Cinzel,serif;letter-spacing:.15em;text-transform:uppercase">${escapeHtml(position)}</div>`:''}
    <div class="tarot-card-inner ${draw.reversed ? 'reversed' : ''}" role="button" tabindex="0" aria-label="${escapeHtml(draw.card.name)}" data-card-name="${escapeHtml(draw.card.name)}">
      <div class="card-img-wrap">${safeImageUrl(draw.card.image) ? `<img src="${escapeHtml(safeImageUrl(draw.card.image))}" alt="${escapeHtml(draw.card.name)}" loading="lazy" decoding="async" width="114" height="190" />` : `<span class="card-no-img">✧</span>`}</div>
      <div class="card-name-tag">${escapeHtml(draw.card.name)}${draw.reversed ? `<span class="reversed-tag">Reversed</span>`:''}</div>
    </div>
  </div>`;
}

// --- Same-session chart summary toggle -----------------------------------
// Default on, because a reading should use the information available, but
// always visible and always the visitor's call. Summary only: Sun, Moon,
// Rising, and current transit aspects. Birth date, time, and city never
// leave this page, and with no chart this session there is nothing to add.
function chartSummaryEnabled(){ const el = $('#chartSummaryToggle'); return el ? el.checked : true; }
function chartSummaryPayload(){
  const chart = APP.currentChart;
  if(!chartSummaryEnabled() || !chart?.natal?.length) return null;
  const sun = chart.natal.find(p=>p.name==='Sun');
  const moon = chart.natal.find(p=>p.name==='Moon');
  if(!sun || !moon) return null;
  return {
    sun: sun.sign, moon: moon.sign,
    rising: chart.ascLon == null ? null : AstrologyEngine.signOf(chart.ascLon).name,
    aspects: (chart.aspects || []).slice(0,5).map(x => ({transit:x.transit, aspect:x.aspect, natal:x.natal, orb:Math.round(x.orb*10)/10}))
  };
}
function updateChartSummaryToggle(){
  const state = $('#chartSummaryState');
  if(!state) return;
  const has = Boolean(APP.currentChart?.natal?.length);
  state.textContent = !has
    ? 'No chart cast this session yet, so readings use the cards and current sky only. Cast a chart first if you want it woven in.'
    : chartSummaryEnabled()
      ? 'On: readings include your Sun, Moon, Rising, and current transit aspects. Never your birth date, time, or city.'
      : 'Off: your chart stays out of readings entirely.';
}
function chartSummarySentence(summary){
  if(!summary) return '';
  return ` Your chart is part of the weather here — Sun in ${summary.sun}, Moon in ${summary.moon}${summary.rising ? `, Rising ${summary.rising}` : ''} — supporting context only; the drawn cards lead.`;
}

async function drawSpread(){
  const cfg = SPREAD_CONFIGS[APP.currentSpread];
  const deck = shuffle(APP.tarotDeck).slice(0, cfg.n).map(card => ({ card, reversed: Math.random() < 0.33 }));
  const intention = $('#intentionInput').value.trim();
  const relationshipContext = APP.currentSpread === 'relationship' ? collectRelationshipContext() : null;
  $('#cardsArea').innerHTML = deck.map((draw, i) => buildCardMarkup(draw, cfg.positions[i])).join('');
  bindRenderedCards($('#cardsArea'), deck);
  const publicId = createReadingId();
  const chartSummary = chartSummaryPayload();
  const interpretation = createTarotReading(APP.currentSpread, deck, cfg.positions, intention, relationshipContext, publicId, chartSummary);
  $('#readingText').innerHTML = interpretation;
  $('#readingPanel').classList.remove('hidden');
  $('#printReadingBtn').classList.remove('hidden');
  $('#shareReadingBtn').classList.remove('hidden');
  $('#copyReadingBtn')?.classList.remove('hidden');
  $('#deeperReadingBtn')?.classList.remove('hidden');
  APP.currentReading = { id: crypto.randomUUID(), publicId, createdAt: new Date().toISOString(), spreadType: APP.currentSpread, positions: cfg.positions, draws: deck, intention, relationshipContext, chartSummary, interpretation };
  APP.readings.unshift(APP.currentReading);
  APP.readings = APP.readings.slice(0, 25);
  saveJSON(STORAGE_KEYS.readings, APP.readings);
  renderHistory();
  enhanceTarotReading(APP.currentReading);
}

function collectRelationshipContext(){
  const first = findReadingByIdentifier($('#relationshipIdA')?.value || '');
  const second = findReadingByIdentifier($('#relationshipIdB')?.value || '');
  if(!first && !second) return null;
  return { first, second };
}

function createTarotReading(spreadType, draws, positions, intention, relationshipContext=null, publicId='', chartSummary=null){
  const idLine = publicId ? `<p><strong>Reading ID:</strong> ${escapeHtml(publicId)}</p>` : '';
  const opener = intention ? `<p><strong>Intention:</strong> ${escapeHtml(intention)}</p>` : '';
  const relationshipLine = relationshipContext ? relationshipContextSummary(relationshipContext) : '';
  const parts = draws.map((d, i) => {
    const pos = positions[i] || `Card ${i+1}`;
    const meaning = d.reversed ? d.card.meaning_rev : d.card.meaning_up;
    return `<p><strong>${escapeHtml(pos)} — ${escapeHtml(d.card.name)}${d.reversed ? ' (Reversed)' : ''}:</strong> ${escapeHtml(meaning)}</p>`;
  }).join('');
  const synthesis = tarotSynthesis(spreadType, draws, intention, relationshipContext, positions, chartSummary);
  return `${idLine}${opener}${relationshipLine}${paragraphsToHtml(synthesis)}<p><strong>Card notes:</strong></p>${parts}`;
}
function relationshipContextSummary(context){
  const found = [context.first, context.second].filter(Boolean);
  return `<p><strong>Linked readings:</strong> ${found.map(reading => escapeHtml(readingIdentifier(reading))).join(' · ')}</p>`;
}
function tarotCardRank(name=''){
  const match = name.match(/^(Ace|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Page|Knight|Queen|King) of /i);
  return match ? match[1].charAt(0).toUpperCase()+match[1].slice(1).toLowerCase() : '';
}
function countValues(values){
  const counts = {};
  values.filter(Boolean).forEach(value => { counts[value] = (counts[value] || 0) + 1; });
  return counts;
}
function spreadPatternFacts(draws){
  const elements = {wands:'Fire', cups:'Water', swords:'Air', pentacles:'Earth'};
  const suits = countValues(draws.map(d => String(d.card.suit || '').toLowerCase()).filter(suit => elements[suit]));
  const ranks = countValues(draws.map(d => tarotCardRank(d.card.name)));
  const majors = draws.filter(d => String(d.card.arcana || '').toLowerCase().includes('major') || d.card.suit === 'major');
  const courts = draws.filter(d => ['Page','Knight','Queen','King'].includes(tarotCardRank(d.card.name)));
  const reversed = draws.filter(d => d.reversed);
  const suitText = Object.entries(suits).sort((a,b)=>b[1]-a[1])
    .map(([suit,n]) => `${n} ${suit} (${elements[suit]})`).join(', ') || 'no minor-arcana suits';
  const repeated = Object.entries(ranks).filter(([,n]) => n > 1)
    .map(([rank,n]) => `${n} ${rank}s`).join(', ');
  const missing = draws.length >= 5
    ? Object.keys(elements).filter(suit => !suits[suit]).map(suit => `${suit} (${elements[suit]})`)
    : [];
  return [
    `${draws.length} cards: ${majors.length} Major Arcana${majors.length ? ` (${majors.map(d=>d.card.name).join(', ')})` : ''}, ${draws.length-majors.length} Minor Arcana, ${courts.length} court cards${courts.length ? ` (${courts.map(d=>d.card.name).join(', ')})` : ''}.`,
    `Suits and elements: ${suitText}.`,
    repeated ? `Repeated ranks: ${repeated}.` : 'No repeated minor-arcana rank.',
    missing.length ? `Absent suits: ${missing.join(', ')}.` : '',
    `Orientation: ${draws.length-reversed.length} upright, ${reversed.length} reversed${reversed.length ? ` (${reversed.map(d=>d.card.name).join(', ')})` : ''}.`
  ].filter(Boolean);
}
function tarotSynthesis(spreadType, draws, intention, relationshipContext=null, positions=[], chartSummary=null){
  if(!draws.length) return 'No cards were drawn.';
  const pos = i => positions[i] || SPREAD_CONFIGS[spreadType]?.positions[i] || `Card ${i+1}`;
  const meaning = d => (d.reversed ? d.card.meaning_rev : d.card.meaning_up).replace(/\.$/, '');
  const label = d => `${d.card.name}${d.reversed ? ' reversed' : ''}`;
  const facts = spreadPatternFacts(draws);
  if(draws.length === 1){
    const d = draws[0];
    return [
      `The thread of this reading is ${label(d)} in ${pos(0)}: ${meaning(d).toLowerCase()}. ${d.card.desc || ''} Read that as the day's instruction, not a verdict${intention ? ', and apply it directly to the intention you named' : ''}.`,
      `${facts.join(' ')}${chartSummarySentence(chartSummary)} ${d.reversed ? 'Because the card is reversed, begin by removing the block or excess it names before pushing for movement.' : 'Because it is upright, use the energy that is already available rather than waiting for a cleaner sign.'}`,
      `Practice: choose one small, observable action that expresses ${meaning(d).toLowerCase()}, and do it before the day closes.`
    ].join('\n\n');
  }
  const transitions = ['That sets the ground for', 'Against that,', 'The next turn is', 'This is complicated by', 'What carries it forward is', 'In response,', 'The pressure then moves to', 'That leaves', 'Finally,'];
  const clauses = draws.map((d,i) => i === 0
    ? `The reading opens in ${pos(i)} with ${label(d)}, bringing ${meaning(d).toLowerCase()}`
    : `${transitions[Math.min(i-1, transitions.length-1)]} ${pos(i)}, where ${label(d)} brings ${meaning(d).toLowerCase()}`);
  const story = [];
  for(let i=0; i<clauses.length; i+=3) story.push(clauses.slice(i,i+3).join('. ') + '.');
  const reversed = draws.map((d,i)=>d.reversed ? `${label(d)} in ${pos(i)}` : '').filter(Boolean);
  const upright = draws.map((d,i)=>!d.reversed ? `${label(d)} in ${pos(i)}` : '').filter(Boolean);
  const tension = reversed.length && upright.length
    ? `The tension is between what is blocked or turned inward — ${reversed.join('; ')} — and what can still move — ${upright.join('; ')}. The upright cards do not cancel the reversals; they show where movement is possible once the blocked point is named.`
    : reversed.length
      ? 'Every card is reversed, so this is a clearing and reorientation first, not a spread to force into immediate advance.'
      : 'Every card is upright, so the work is less about unblocking the path than about choosing the order and cost of the moves already available.';
  const adviceIndex = positions.findIndex(name => /best course|what helps|attitude|answer/i.test(name || ''));
  const closingIndex = draws.length - 1;
  const actionIndex = adviceIndex >= 0 ? adviceIndex : closingIndex;
  const yesNo = spreadType === 'yesno'
    ? `Taken together, the answer leans ${reversed.length >= 3 ? 'no, or not yet' : 'yes, conditionally'}; ${label(draws[closingIndex])} in ${pos(closingIndex)} is the condition to watch, not a fixed fate. `
    : '';
  const linked = relationshipContext
    ? ' The linked saved readings are background context for the people involved, not proof that either person must act a certain way.'
    : '';
  return [
    `${intention ? 'Read against your stated intention, this' : 'This'} spread is one movement, not a row of separate definitions: ${label(draws[0])} in ${pos(0)} leads, through the cards between, to ${label(draws[closingIndex])} in ${pos(closingIndex)}.`,
    ...story,
    `The pattern underneath matters too. ${facts.join(' ')} Let the repeated or dominant element carry more weight than an isolated keyword, and notice what the Major Arcana make larger than a passing mood.${linked}${chartSummarySentence(chartSummary)}`,
    tension,
    `${yesNo}The practical takeaway sits with ${label(draws[actionIndex])} in ${pos(actionIndex)}: work with ${meaning(draws[actionIndex]).toLowerCase()} in one concrete step, then judge the outcome by what actually changes.`
  ].join('\n\n');
}
async function enhanceTarotReading(reading){
  $('#readingText').insertAdjacentHTML('beforeend', '<p class="meta-copy" id="aiReadingStatus">Consulting the deeper thread...</p>');
  reading.baseInterpretation = reading.interpretation;
  const text = await requestAIText(tarotPayload(reading));
  $('#aiReadingStatus')?.remove();
  if(APP.currentReading !== reading) return; // a newer draw owns the panel now
  if(!text){
    $('#readingText').insertAdjacentHTML('beforeend', '<p class="meta-copy">The deeper AI reading is unavailable right now; the integrated reading above is complete on its own.</p>');
    return;
  }
  reading.aiText = text;
  reading.interpretation = `${reading.baseInterpretation}<div class="ai-reading"><p><strong>Deeper reading:</strong></p>${paragraphsToHtml(text)}</div>`;
  $('#readingText').innerHTML = reading.interpretation;
  saveJSON(STORAGE_KEYS.readings, APP.readings);
  renderHistory();
}

function structuredDraws(draws){ return draws.map(d => ({card:d.card.name, reversed:Boolean(d.reversed)})); }
function tarotPayload(reading, deeper=false){
  const when = reading.createdAt ? new Date(reading.createdAt) : new Date();
  const context = { season: seasonForDate(when)[1] };
  try {
    const sky = AstrologyEngine.getPlanetSet(when);
    context.moonPhase = AstrologyEngine.moonPhase(when).name;
    context.sunSign = sky.find(x=>x.name==='Sun').sign;
    context.moonSign = sky.find(x=>x.name==='Moon').sign;
  } catch(e) { /* cards still stand on their own */ }
  const linked = reading.relationshipContext
    ? [reading.relationshipContext.first, reading.relationshipContext.second].filter(Boolean)
        .filter(item => SPREAD_CONFIGS[item.spreadType])
        .map(item => ({spreadType:item.spreadType, publicId:readingIdentifier(item), intention:String(item.intention||'').slice(0,300), draws:structuredDraws(item.draws)}))
    : [];
  return {
    kind:'tarot', deeper:Boolean(deeper),
    spreadType: reading.spreadType === 'fan' ? 'fan' : reading.spreadType,
    publicId: readingIdentifier(reading), createdAt: reading.createdAt,
    intention: String(reading.intention || '').slice(0,500),
    draws: structuredDraws(reading.draws), linked, context,
    // Snapshot taken at draw time, so flipping the toggle later does not
    // quietly rewrite what a saved reading was based on. A deeper pass
    // re-checks the toggle: off means no chart, even for an older reading.
    chart: chartSummaryEnabled() ? (reading.chartSummary ?? chartSummaryPayload()) : null
  };
}
async function requestAIText(payload){
  try {
    const res = await fetch('/api/ai-reading', {
      method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)
    });
    if(!res.ok) throw new Error('AI request failed');
    const data = await res.json();
    return data.content?.[0]?.text || '';
  } catch(e) { console.warn('AI reading unavailable', e); return ''; }
}
async function regenerateDeeperReading(){
  const reading = APP.currentReading;
  const btn = $('#deeperReadingBtn');
  if(!reading || btn?.disabled) return;
  if(btn){ btn.disabled = true; btn.textContent = 'Reading deeper...'; }
  const text = await requestAIText(tarotPayload(reading, true));
  if(btn){ btn.disabled = false; btn.textContent = 'Regenerate Deeper Reading'; }
  if(APP.currentReading !== reading) return;
  if(!text){ $('#readingText').insertAdjacentHTML('beforeend','<p class="meta-copy">The deeper AI reading is unavailable right now.</p>'); return; }
  reading.aiText = text;
  reading.interpretation = `${reading.baseInterpretation || reading.interpretation}<div class="ai-reading"><p><strong>Deeper reading:</strong></p>${paragraphsToHtml(text)}</div>`;
  $('#readingText').innerHTML = reading.interpretation;
  saveJSON(STORAGE_KEYS.readings, APP.readings); renderHistory();
}
async function copyReading(){
  const text = $('#readingText')?.innerText?.trim();
  if(!text) return;
  try { await navigator.clipboard.writeText(text); $('#copyReadingBtn').textContent = 'Copied'; setTimeout(()=>{ $('#copyReadingBtn').textContent='Copy Reading'; }, 2000); }
  catch(e) { alert('Copy was blocked by the browser. Select the reading text and copy it manually.'); }
}
function clearHistory(){
  if(!confirm('Clear all saved readings from this browser?')) return;
  APP.readings = []; saveJSON(STORAGE_KEYS.readings, APP.readings); renderHistory();
}

function paragraphsToHtml(text){
  return text.split(/\n{2,}/).map(p => `<p>${escapeHtml(p.trim())}</p>`).join('');
}

function bindRenderedCards(root, deck){
  $$('.tarot-card-inner', root).forEach((el, idx) => {
    const open = () => openCardModal(deck[idx].card);
    el.addEventListener('click', open);
    el.addEventListener('keydown', e => { if(e.key==='Enter' || e.key===' ') { e.preventDefault(); open(); } });
  });
}

function buildInitialFan(){
  const deck = shuffle(APP.tarotDeck).slice(0, Math.min(APP.tarotDeck.length || 78, 78));
  const wrap = $('#fanWrapper');
  wrap.innerHTML = '';
  const availW = Math.min(window.innerWidth - 48, wrap.parentElement?.clientWidth || window.innerWidth - 48, 800);
  const isMobile = window.matchMedia('(max-width: 720px)').matches;
  const cardW = isMobile ? 54 : 70;
  const n = deck.length;
  const spreadW = Math.max(120, Math.min(availW - cardW - 16, (n - 1) * 17));
  const angleSpan = Math.min(110, 36 + spreadW / 14);
  deck.forEach((card, i) => {
    const t = n > 1 ? i / (n - 1) : 0.5;
    const x = (t - 0.5) * spreadW;
    const angle = (t - 0.5) * angleSpan;
    const lift = Math.sin(t * Math.PI) * (isMobile ? 22 : 30);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fan-card';
    btn.style.width = cardW + 'px';
    btn.style.left = `calc(50% - ${cardW / 2}px + ${x}px)`;
    btn.style.bottom = `${(isMobile ? 30 : 6) + lift}px`;
    btn.style.transform = `rotate(${angle}deg)`;
    btn.setAttribute('aria-label', `Fan card ${i+1}`);
    btn.addEventListener('click', () => revealFanCard(card));
    wrap.appendChild(btn);
  });
  $('#fanRevealArea').innerHTML = '';
  $('#fanReadingPanel').classList.add('hidden');
  $('#printFanBtn').classList.add('hidden');
}
let __fanResizeT = null;
window.addEventListener('resize', () => {
  clearTimeout(__fanResizeT);
  __fanResizeT = setTimeout(() => {
    if ($('#fanReadingPanel').classList.contains('hidden')) buildInitialFan();
  }, 300);
});
function revealFanCard(card){
  const draw = { card, reversed: Math.random() < 0.33 };
  $('#fanRevealArea').innerHTML = buildCardMarkup(draw, 'Chosen Card');
  bindRenderedCards($('#fanRevealArea'), [draw]);
  const publicId = createReadingId();
  APP.currentReading = { id: crypto.randomUUID(), publicId, createdAt: new Date().toISOString(), spreadType: 'fan', positions: ['Chosen Card'], draws: [draw], intention: 'Intuitive fan draw', chartSummary: chartSummaryPayload(), interpretation: '' };
  APP.currentReading.interpretation = `<p><strong>Reading ID:</strong> ${escapeHtml(publicId)}</p><p><strong>${escapeHtml(card.name)}${draw.reversed?' (Reversed)':''}:</strong> ${escapeHtml(draw.reversed ? card.meaning_rev : card.meaning_up)}</p>${paragraphsToHtml(tarotSynthesis('single', [draw], 'Intuitive fan draw', null, ['Chosen Card'], APP.currentReading.chartSummary))}`;
  $('#fanReadingText').innerHTML = APP.currentReading.interpretation;
  APP.readings.unshift(APP.currentReading);
  APP.readings = APP.readings.slice(0, 25);
  saveJSON(STORAGE_KEYS.readings, APP.readings);
  renderHistory();
  enhanceFanReading(APP.currentReading);
  $('#fanReadingPanel').classList.remove('hidden');
  $('#printFanBtn').classList.remove('hidden');
}

async function enhanceFanReading(reading){
  const text = await requestAIText(tarotPayload(reading));
  if(!text || APP.currentReading !== reading) return;
  reading.aiText = text;
  reading.interpretation = `${reading.interpretation}<div class="ai-reading"><p><strong>Expanded fan message:</strong></p>${paragraphsToHtml(text)}</div>`;
  $('#fanReadingText').innerHTML = reading.interpretation;
  saveJSON(STORAGE_KEYS.readings, APP.readings);
}

function renderLibrary(){
  const q = $('#libSearch').value.trim().toLowerCase();
  let cards = APP.tarotDeck.filter(card => {
    if(APP.libFilter === 'major') return (card.arcana || '').toLowerCase().includes('major') || card.suit === 'major';
    if(APP.libFilter !== 'all') return card.suit.includes(APP.libFilter);
    return true;
  });
  if(q){ cards = cards.filter(c => [c.name,c.suit,c.meaning_up,c.meaning_rev].join(' ').toLowerCase().includes(q)); }
  $('#libGrid').innerHTML = cards.map(card => {
    const fav = isFavorite('cards', card.name);
    return `<article class="lib-card" data-card="${escapeHtml(card.name)}" role="button" tabindex="0" aria-label="Open ${escapeHtml(card.name)}">
      <button class="favorite-toggle ${fav?'active':''}" type="button" data-favorite-kind="cards" data-favorite-id="${escapeHtml(card.name)}" aria-label="Toggle favorite">★</button>
      <div class="lc-img">${safeImageUrl(card.image) ? `<img src="${escapeHtml(safeImageUrl(card.image))}" alt="${escapeHtml(card.name)}" loading="lazy" decoding="async" width="70" height="116" />` : '<span>✧</span>'}</div>
      <div class="lc-name">${escapeHtml(card.name)}</div>
      <div class="lc-suit">${escapeHtml(card.arcana || card.suit)}</div>
    </article>`;
  }).join('') || `<div class="center meta-copy" style="grid-column:1/-1;padding:30px">No cards match this search.</div>`;
  $$('#libGrid [data-card]').forEach(cardEl => bindActivatable(cardEl, e => {
    if(e.target.closest?.('.favorite-toggle')) return;
    openCardModal(APP.tarotDeck.find(c => c.name === cardEl.dataset.card));
  }));
  bindFavoriteButtons($('#libGrid'));
}

function openCardModal(card){
  $('#modalName').textContent = card.name;
  $('#modalBadges').innerHTML = `<span class="badge">${escapeHtml(card.arcana || card.suit)}</span>`;
  $('#modalDesc').textContent = card.desc || 'A tarot archetype.';
  $('#modalUpright').textContent = card.meaning_up;
  $('#modalReversed').textContent = card.meaning_rev;
  $('#modalImg').innerHTML = safeImageUrl(card.image) ? `<img src="${escapeHtml(safeImageUrl(card.image))}" alt="${escapeHtml(card.name)}" />` : `<span class="card-no-img">✧</span>`;
  openModal($('#cardModal'));
}
let __modalReturnFocus = null;
function openModal(modal){
  __modalReturnFocus = document.activeElement;
  modal.classList.add('open');
  (modal.querySelector('[data-close-modal]') || modal).focus?.();
}
function closeModals(){
  const was = $('#cardModal').classList.contains('open') || $('#refModal').classList.contains('open');
  $('#cardModal').classList.remove('open'); $('#refModal').classList.remove('open');
  if(was) __modalReturnFocus?.focus?.();
  __modalReturnFocus = null;
}
function handleModalKeys(e){
  const modal = ['#cardModal','#refModal'].map(s=>$(s)).find(m=>m?.classList.contains('open'));
  if(!modal) return;
  if(e.key === 'Escape'){ closeModals(); return; }
  if(e.key !== 'Tab') return;
  const focusable = $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', modal).filter(el=>!el.disabled);
  if(!focusable.length) return;
  const first = focusable[0], last = focusable[focusable.length-1];
  if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
  else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
}

function zodiacRange(sign){
  const ranges = {Aries:'March 21 – April 19',Taurus:'April 20 – May 20',Gemini:'May 21 – June 20',Cancer:'June 21 – July 22',Leo:'July 23 – August 22',Virgo:'August 23 – September 22',Libra:'September 23 – October 22',Scorpio:'October 23 – November 21',Sagittarius:'November 22 – December 21',Capricorn:'December 22 – January 19',Aquarius:'January 20 – February 18',Pisces:'February 19 – March 20'};
  return ranges[sign];
}
function loadHoroscope(){
  const birth = $('#birthdayInput').value;
  if(!birth) return;
  const sign = AstrologyEngine.zodiacFromDate(birth.slice(5));
  const signInfo = AstrologyEngine.signOf(signToLongitude(sign));
  $('#astroResult').classList.remove('hidden');
  $('#zodiacSymbol').textContent = signInfo.symbol;
  $('#zodiacName').textContent = sign;
  $('#zodiacDates').textContent = zodiacRange(sign);
  $('#horoscopeText').innerHTML = horoscopeText(sign, APP.horoTab);
}
function signToLongitude(sign){
  const order = AstrologyEngine.SIGNS.indexOf(sign); return order*30 + 15;
}
function dayOfYear(date=new Date()){
  return Math.floor((date - new Date(date.getFullYear(), 0, 0)) / 86400000);
}
function horoscopeAstroLine(){
  const now = new Date();
  const set = AstrologyEngine.getPlanetSet(now);
  const moon = set.find(p=>p.name==='Moon');
  const mars = set.find(p=>p.name==='Mars');
  const phase = AstrologyEngine.moonPhase(now);
  return `<p><strong>Sky note:</strong> The Moon moves through ${moon.sign} under a ${phase.name.toLowerCase()}, while Mars in ${mars.sign} colors the drive of the day.</p>`;
}
function horoscopeText(sign, tab){
  const variants = {
    daily: [
      `<p><strong>{s}</strong>, the day rewards one clean decision made early. Notice what steadies your body — follow that signal, not the loudest voice in the room.</p>`,
      `<p>Something small wants your attention today, <strong>{s}</strong>. A message, a timing window, a useful coincidence — respond before it passes.</p>`,
      `<p>Guard your energy budget today, <strong>{s}</strong>. Say the clear no early so the real yes has room later.</p>`,
      `<p><strong>{s}</strong>, today is a listening day. What you need arrives sideways — an offhand remark, a pattern you almost miss.</p>`
    ],
    weekly: [
      `<p><strong>{s}</strong>, this week is about pattern recognition. What repeats is the message; what drains you repeatedly needs a boundary.</p>`,
      `<p>Leave room for one brave act and one practical act this week, <strong>{s}</strong>. The best progress uses both.</p>`,
      `<p><strong>{s}</strong>, a conversation this week rearranges something you thought was settled. Let it.</p>`,
      `<p>This week asks <strong>{s}</strong> to finish one old thing before starting anything new. The clearing is the magic.</p>`
    ],
    monthly: [
      `<p><strong>{s}</strong>, the month asks for alignment between values and habits. Big ideas only matter if your calendar supports them.</p>`,
      `<p>Choose the commitment that keeps paying you back in clarity, time, or peace, <strong>{s}</strong> — then protect it.</p>`,
      `<p><strong>{s}</strong>, this month compounds. Small consistent moves now become obvious wins later. Skip the dramatic play.</p>`,
      `<p>A longer cycle closes for <strong>{s}</strong> this month. Name what it taught you out loud, then travel lighter.</p>`
    ]
  };
  const list = variants[tab] || variants.daily;
  const signIdx = AstrologyEngine.SIGNS.indexOf(sign);
  const tabIdx = {daily:0, weekly:1, monthly:2}[tab] || 0;
  const pick = (dayOfYear() * 31 + signIdx * 7 + tabIdx * 13) % list.length;
  return list[pick].replaceAll('{s}', sign) + horoscopeAstroLine();
}

function calculateWindowMidpoint(windowStr){
  if(!windowStr) return '';
  const cleaned = windowStr.replace(/[\u2013\u2014]/g, '-').trim();
  const parts = cleaned.split('-');
  if(parts.length !== 2) return '';
  const parsePart = (str) => {
    const m = str.trim().match(/(\d{1,2}):?(\d{2})?\s*(AM|PM)?/i);
    if(!m) return null;
    let h = parseInt(m[1], 10);
    const min = m[2] ? parseInt(m[2], 10) : 0;
    const mer = m[3] ? m[3].toUpperCase() : null;
    if(mer === 'PM' && h < 12) h += 12;
    if(mer === 'AM' && h === 12) h = 0;
    return h * 60 + min;
  };
  const start = parsePart(parts[0]);
  let end = parsePart(parts[1]);
  if(start === null || end === null) return '';
  if(end <= start) end += 24 * 60;
  const mid = Math.round((start + end) / 2) % (24 * 60);
  const midH = String(Math.floor(mid / 60)).padStart(2, '0');
  const midM = String(mid % 60).padStart(2, '0');
  return `${midH}:${midM}`;
}

function setupRisingRowDelegation(){
  const risingWrap = $('#bcRisingWrap');
  if(!risingWrap) return;

  const triggerSelect = (row) => {
    const midpoint = row.getAttribute('data-midpoint');
    if(!midpoint) return;
    const timeInput = $('#bcTime');
    if(timeInput){
      timeInput.value = midpoint;
      timeInput.dispatchEvent(new Event('input', { bubbles: true }));
      timeInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
    generateBirthChart();
  };

  risingWrap.addEventListener('click', e => {
    const row = e.target.closest('tr[data-midpoint]');
    if(!row) return;
    triggerSelect(row);
  });

  risingWrap.addEventListener('keydown', e => {
    if(e.key === 'Enter' || e.key === ' ') {
      const row = e.target.closest('tr[data-midpoint]');
      if(!row) return;
      e.preventDefault();
      triggerSelect(row);
    }
  });
}

async function generateBirthChart(){
  $('#bcError').textContent = '';
  $('#bcRisingWrap')?.classList.add('hidden');
  try {
    const dateStr = $('#bcDate').value;
    const timeStr = $('#bcTime').value;
    const city = $('#bcCity').value.trim();
    if(!timeStr){
      const rising = await AstrologyEngine.risingByTime({ dateStr, city });
      const result = await AstrologyEngine.generateChart({ dateStr, timeStr: '', city });
      result.publicId = createReadingId();
      APP.currentChart = result; updateChartSummaryToggle();
      $('#bcResult').classList.remove('hidden');
      $('#bcChartView').classList.add('hidden');
      const locNote = rising.location ? `Location matched: ${rising.location.displayName}.` : 'No city match found — times shown in your local timezone.';
      const tzNote = rising.iana ? ` Timezone: ${rising.iana}.` : '';
      $('#bcTimeNote').textContent = `Chart ID ${result.publicId}. No birth time entered — select an estimated rising window below to cast with its midpoint, or enter a time manually.${locNote}${tzNote}`;
      
      $('#bcRisingRows').innerHTML = rising.rows.map(r => {
        const midpoint = r.midpoint || calculateWindowMidpoint(r.window);
        return `<tr data-midpoint="${escapeHtml(midpoint)}" role="button" tabindex="0" style="cursor:pointer" aria-label="Select rising window ${escapeHtml(r.window)}">
          <td>${escapeHtml(r.window)}</td>
          <td><span class="planet-symbol">${r.symbol}</span>${escapeHtml(r.sign)}</td>
        </tr>`;
      }).join('');

      $('#bcRisingWrap').classList.remove('hidden');
      $('#bcAiText').innerHTML = planetsOnlyInterpretation(result.natal);
      $('#bcTransitText').innerHTML = `<p><strong>Transit note:</strong> ${escapeHtml(result.transitSummary)}</p><p><strong>Today's energy:</strong> ${escapeHtml(result.today.text)}</p>${transitAspectList(result.aspects)}`;
      const sun = result.natal.find(p=>p.name==='Sun');
      const moon = result.natal.find(p=>p.name==='Moon');
      $('#bcDominants').innerHTML = `<span class="dominant-pill">Sun ${escapeHtml(sun.sign)}</span><span class="dominant-pill">Moon ${escapeHtml(moon.sign)}</span><span class="dominant-pill">Rising unknown</span>`;
      renderPlanetTable(result);
      return;
    }
    const result = await AstrologyEngine.generateChart({ dateStr, timeStr, city });
    result.publicId = createReadingId();
    APP.currentChart = result; updateChartSummaryToggle();
    $('#bcResult').classList.remove('hidden');
    $('#bcChartView').classList.remove('hidden');
    const locNote = result.location ? `Location matched: ${result.location.displayName}.` : 'No city match found — used neutral location.';
    const tzNote = result.iana ? ` Timezone: ${result.iana} (daylight saving handled).` : '';
    $('#bcTimeNote').textContent = `Chart ID ${result.publicId}. ${locNote}${tzNote}`;
    $('#bcWheel').innerHTML = result.wheelSvg;
    $('#bcAiText').innerHTML = result.interpretation;
    $('#bcTransitText').innerHTML = `<p><strong>Transit note:</strong> ${escapeHtml(result.transitSummary)}</p><p><strong>Today's energy:</strong> ${escapeHtml(result.today.text)}</p>${transitAspectList(result.aspects)}`;
    const sun = result.natal.find(p=>p.name==='Sun');
    const moon = result.natal.find(p=>p.name==='Moon');
    const rising = AstrologyEngine.signOf(result.ascLon).name;
    $('#bcDominants').innerHTML = `<span class="dominant-pill">Sun ${escapeHtml(sun.sign)}</span><span class="dominant-pill">Moon ${escapeHtml(moon.sign)}</span><span class="dominant-pill">Rising ${escapeHtml(rising)}</span>`;
    renderPlanetTable(result);
    enhanceChartReading(result);
  } catch (e) {
    console.error(e);
    $('#bcError').textContent = e.message || 'Could not generate chart. Please try again.';
  }
}
function planetsOnlyInterpretation(natal){
  const sun = natal.find(p=>p.name==='Sun');
  const moon = natal.find(p=>p.name==='Moon');
  const counts = {};
  natal.forEach(p => { const el = ({Aries:'Fire',Taurus:'Earth',Gemini:'Air',Cancer:'Water',Leo:'Fire',Virgo:'Earth',Libra:'Air',Scorpio:'Water',Sagittarius:'Fire',Capricorn:'Earth',Aquarius:'Air',Pisces:'Water'})[p.sign]; counts[el] = (counts[el]||0)+1; });
  const element = Object.entries(counts).sort((a,b)=>b[1]-a[1])[0][0];
  const elMeaning = {Fire:'initiative, passion, and visible momentum',Earth:'practicality, embodiment, and consistency',Air:'ideas, conversation, and pattern-making',Water:'intuition, sensitivity, and emotional depth'}[element];
  return `<p><strong>Sun in ${escapeHtml(sun.sign)}</strong> (${sun.degree.toFixed(1)}°) marks your core drive; <strong>Moon in ${escapeHtml(moon.sign)}</strong> (${moon.degree.toFixed(1)}°) shapes your emotional weather.</p><p>Without a birth time the rising sign and houses stay unknown — but your planetary placements lean <strong>${element}</strong>: ${elMeaning}.</p><p>Check the table above for which rising sign matches your birth time, or enter a time and cast again.</p>`;
}
function transitAspectList(aspects=[]){
  if(!aspects.length) return '';
  return `<div class="aspect-list"><strong>Active transit aspects:</strong>${aspects.slice(0,5).map(a => `<p>Transiting ${escapeHtml(a.transit)} ${escapeHtml(a.aspect.toLowerCase())} natal${escapeHtml(a.natal)} · orb ${a.orb.toFixed(1)}° ·${escapeHtml(a.tone)}</p>`).join('')}</div>`;
}
function renderPlanetTable(result){
  const rows = result.natal.map(natal => {
    const transit = result.transits.find(t => t.name === natal.name);
    return `<tr><td><span class="planet-symbol">${natal.symbol}</span>${natal.name}</td><td>${natal.sign} ${natal.degree.toFixed(1)}°</td><td>${transit.sign} ${transit.degree.toFixed(1)}°</td></tr>`;
  }).join('');
  $('#bcPlanetTable').innerHTML = `<thead><tr><th>Planet</th><th>Natal</th><th>Transit</th></tr></thead><tbody>${rows}</tbody>`;
}

async function enhanceChartReading(result){
  const placements = list => list.map(x => ({name:x.name, sign:x.sign, degree:Math.round(x.degree*10)/10}));
  const text = await requestAIText({
    kind:'chart', publicId: result.publicId,
    ascendant: AstrologyEngine.signOf(result.ascLon).name,
    midheaven: AstrologyEngine.signOf(result.mcLon).name,
    natal: placements(result.natal), transits: placements(result.transits),
    aspects: (result.aspects || []).slice(0,8).map(x => ({transit:x.transit, aspect:x.aspect, natal:x.natal, orb:Math.round(x.orb*10)/10}))
  });
  if(!text) return;
  $('#bcAiText').innerHTML = `${result.interpretation}<div class="ai-reading"><p><strong>Unique chart reading:</strong></p>${paragraphsToHtml(text)}</div>`;
}

function renderReference(){
  const content = $('#refContent');
  const q = $('#refSearch').value.trim().toLowerCase();
  APP.currentRefItems = [];
  if(APP.refTab === 'deities'){
    const groups = APP.data.reference.deities;
    const sections = Object.entries(groups).map(([group, entries]) => {
      const filtered = entries.filter(entry => [entry.name, entry.domain, group].join(' ').toLowerCase().includes(q));
      APP.currentRefItems.push(...filtered.map(item => ({...item, __group: group, __kind: 'deities'})));
      if(!filtered.length) return '';
      return `<section class="card-panel"><h3 class="section-title" style="text-align:left;font-size:1rem">${escapeHtml(group)}</h3><div class="deity-grid">${filtered.map(item => referenceCard(item, 'deities')).join('')}</div></section>`;
    }).join('');
    content.innerHTML = sections || emptyMessage();
  } else if(APP.refTab === 'candles'){
    const candles = APP.data.reference.candles.filter(item => JSON.stringify(item).toLowerCase().includes(q));
    APP.currentRefItems = candles.map(item => ({...item, __kind: 'candles'}));
    content.innerHTML = candles.length ? `<div class="candle-grid">${candles.map(item => candleCard(item)).join('')}</div>` : emptyMessage();
  } else {
    const items = APP.data.reference[APP.refTab].filter(item => JSON.stringify(item).toLowerCase().includes(q));
    APP.currentRefItems = items.map(item => ({...item, __kind: APP.refTab}));
    content.innerHTML = items.length ? `<div class="ref-grid">${items.map(item => referenceCard(item, APP.refTab)).join('')}</div>` : emptyMessage();
  }
  bindFavoriteButtons(content);
  $$('[data-ref-open]', content).forEach(el => bindActivatable(el, e => { if(e.target.closest?.('.favorite-toggle')) return; openReferenceModal(el.dataset.refKind, el.dataset.refId); }));
}
function emptyMessage(){ return `<div class="center meta-copy" style="padding:30px">No entries match this search.</div>`; }
function candleCard(item){
  const id = item.color;
  return `<article class="candle-card" data-ref-open data-ref-kind="candles" data-ref-id="${escapeHtml(id)}" role="button" tabindex="0" aria-label="Open ${escapeHtml(id)} candle">
    <button class="favorite-toggle ${isFavorite('reference','candles:'+id)?'active':''}" type="button" data-favorite-kind="reference" data-favorite-id="candles:${escapeHtml(id)}">★</button>
    <div class="candle-swatch" style="width:36px;height:36px;border-radius:50%;margin:0 auto 10px;background:${APP.data.candleHex[item.color] || '#c9a84c'}"></div>
    <div class="candle-name">${escapeHtml(item.color)}</div>
    <div class="candle-props">${escapeHtml(item.properties)}</div>
  </article>`;
}
function referenceCard(item, kind){
  const id = item.name;
  const subtitle = kind === 'deities' ? item.domain : (item.zodiac || kind.slice(0,1).toUpperCase()+kind.slice(1,-1));
  return `<article class="ref-card" data-ref-open data-ref-kind="${escapeHtml(kind)}" data-ref-id="${escapeHtml(id)}" role="button" tabindex="0" aria-label="Open ${escapeHtml(id)}">
    <button class="favorite-toggle ${isFavorite('reference',kind+':'+id)?'active':''}" type="button" data-favorite-kind="reference" data-favorite-id="${escapeHtml(kind+':'+id)}">★</button>
    <div class="ref-card-name">${escapeHtml(item.name)}</div>
    <div class="ref-card-cat">${escapeHtml(subtitle || '')}</div>
    <div class="ref-card-props">${escapeHtml(item.properties || item.domain || '')}</div>
    <div class="ref-card-meta">
      ${item.zodiac ? `<span class="ref-meta-pill">${escapeHtml(item.zodiac)}</span>`:''}
      ${item.planet ? `<span class="ref-meta-pill">${escapeHtml(item.planet)}</span>`:''}
      ${item.element ? `<span class="ref-meta-pill">${escapeHtml(item.element)}</span>`:''}
    </div>
  </article>`;
}
function openReferenceModal(kind, id){
  let item;
  if(kind === 'candles') item = APP.data.reference.candles.find(i => i.color === id);
  else if(kind === 'deities') {
    const groups = Object.values(APP.data.reference.deities).flat();
    item = groups.find(i => i.name === id);
  } else item = APP.data.reference[kind].find(i => i.name === id);
  if(!item) return;
  $('#refModalBody').innerHTML = `
    <h2 id="refModalTitle" class="section-title" style="text-align:left;font-size:1.15rem">${escapeHtml(item.name || item.color)}</h2>
    <p class="meta-copy" style="margin-bottom:14px">${escapeHtml(kind)}</p>
    <div class="reading-text"><p>${escapeHtml(item.properties || item.domain || '')}</p></div>
    <div class="ref-card-meta" style="margin-top:18px">
      ${item.zodiac ? `<span class="ref-meta-pill">Zodiac: ${escapeHtml(item.zodiac)}</span>`:''}
      ${item.planet ? `<span class="ref-meta-pill">Planet: ${escapeHtml(item.planet)}</span>`:''}
      ${item.element ? `<span class="ref-meta-pill">Element: ${escapeHtml(item.element)}</span>`:''}
    </div>`;
  openModal($('#refModal')); }  function isFavorite(kind, id){ return Boolean(APP.favorites[kind]?.[id]); } function bindFavoriteButtons(root=document){ $$('[data-favorite-id]', root).forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const kind = btn.dataset.favoriteKind;
      const id = btn.dataset.favoriteId;
      APP.favorites[kind] = APP.favorites[kind] || {};
      if(APP.favorites[kind][id]) delete APP.favorites[kind][id]; else APP.favorites[kind][id] = { id, kind, savedAt: new Date().toISOString() };
      saveJSON(STORAGE_KEYS.favorites, APP.favorites);
      renderFavorites();
      renderLibrary();
      renderReference();
    }, {once:true});
  });
}
function renderFavorites(){
  const cards = Object.keys(APP.favorites.cards || {});
  const refs = Object.keys(APP.favorites.reference || {});
  const out = [];
  if(cards.length){
    out.push(`<section class="card-panel"><h3 class="section-title" style="text-align:left;font-size:1rem">Cards</h3><div class="favorite-grid">${cards.map(id => {
      const card = APP.tarotDeck.find(c=>c.name===id); if(!card) return '';
      return `<article class="favorite-card" data-card="${escapeHtml(card.name)}" role="button" tabindex="0" aria-label="Open ${escapeHtml(card.name)}"><div class="ref-card-name">${escapeHtml(card.name)}</div><div class="meta-copy">${escapeHtml(card.arcana || card.suit)}</div></article>`;
    }).join('')}</div></section>`);
  }
  if(refs.length){
    out.push(`<section class="card-panel"><h3 class="section-title" style="text-align:left;font-size:1rem">Reference</h3><div class="favorite-grid">${refs.map(id => {
      const [kind, rawId] = id.split(':');
      return `<article class="favorite-card"><div class="ref-card-name">${escapeHtml(rawId)}</div><div class="meta-copy">${escapeHtml(kind)}</div></article>`;
    }).join('')}</div></section>`);
  }
  $('#favoritesContent').innerHTML = out.join('') || `<div class="reading-panel"><div class="reading-text"><p>You have not saved any favorites yet.</p></div></div>`;
  $$('#favoritesContent [data-card]').forEach(el => bindActivatable(el, () => openCardModal(APP.tarotDeck.find(c=>c.name===el.dataset.card))));
}

function renderHistory(){
  $('#historyPanel').classList.toggle('hidden', !APP.readings.length);
  $('#historyList').innerHTML = APP.readings.map(item => `
    <article class="history-entry" data-reading-id="${escapeHtml(item.id)}" role="button" tabindex="0" aria-label="Open saved reading ${escapeHtml(readingIdentifier(item))}">
      <div class="history-entry-spread">${SPREAD_CONFIGS[item.spreadType]?.title || 'Reading'}</div>
      <div class="reading-id-pill">${escapeHtml(readingIdentifier(item))}</div>
      <div class="meta-copy">${new Date(item.createdAt).toLocaleString()}</div>
      <div class="ref-card-props">${escapeHtml(item.draws.map(d=>d.card.name).join(' · '))}</div>
      ${item.intention ? `<div class="meta-copy">${escapeHtml(item.intention)}</div>`:''}
    </article>`).join('');
  $$('#historyList [data-reading-id]').forEach(el => bindActivatable(el, ()=>loadSavedReading(el.dataset.readingId)));
}
function loadSavedReading(id){
  const item = APP.readings.find(r => r.id === id); if(!item) return;
  APP.currentReading = item;
  APP.currentSpread = item.spreadType;
  renderSpreadCards();
  $('#intentionInput').value = item.intention || '';
  $('#cardsArea').innerHTML = item.draws.map((draw,i)=>buildCardMarkup(draw, item.positions[i])).join('');
  bindRenderedCards($('#cardsArea'), item.draws);
  $('#readingText').innerHTML = item.interpretation;
  $('#readingPanel').classList.remove('hidden');
  $('#printReadingBtn').classList.remove('hidden');
  $('#shareReadingBtn').classList.remove('hidden');
  $('#copyReadingBtn')?.classList.remove('hidden');
  $('#deeperReadingBtn')?.classList.remove('hidden');
  showSection('draws', $('[data-section="draws"]'));
}

function shareReading(){
  if(!APP.currentReading) return;
  const r = APP.currentReading;
  // Minimal, non-HTML payload: card names and plain text only. The opening
  // browser rebuilds everything from its own bundled deck.
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify({
    v:2, spreadType:r.spreadType, publicId:readingIdentifier(r), createdAt:r.createdAt,
    intention:String(r.intention||'').slice(0,500), draws:structuredDraws(r.draws),
    aiText: r.aiText ? String(r.aiText).slice(0,6000) : ''
  }))));
  const url = `${location.origin}${location.pathname}#reading=${payload}`;
  navigator.clipboard?.writeText(url).catch(()=>{});
  alert('Share link copied. Anyone opening it will see this reading.');
}
function validatedSharedReading(raw){
  if(!raw || typeof raw !== 'object') return null;
  const spreadType = raw.spreadType === 'fan' ? 'single' : raw.spreadType;
  const cfg = SPREAD_CONFIGS[spreadType];
  if(!cfg || !Array.isArray(raw.draws) || raw.draws.length !== cfg.n) return null;
  const seen = new Set(); const draws = [];
  for(const d of raw.draws){
    // v2 sends {card:"The Sun"}; legacy links sent whole card objects.
    // Either way only the name is read — HTML, images, and meanings in a
    // link are never trusted.
    const name = typeof d?.card === 'string' ? d.card : d?.card?.name;
    const card = APP.tarotDeck.find(c => c.name === name);
    if(!card || seen.has(card.name)) return null;
    seen.add(card.name); draws.push({card, reversed: d.reversed === true});
  }
  const publicId = /^VEIL-[A-Z0-9-]{4,24}$/.test(raw.publicId || '') ? raw.publicId : createReadingId();
  const intention = String(raw.intention || '').slice(0,500);
  const reading = { id: crypto.randomUUID(), publicId, createdAt: new Date().toISOString(),
    spreadType, positions: cfg.positions, draws, intention, relationshipContext:null, chartSummary:null, interpretation:'' };
  reading.baseInterpretation = createTarotReading(spreadType, draws, cfg.positions, intention, null, publicId, null);
  reading.interpretation = reading.baseInterpretation;
  if(typeof raw.aiText === 'string' && raw.aiText.trim()){
    reading.aiText = raw.aiText.slice(0,6000);
    reading.interpretation += `<div class="ai-reading"><p><strong>Deeper reading:</strong></p>${paragraphsToHtml(reading.aiText)}</div>`;
  }
  return reading;
}
function maybeHandleSharedReading(){
  if(!location.hash.startsWith('#reading=')) return false;
  try {
    const raw = JSON.parse(decodeURIComponent(escape(atob(location.hash.replace('#reading=','')))));
    const reading = validatedSharedReading(raw);
    if(!reading) return false;
    APP.currentReading = reading;
    APP.currentSpread = reading.spreadType; renderSpreadCards();
    $('#intentionInput').value = reading.intention || '';
    $('#cardsArea').innerHTML = reading.draws.map((draw,i)=>buildCardMarkup(draw, reading.positions[i])).join('');
    bindRenderedCards($('#cardsArea'), reading.draws);
    $('#readingText').innerHTML = reading.interpretation;
    $('#readingPanel').classList.remove('hidden');
    ['#printReadingBtn','#shareReadingBtn','#copyReadingBtn','#deeperReadingBtn'].forEach(s=>$(s)?.classList.remove('hidden'));
    showSection('draws', $('[data-section="draws"]'), false);
    return true;
  } catch(e) { console.warn('Bad share hash', e); return false; }
}

function initMoonWidget(){
  const phase = AstrologyEngine.moonPhase(new Date());
  $('#moonSymbol').textContent = phase.symbol;
  $('#moonName').textContent = phase.name;
  $('#moonDesc').textContent = `Lunar age: ${phase.age.toFixed(1)} days · ${phase.timezone}`;
}
function initTodayEnergy(){
  const energy = AstrologyEngine.todayEnergy(AstrologyEngine.getPlanetSet(new Date()));
  $('#todayEnergyText').innerHTML = `<p><strong>${escapeHtml(energy.title)}</strong></p><p>${escapeHtml(energy.text)}</p><p class="install-note">Save this app to your home screen for a more app-like experience and offline access to your saved readings and favorites.</p>`;
}

const SEASON_THEME_VALUES = ['auto','imbolc','ostara','beltane','litha','lughnasadh','mabon','samhain','yule'];
function initSeasonTheme(){
  const select = $('#themeMode');
  const raw = localStorage.getItem(STORAGE_KEYS.theme);
  const saved = SEASON_THEME_VALUES.includes(raw) ? raw : 'auto';
  if(select){
    select.value = saved;
    select.addEventListener('change', e => applySeasonTheme(e.target.value));
  }
  applySeasonTheme(saved);
}
function seasonBoundaries(year){
  // Fixed festivals at the visitor's local midnight; Ostara, Litha, Mabon,
  // and Yule at the actual computed equinox/solstice instant
  // (AstrologyEngine.seasonInstants), so the theme turns when the sky does,
  // in whatever timezone the visitor is in.
  const sky = AstrologyEngine.seasonInstants(year);
  return [
    [new Date(year,1,1), 'imbolc','Imbolc'],
    [sky.marchEquinox, 'ostara','Ostara'],
    [new Date(year,4,1), 'beltane','Beltane'],
    [sky.juneSolstice, 'litha','Litha'],
    [new Date(year,7,1), 'lughnasadh','Lughnasadh'],
    [sky.septemberEquinox, 'mabon','Mabon'],
    [new Date(year,9,31), 'samhain','Samhain'],
    [sky.decemberSolstice, 'yule','Yule']
  ].sort((x,y)=>x[0]-y[0]);
}
function seasonForDate(date){
  const list = [...seasonBoundaries(date.getFullYear()-1), ...seasonBoundaries(date.getFullYear())];
  let current = ['yule','Yule'];
  for(const [at, key, label] of list) if(date >= at) current = [key, label];
  return current;
}
function nextSeasonBoundary(date){
  const list = [...seasonBoundaries(date.getFullYear()), ...seasonBoundaries(date.getFullYear()+1)];
  return list.find(([at]) => at > date)?.[0] || new Date(date.getTime()+86400000);
}
function renderSeasonReference(){
  const el = $('#seasonReference'); if(!el) return;
  const year = new Date().getFullYear();
  const sky = AstrologyEngine.seasonInstants(year);
  const fmt = d => d.toLocaleString('en-US',{month:'long',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  el.innerHTML = `<p><strong>${year} turning points, computed on this device:</strong></p>
    <p>Ostara · March equinox: ${escapeHtml(fmt(sky.marchEquinox))}<br>
    Litha · June solstice: ${escapeHtml(fmt(sky.juneSolstice))}<br>
    Mabon · September equinox: ${escapeHtml(fmt(sky.septemberEquinox))}<br>
    Yule · December solstice: ${escapeHtml(fmt(sky.decemberSolstice))}</p>
    <p class="meta-copy">From the Sun's apparent longitude, accurate to roughly ten minutes. Imbolc, Beltane, Lughnasadh, and Samhain keep their fixed festival dates. The Auto theme turns at these instants.</p>`;
}
function applySeasonTheme(value, now=new Date()){
  const mode = SEASON_THEME_VALUES.includes(value) ? value : 'auto';
  localStorage.setItem(STORAGE_KEYS.theme, mode);
  const select = $('#themeMode');
  if(select && select.value !== mode) select.value = mode;
  document.body.classList.remove(...SEASON_THEME_VALUES.slice(1).map(season => `season-${season}`));
  const [season, label] = mode === 'auto' ? seasonForDate(now) : [mode, mode.charAt(0).toUpperCase()+mode.slice(1)];
  document.body.classList.add(`season-${season}`);
  const banner = $('#seasonBanner');
  if(banner){ banner.textContent = `✧ ${label} Season ✧`; banner.classList.remove('hidden'); }
  clearTimeout(globalThis.__veilSeasonTimer);
  if(mode === 'auto'){
    // Wake at the next real boundary (or within a day, whichever is
    // sooner), so a page left open crosses an equinox without a reload.
    const delay = Math.min(nextSeasonBoundary(now) - now + 1000, 86400000);
    globalThis.__veilSeasonTimer = setTimeout(() => applySeasonTheme('auto'), Math.max(1000, delay));
  }
  return season;
}
function forgeSigil(){
  const input = $('#sigilInput').value.trim();
  if(!input) return;
  const letters = [...new Set(input.toUpperCase().replace(/[^A-Z]/g,'').replace(/[AEIOU]/g,''))].join('') || 'SIGIL';
  $('#sigilLetters').textContent = letters;
  const canvas = $('#sigilCanvas');
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = '#130d1e';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  const gold = getComputedStyle(document.documentElement).getPropertyValue('--gold').trim() || '#c9a84c';
  ctx.strokeStyle = gold;
  ctx.fillStyle = gold;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.translate(canvas.width/2, canvas.height/2);
  const style = $('#sigilStyle').value;
  const chars = letters.split('');
  if(style === 'geometric'){
    const radius = 150;
    ctx.beginPath();
    chars.forEach((ch,i) => {
      const angle = (Math.PI*2/chars.length)*i - Math.PI/2;
      const r = radius - ((ch.charCodeAt(0)%5)*12);
      const x = Math.cos(angle)*r, y = Math.sin(angle)*r;
      if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath(); ctx.arc(0,0,175,0,Math.PI*2); ctx.stroke();
  } else {
    ctx.beginPath();
    chars.forEach((ch,i)=>{
      const code = ch.charCodeAt(0);
      const angle = ((code*13)%360) * Math.PI / 180 - Math.PI/2;
      const r = 55 + (code % 110);
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
      if(style === 'rune'){
        ctx.moveTo(x,y);
        ctx.lineTo(x*0.45, y*1.1);
      }
    });
    ctx.stroke();
    ctx.beginPath(); ctx.arc(0,0,175,0,Math.PI*2); ctx.stroke();
    if(style === 'chaos'){
      ctx.beginPath();
      for(let i=0;i<chars.length;i++){
        const a = (Math.PI*2/chars.length)*i;
        ctx.moveTo(0,0);
        ctx.lineTo(Math.cos(a)*190, Math.sin(a)*190);
      }
      ctx.globalAlpha = 0.35;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  ctx.setTransform(1,0,0,1,0,0);
  $('#sigilResult').classList.remove('hidden');
}
function downloadSigil(){
  const link = document.createElement('a');
  link.href = $('#sigilCanvas').toDataURL('image/png');
  link.download = 'the-veil-sigil.png';
  link.click();
}

function grimoireShell(title, subtitle, bodyContent){
  const baseHref = location.href.split('#')[0];
  return `<!DOCTYPE html><html><head><title>${escapeHtml(title)}</title><base href="${escapeHtml(baseHref)}" /><meta name="viewport" content="width=device-width, initial-scale=1" /><link rel="icon" type="image/svg+xml" href="./assets/favicon.svg" /><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Cinzel+Decorative:wght@400;700&family=Cinzel:wght@400;600&family=EB+Garamond:ital,wght@0,400;0,500;1,400&display=swap" rel="stylesheet"><style>
body{background:#f8f4ec;color:#1b1720;font-family:'EB Garamond',serif;padding:24px}
.no-print{margin:0 auto 18px;max-width:980px;display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.btn{padding:10px 16px;background:#fff;color:#1b1720;border:1px solid #7a6228;border-radius:6px;cursor:pointer}
.btn.active{background:#130d1e;color:#e8c97e;border-color:#c9a84c}
.wrap{max-width:980px;margin:0 auto;background:#fffdf8;border:1px solid #d4c39a;padding:26px;box-shadow:0 10px 30px rgba(20,12,8,.08)}
.grimoire-header{text-align:center;border-bottom:2px double #7a6228;padding-bottom:16px;margin-bottom:24px}
.g-title{font-family:'Cinzel Decorative',serif;font-size:24pt;color:#2a2031;letter-spacing:.1em}
.g-subtitle{font-family:'Cinzel',serif;font-size:9pt;letter-spacing:.3em;color:#7a6228;text-transform:uppercase;margin-top:4px}
.g-date{font-size:10pt;color:#5f5662;font-style:italic;margin-top:6px}
.grimoire-reading-title{font-family:'Cinzel',serif;font-size:9pt;letter-spacing:.2em;color:#7a6228;text-transform:uppercase;text-align:center;margin:18px 0 12px}
.grimoire-reading-text{font-size:11pt;line-height:1.8;color:#1b1720}.grimoire-reading-text p{margin-bottom:.8em}
.grimoire-cards{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-bottom:24px}.grimoire-card-item{text-align:center;width:110px}
.g-position{font-family:'Cinzel',serif;font-size:6.5pt;letter-spacing:.15em;color:#7a6228;text-transform:uppercase;margin-bottom:5px}
.g-card-box{border:1px solid #7a6228;background:#fff8e8;border-radius:6px;padding:8px 6px;margin-bottom:6px;min-height:54px}
.g-card-name{font-family:'Cinzel',serif;font-size:7pt;color:#2a2031;line-height:1.4}.g-card-orient{font-size:6pt;color:#7c2035;font-style:italic;margin-top:2px}
.grimoire-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.grimoire-panel{border:1px solid #d4c39a;background:#fff8e8;padding:12px;border-radius:6px}
.grimoire-footer{text-align:center;margin-top:28px;padding-top:12px;border-top:1px solid #7a6228;font-family:'Cinzel',serif;font-size:7pt;letter-spacing:.2em;color:#7a6228;text-transform:uppercase}
.grimoire-wheel{display:flex;justify-content:center;margin:16px 0}.grimoire-wheel svg{width:min(340px,80vw)!important;height:min(340px,80vw)!important}
.legend{display:flex;justify-content:center;gap:20px;margin:10px 0 14px;font-family:'Cinzel',serif;font-size:8pt;color:#1b1720}.dot{width:10px;height:10px;border-radius:50%;display:inline-block;margin-right:6px;border:1px solid #555}.dot.natal{background:#c9a84c}.dot.transit{background:#4ebec8}
body.print-color{background:#0d0a12;color:#f5ede0}.print-color .wrap{background:#130d1e;border-color:#c9a84c}.print-color .g-title,.print-color .g-card-name{color:#e8c97e}.print-color .grimoire-reading-text,.print-color .legend{color:#f5ede0}.print-color .grimoire-panel,.print-color .g-card-box{background:#1a1226;border-color:#c9a84c}
@media print{.no-print{display:none}body{padding:0;background:#fff!important;color:#111!important}.wrap{box-shadow:none;border-color:#777}.print-color{background:#0d0a12!important;color:#f5ede0!important}.print-color .wrap{background:#130d1e!important;color:#f5ede0!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body class="print-ink"><div class="no-print"><button class="btn" id="printBtn">Print / Save PDF</button><button class="btn active" id="inkBtn">Ink-friendly</button><button class="btn" id="colorBtn">Full color</button><button class="btn" id="closePrintBtn">Close</button></div><div class="wrap"><div class="grimoire-header"><div class="g-title">The Veil</div><div class="g-subtitle">${escapeHtml(title)}</div><div class="g-date">${escapeHtml(subtitle)}</div></div>${bodyContent}<div class="grimoire-footer">The Veil · Tarot & Astrology · For personal reflection only</div></div></body></html>`;
}

function libraryPrintBody(){
  const cards = APP.tarotDeck.map(card => `<div class="grimoire-panel"><div class="ref-card-name" style="font-family:'Cinzel',serif;color:#e8c97e">${escapeHtml(card.name)}</div><div style="font-size:8pt;color:rgba(245,237,224,.55);font-style:italic;margin:4px 0 8px">${escapeHtml(card.arcana || card.suit)}</div><div style="font-size:9pt;line-height:1.55">${escapeHtml(card.meaning_up)}</div></div>`).join('');
  return `<div class="grimoire-reading-title">Card Library</div><div class="grimoire-grid">${cards}</div>`;
}
function astrologyPrintBody(){
  const sign = $('#zodiacName').textContent || 'Astrology Report';
  const dates = $('#zodiacDates').textContent || '';
  const symbol = $('#zodiacSymbol').textContent || '';
  const activeTab = document.querySelector('[data-horo-tab].active')?.dataset.horoTab || 'daily';
  return `
    <div class="grimoire-reading-title">Today's Energy</div>
    <div class="grimoire-panel"><div class="grimoire-reading-text">${$('#todayEnergyText').innerHTML || '<p>No energy report loaded.</p>'}</div></div>
    <div class="grimoire-reading-title">${escapeHtml(sign)} ${escapeHtml(symbol)}</div>
    <div class="grimoire-panel">
      <div style="font-family:'Cinzel',serif;color:#e8c97e;font-size:12pt;letter-spacing:.08em;margin-bottom:4px">${escapeHtml(sign)}</div>
      <div style="font-size:8.5pt;color:rgba(245,237,224,.55);font-style:italic;margin-bottom:10px">${escapeHtml(dates)} · ${escapeHtml(activeTab.charAt(0).toUpperCase()+activeTab.slice(1))} guidance</div>
      <div class="grimoire-reading-text">${$('#horoscopeText').innerHTML || '<p>No astrology report loaded.</p>'}</div>
    </div>`;
}
function readingPrintBody(){
  if(!APP.currentReading) return `<div class="grimoire-reading-text"><p>No reading loaded.</p></div>`;
  const cardsHtml = APP.currentReading.draws.map((d,i) => `<div class="grimoire-card-item"><div class="g-position">${escapeHtml(APP.currentReading.positions[i] || '')}</div><div class="g-card-box"><div class="g-card-name">${escapeHtml(d.card.name)}</div>${d.reversed?'<div class="g-card-orient">Reversed</div>':''}</div></div>`).join('');
  return `<div class="grimoire-reading-title">${escapeHtml(SPREAD_CONFIGS[APP.currentReading.spreadType]?.title || 'Reading')} · ${escapeHtml(readingIdentifier(APP.currentReading))}</div><div class="grimoire-cards">${cardsHtml}</div><div class="grimoire-reading-title">The Reading</div><div class="grimoire-reading-text">${$('#readingText').innerHTML || ''}</div>`;
}
function fanPrintBody(){
  return `<div class="grimoire-reading-title">Fan Draw</div><div class="grimoire-reading-text">${$('#fanRevealArea').innerHTML || ''}${$('#fanReadingText').innerHTML || ''}</div>`;
}
function chartPrintBody(){
  return `<div class="grimoire-reading-title">Birth Chart</div><div class="legend"><span><span class="dot natal"></span>Natal</span><span><span class="dot transit"></span>Today's Transits</span></div><div class="grimoire-wheel">${$('#bcWheel').innerHTML || ''}</div><div class="grimoire-reading-text">${$('#bcAiText').innerHTML || ''}${$('#bcTransitText').innerHTML || ''}</div><div style="margin-top:16px">${$('#bcPlanetsView').innerHTML || ''}</div>`;
}
function referencePrintBody(){
  const title = APP.refTab.charAt(0).toUpperCase()+APP.refTab.slice(1);
  if(!APP.currentRefItems?.length) return `<div class="grimoire-reading-title">${escapeHtml(title)}</div><div class="grimoire-reading-text"><p>No entries available to print.</p></div>`;
  return `<div class="grimoire-reading-title">${escapeHtml(title)}</div><div class="grimoire-grid">${APP.currentRefItems.map(item => {
    const itemTitle = item.name || item.color || '';
    const meta = item.__group || item.zodiac || item.planet || item.element || item.intent || item.category || item.pantheon || '';
    const body = item.properties || item.description || item.domain || item.uses || '';
    return `<div class="grimoire-panel"><div style="font-family:'Cinzel',serif;color:#e8c97e">${escapeHtml(itemTitle)}</div><div style="font-size:8pt;color:rgba(245,237,224,.55);font-style:italic;margin:4px 0 8px">${escapeHtml(meta)}</div><div style="font-size:9pt;line-height:1.55">${escapeHtml(body)}</div></div>`;
  }).join('')}</div>`;
}
function sigilPrintBody(){
  return `<div class="grimoire-reading-title">Sigil Forge</div><div class="grimoire-reading-text" style="text-align:center"><div style="margin-bottom:16px">${escapeHtml($('#sigilLetters').textContent || '')}</div><img src="${$('#sigilCanvas').toDataURL('image/png')}" style="max-width:420px;width:100%;background:#130d1e;border:1px solid rgba(201,168,76,.25)" /></div>`;
}
function favoritesPrintBody(){
  const cards = Object.keys(APP.favorites.cards || {});
  const refs = Object.keys(APP.favorites.reference || {});
  if(!cards.length && !refs.length){
    return `<div class="grimoire-reading-title">Favorites</div><div class="grimoire-reading-text"><p>You have not saved any favorites yet.</p></div>`;
  }
  const cardPanels = cards.map(id => {
    const card = APP.tarotDeck.find(c => c.name === id);
    if(!card) return '';
    return `<div class="grimoire-panel"><div style="font-family:'Cinzel',serif;color:#e8c97e">${escapeHtml(card.name)}</div><div style="font-size:8pt;color:rgba(245,237,224,.55);font-style:italic;margin:4px 0 8px">${escapeHtml(card.arcana || card.suit || 'Tarot')}</div><div style="font-size:9pt;line-height:1.55">${escapeHtml(card.meaning_up || '')}</div></div>`;
  }).join('');
  const refPanels = refs.map(id => {
    const [kind, rawId] = id.split(':');
    let item = null, meta = kind;
    if(kind === 'candles') item = APP.data.reference.candles.find(i => i.color === rawId);
    else if(kind === 'deities') {
      for(const [group, entries] of Object.entries(APP.data.reference.deities)){
        const match = entries.find(i => i.name === rawId);
        if(match){ item = match; meta = group; break; }
      }
    } else if(APP.data.reference[kind]) item = APP.data.reference[kind].find(i => i.name === rawId);
    return `<div class="grimoire-panel"><div style="font-family:'Cinzel',serif;color:#e8c97e">${escapeHtml(item?.name || item?.color || rawId)}</div><div style="font-size:8pt;color:rgba(245,237,224,.55);font-style:italic;margin:4px 0 8px">${escapeHtml(meta)}</div><div style="font-size:9pt;line-height:1.55">${escapeHtml(item?.properties || item?.domain || '')}</div></div>`;
  }).join('');
  return `
    <div class="grimoire-reading-title">Favorite Cards</div>
    <div class="grimoire-grid">${cardPanels || '<div class="grimoire-panel">No favorite cards saved.</div>'}</div>
    <div class="grimoire-reading-title">Favorite References</div>
    <div class="grimoire-grid">${refPanels || '<div class="grimoire-panel">No favorite references saved.</div>'}</div>`;
}
function printSection(sectionId, title){
  const dateStr = new Date().toLocaleDateString('en-US',{weekday:'long',year:'numeric',month:'long',day:'numeric'});
  let body = '';
  if(sectionId === 'draws') body = readingPrintBody();
  else if(sectionId === 'library') body = libraryPrintBody();
  else if(sectionId === 'astrology') body = astrologyPrintBody();
  else if(sectionId === 'birthchart') body = chartPrintBody();
  else if(sectionId === 'reference') body = referencePrintBody();
  else if(sectionId === 'sigilResult') body = sigilPrintBody();
  else if(sectionId === 'favorites') body = favoritesPrintBody();
  else if(sectionId === 'fan') body = fanPrintBody();
  else body = `<div class="grimoire-reading-text">${document.getElementById(sectionId)?.innerHTML || ''}</div>`;
  const w = window.open('', '_blank');
  w.document.write(grimoireShell(title, dateStr, body));
  w.document.close();
  const d = w.document;
  d.getElementById('printBtn')?.addEventListener('click', () => w.print());
  d.getElementById('closePrintBtn')?.addEventListener('click', () => w.close());
  d.getElementById('inkBtn')?.addEventListener('click', e => { d.body.className='print-ink'; e.target.classList.add('active'); d.getElementById('colorBtn')?.classList.remove('active'); });
  d.getElementById('colorBtn')?.addEventListener('click', e => { d.body.className='print-color'; e.target.classList.add('active'); d.getElementById('inkBtn')?.classList.remove('active'); });
}

function installApp(){ if(APP.deferredPrompt){ APP.deferredPrompt.prompt(); APP.deferredPrompt = null; $('#installBtn').classList.add('hidden'); } }
function registerServiceWorker(){ if('serviceWorker' in navigator){ navigator.serviceWorker.register('./sw.js').catch(()=>{}); } }

document.addEventListener('DOMContentLoaded', init);
