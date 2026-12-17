// The Decan Ledger. Storage keys keep their original "veil." names on
// purpose: renaming them would orphan every saved reading and journal.
// Old VEIL- reading IDs stay valid everywhere; new readings get LEDGER-.
const STORAGE_KEYS = {
  readings: 'veil.readings',
  favorites: 'veil.favorites',
  theme: 'veil.theme',
  sharedReading: 'veil.sharedReading',
  printMode: 'veil.printMode'
};
const SPREAD_CONFIGS = {
  single: { icon:'1', title:'Daily Card', n:1, positions:['Your card for today'], desc:'1 card · Daily guidance' },
  three: { icon:'3', title:'Three Card', n:3, positions:['Past','Present','Future'], desc:'3 cards · Past · Present · Future' },
  celtic: { icon:'10', title:'Celtic Cross', n:10, positions:['The Present','The Challenge','The Foundation','The Past','Possible Outcome','Near Future','Your Attitude','External Influences','Hopes and Fears','Final Outcome'], desc:'10 cards · Full reading' },
  horseshoe: { icon:'7', title:'Horseshoe', n:7, positions:['Past Influences','Present Situation','Hidden Influences','Obstacles','External Influences','Best Course','Most Likely Outcome'], desc:'7 cards · Life overview' },
  relationship: { icon:'6', title:'Relationship', n:6, positions:['You','Your Partner','The Connection','Strengths','Challenges','Potential'], desc:'6 cards · Partnership' },
  yesno: { icon:'5', title:'Yes / No', n:5, positions:['The Situation','What Helps','What Hinders','Hidden Factor','Answer'], desc:'5 cards · Quick answer' },
  situation: { icon:'3', title:'Situation', n:3, positions:['Situation', 'Obstacle', 'Advice'], desc:'3 cards · Situation · Obstacle · Advice' },
  'two-paths': { icon:'6', title:'Two Paths', n:6, positions:['Where you stand', 'Path A', 'Likely result of Path A', 'Path B', 'Likely result of Path B', 'What decides it'], desc:'6 cards · A choice, both sides' },
  work: { icon:'5', title:'Work', n:5, positions:['Your role', 'Strength', 'Friction', 'Support', 'Next step'], desc:'5 cards · Role · Friction · Support' },
  self: { icon:'4', title:'Self', n:4, positions:['What I show', 'What I hide', 'What I need', 'What helps'], desc:'4 cards · Shown · Hidden · Needed' },
  'moon-cycle': { icon:'4', title:'Moon Cycle', n:4, positions:['Beginning', 'Growing', 'Full light', 'Release'], desc:'4 cards · One lunar turn' },
  'shadow-work': { icon:'4', title:'Shadow Work', n:4, positions:['Light', 'Shadow', 'Root', 'Integration'], desc:'4 cards · Light · Shadow · Root' },
  week: { icon:'7', title:'The Week', n:7, positions:['Today', 'Day two', 'Day three', 'Day four', 'Day five', 'Day six', 'Day seven'], desc:'7 cards · Seven days' },
  elements: { icon:'5', title:'Elements', n:5, positions:['Fire', 'Water', 'Air', 'Earth', 'Spirit'], desc:'5 cards · Fire · Water · Air · Earth · Spirit' },
  wheel: { icon:'8', title:'Wheel of the Year', n:8, positions:['Imbolc', 'Ostara', 'Beltane', 'Litha', 'Lughnasadh', 'Mabon', 'Samhain', 'Yule'], desc:'8 cards · Eight festivals' },
  creative: { icon:'4', title:'Creative', n:4, positions:['Seed', 'Block', 'Craft', 'Next make'], desc:'4 cards · Seed · Block · Craft' }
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

// Four rooms. Every tool belongs to exactly one room, so the bottom nav
// always tells the truth about where you are.
const ROOM_OF = {
  'today-room':'today-room', today:'today-room', astrology:'today-room',
  'read-room':'read-room', draws:'read-room', physical:'read-room', fan:'read-room',
  runes:'read-room', birthchart:'read-room', builder:'read-room', sigil:'read-room',
  'grimoire-room':'grimoire-room', journal:'grimoire-room', grimoire:'grimoire-room',
  mirror:'grimoire-room', favorites:'grimoire-room',
  'learn-room':'learn-room', library:'learn-room', reference:'learn-room',
  study:'learn-room', trust:'learn-room'
};
const SECTION_IDS = [...Object.keys(ROOM_OF), 'search','settings','safety'];
function loadJSON(key, fallback){ try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function saveJSON(key, value){ localStorage.setItem(key, JSON.stringify(value)); }
// Journal-era storage: up to 200 readings, and pruning never silently
// eats a journal outcome. Oldest unjournaled readings go first; if the
// browser still refuses (quota), the warning flag lets the interface ask
// for an export instead of pretending everything saved. Rendered HTML is
// not stored at all — readings recompose from structured cards.
const MAX_STORED_READINGS = 200;
function hasJournal(r){ const j=r?.journal; return Boolean((j && (j.firstImpression || j.countsAs || j.happened || j.revisitDate || j.outcome)) || globalThis.LedgerVault?.hasJournalId(r?.id)); }
function persistReadings(){
  let list = APP.readings;
  while(list.length > MAX_STORED_READINGS){
    let i = list.map((r,x)=>x).reverse().find(x => !hasJournal(list[x]));
    if(i === undefined) break; // all journaled: keep them, quota handling below decides
    list.splice(i,1);
  }
  APP.readings = list;
  for(let attempt=0; attempt<40; attempt++){
    try { // With the journal vault on, LedgerVault strips journal fields from
      // this copy and re-encrypts them separately; memory keeps them.
      saveJSON(STORAGE_KEYS.readings, globalThis.LedgerVault?.prepareReadings(list) ?? list.map(({interpretation, ...r}) => r));
      APP.storageWarning=''; return true; }
    catch(e){
      let i = list.map((r,x)=>x).reverse().find(x => !hasJournal(list[x]));
      if(i === undefined || list.length <= 1) break;
      list.splice(i,1);
    }
  }
  APP.storageWarning = 'This browser has no room left to save in, so the newest changes may not be saved. Download a copy of your grimoire, then clear some old readings.';
  return false;
}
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
// Draws use crypto.getRandomValues with rejection sampling (no modulo
// bias). Math.random appears only if Web Crypto is missing entirely, and
// the trust page says which source this browser actually has.
function secureInt(max){
  if(globalThis.LedgerCore) return LedgerCore.secureInt(max);
  if(globalThis.crypto?.getRandomValues){
    const limit = Math.floor(0x100000000/max)*max, buf = new Uint32Array(1); let x;
    do { crypto.getRandomValues(buf); x = buf[0]; } while(x >= limit);
    return x % max;
  }
  return Math.floor(Math.random()*max);
}
function drawnReversed(){ return secureInt(100) < 33; } // 33 in 100, stated in How it works
function sample(arr){ return arr[secureInt(arr.length)]; }
function shuffle(arr){ const copy=[...arr]; for(let i=copy.length-1;i>0;i--){ const j=secureInt(i+1); [copy[i],copy[j]]=[copy[j],copy[i]]; } return copy; }
function sectionEl(id){ return document.getElementById(id); }
function createReadingId(){
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Array.from({length:4}, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[secureInt(32)]).join('');
  return `LEDGER-${stamp}-${rand}`; // server and client accept VEIL- and LEDGER-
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
  window.VeilFeatures?.init();
  window.Ledger?.init();
  registerServiceWorker();
  buildInitialFan();
}
function openSectionFromHash(){
  const id = location.hash.replace('#','');
  const target = id === 'home' ? 'today-room' : id; // old bookmarks land in Today
  if(SECTION_IDS.includes(target)) showSection(target, null, false);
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
  $('#deeperReadingBtn')?.addEventListener('click', () => regenerateDeeperReading('deeper'));
  $('#simplerReadingBtn')?.addEventListener('click', () => regenerateDeeperReading('simpler'));
  $('#clearHistoryBtn')?.addEventListener('click', clearHistory);
  $('#chartSummaryToggle')?.addEventListener('change', updateChartSummaryToggle);
  document.addEventListener('keydown', handleModalKeys);
  $('#installBtn').addEventListener('click', installApp);
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); APP.deferredPrompt = e; $('#installBtn').classList.remove('hidden');
  });
}

function showSection(id, btn, updateHash=true){
  if(id === 'home') id = 'today-room';
  if(!sectionEl(id)) return;
  $$('.section').forEach(s => s.classList.toggle('visible', s.id===id));
  const room = ROOM_OF[id] || '';
  // Visual only: lets the header shrink to a wordmark row outside Today.
  document.body.classList.remove('room-today-room','room-read-room','room-grimoire-room','room-learn-room');
  if(room) document.body.classList.add(`room-${room}`);
  $$('.nav-btn').forEach(b => {
    const on = b.dataset.section === room;
    b.classList.toggle('active', on);
    if(on) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
  });
  // The safety page is not put in the address bar either.
  if(updateHash && !location.hash.startsWith('#reading='))
    history.replaceState(null,'', id === 'safety' ? (location.pathname || './') + (location.search || '') : `#${id}`);
  if(id === 'fan' && !$('#fanWrapper').children.length) buildInitialFan();
  window.VeilFeatures?.onSection(id);
  window.Ledger?.onSection(id);
  sectionEl(id).scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block:'start'});
}

function renderSpreadCards(){
  // Anti-clutter: three plain choices up front, the full quality set in
  // one closed disclosure, grouped. Sixteen equal buttons is a wall.
  const featured = ['single','three','celtic'];
  const groups = [
    ['Everyday', ['situation','work','creative','yesno','horseshoe']],
    ['Decisions and people', ['two-paths','relationship']],
    ['Inner work', ['self','shadow-work','elements']],
    ['Cycles', ['moon-cycle','week','wheel']]
  ];
  const btn = key => { const cfg = SPREAD_CONFIGS[key]; return `
    <button class="spread-card ${key===APP.currentSpread?'selected':''}" type="button" data-spread="${key}" aria-pressed="${String(key===APP.currentSpread)}">
      <span class="spread-icon" aria-hidden="true">${cfg.icon}</span>
      <span class="spread-name">${cfg.title}</span>
      <span class="spread-count">${cfg.desc}</span>
    </button>`; };
  const moreOpen = !featured.includes(APP.currentSpread) && APP.currentSpread !== 'custom';
  $('#spreadGrid').innerHTML = `
    <div class="spread-grid featured-spreads">${featured.map(btn).join('')}</div>
    <details class="grimoire-details more-spreads" id="moreSpreads" ${moreOpen?'open':''}>
      <summary>More spreads · ${Object.keys(SPREAD_CONFIGS).length - featured.length} more, grouped</summary>
      <div class="tool-body">${groups.map(([label, keys]) => `
        <h3 class="reading-notes-title">${label}</h3>
        <div class="spread-grid">${keys.map(btn).join('')}</div>`).join('')}
      </div>
    </details>`;
  $$('#spreadGrid .spread-card').forEach(b => b.addEventListener('click', ()=>{
    APP.currentSpread = b.dataset.spread; APP.currentCustomSpread = null;
    renderSpreadCards(); updateRelationshipTools();
    window.VeilFeatures?.renderCustomSpreads();
  }));
  updateRelationshipTools();
}
function updateRelationshipTools(){
  $('#relationshipTools')?.classList.toggle('hidden', APP.currentSpread !== 'relationship');
}

function buildCardMarkup(draw, position='', index=0, total=1){
  // Artwork comes only from the card data / image mapping (draw.card.image);
  // no deck filenames or dimensions are baked in here, so another deck can
  // supply its own mapping plus the --card-aspect / --card-fit CSS variables.
  const label = `${position ? position + ': ' : ''}${draw.card.name}${draw.reversed ? ', reversed' : ''}. Open card details`;
  return `<div class="tarot-card-wrap pos-${index+1}" style="--i:${index}" data-position="${escapeHtml(position)}">
    ${position ? `<div class="card-position">${escapeHtml(position)}</div>`:''}
    <div class="tarot-card-inner ${draw.reversed ? 'reversed' : ''}" role="button" tabindex="0" aria-label="${escapeHtml(label)}" data-card-name="${escapeHtml(draw.card.name)}">
      ${total > 1 ? `<span class="card-number" aria-hidden="true">${index+1}</span>` : ''}
      <div class="card-img-wrap">${safeImageUrl(draw.card.image) ? `<img src="${escapeHtml(safeImageUrl(draw.card.image))}" alt="" loading="lazy" decoding="async" />` : `<span class="card-no-img" aria-hidden="true">✧</span>`}</div>
      <div class="card-name-tag">${escapeHtml(draw.card.name)}${draw.reversed ? `<span class="reversed-tag">↻ Reversed</span>`:''}</div>
    </div>
  </div>`;
}

// One board renderer for every spread, saved reading, shared link, and the
// fan reveal. DOM order is always position order (reading and keyboard
// order stay 1..n); CSS grid areas in styles.css give each spread its
// shape. The numbered legend carries position + card names at phone sizes
// where dense boards show artwork and numbers only, and the Board/List
// toggle reflows the same DOM into a plain sequence.
function boardSpreadType(spreadType){ return spreadType === 'custom' ? 'custom' : SPREAD_CONFIGS[spreadType] ? spreadType : 'single'; }
function spreadBoardHtml(spreadType, draws, positions, spread=null){
  const type = boardSpreadType(spreadType);
  const cards = draws.map((draw,i) => buildCardMarkup(draw, positions[i] || `Card ${i+1}`, i, draws.length)).join('');
  const cols = type === 'custom' ? ` style="--custom-cols:${Math.min(5,Math.max(1,Math.trunc(spread?.columns)||Math.min(4,draws.length||1)))}"` : '';
  if(draws.length < 2) return `<div class="spread-board spread-${type}"${cols}>${cards}</div>`;
  const legend = draws.map((draw,i) => `<li><button type="button" class="legend-item-btn" data-legend-index="${i}"><span class="card-number legend-number" aria-hidden="true">${i+1}</span><span><strong>${escapeHtml(positions[i] || `Card ${i+1}`)}</strong> — ${escapeHtml(draw.card.name)}${draw.reversed ? ' <span class="reversed-tag legend-reversed">↻ Reversed</span>' : ''}</span></button></li>`).join('');
  return `<div class="spread-view-toggle" role="group" aria-label="Spread view">
      <button type="button" class="mini-btn" data-spread-view="board" aria-pressed="true">Board</button>
      <button type="button" class="mini-btn" data-spread-view="list" aria-pressed="false">List</button>
    </div>
    <div class="spread-board spread-${type}"${cols}>${cards}</div>
    <ol class="spread-legend legend-${type}" aria-label="Card positions">${legend}</ol>`;
}
function renderSpreadBoard(container, spreadType, draws, positions, spread=null){
  container.innerHTML = spreadBoardHtml(spreadType, draws, positions, spread);
  bindRenderedCards(container, draws);
  $$('[data-legend-index]', container).forEach(btn => btn.addEventListener('click', () => {
    const i = Number(btn.dataset.legendIndex);
    openCardModal(draws[i].card, { position: positions[i], reversed: draws[i].reversed });
  }));
  const board = $('.spread-board', container);
  $$('[data-spread-view]', container).forEach(btn => btn.addEventListener('click', () => {
    const list = btn.dataset.spreadView === 'list';
    board.classList.toggle('view-list', list);
    container.classList.toggle('showing-list', list);
    $$('[data-spread-view]', container).forEach(b => b.setAttribute('aria-pressed', String((b.dataset.spreadView === 'list') === list)));
  }));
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
    ? 'No chart cast yet, so readings use the cards and current sky only. Cast a chart first if you want it woven in.'
    : chartSummaryEnabled()
      ? 'On: readings include your Sun, Moon, Rising, current transit aspects, and the degrees of planets that actually fall in a drawn card’s zodiac span. Never your birth date, time, or city.'
      : 'Off: your chart stays out of readings entirely.';
}
function chartSummarySentence(summary){
  if(!summary) return '';
  return ` Your chart is part of the weather here — Sun in ${summary.sun}, Moon in ${summary.moon}${summary.rising ? `, Rising ${summary.rising}` : ''} — supporting context only; the drawn cards lead.`;
}

async function drawSpread(opts){
  // Safety first, before any shuffle or AI: self-harm intent gets human
  // resources and no reading; abuse gets resources first and a choice.
  const safetyText = $('#intentionInput')?.value || '';
  if(opts?.safetyBypass !== true && window.Ledger?.safetyGate(safetyText, $('#safetyNotice'),
      () => drawSpread({ safetyBypass:true }))) return;
  if(globalThis.LedgerCore?.classifySafety(safetyText).kind === 'none')
    window.Ledger?.trackReading?.('reading_started', { spreadType:APP.currentSpread, intention:'' });
  const custom = APP.currentSpread === 'custom' ? APP.currentCustomSpread : null;
  const cfg = custom ? { n:custom.positions.length, positions:custom.positions, title:custom.title } : SPREAD_CONFIGS[APP.currentSpread];
  if(!cfg) return;
  await window.VeilFeatures?.shuffleRitual($('#cardsArea'));
  let shuffled = shuffle(APP.tarotDeck);
  const cut = window.VeilFeatures?.cutFraction();
  if(cut){ const at = Math.floor(shuffled.length * cut); shuffled = [...shuffled.slice(at), ...shuffled.slice(0,at)]; }
  const deck = shuffled.slice(0, cfg.n).map(card => ({ card, reversed: drawnReversed() }));
  const base = shuffled[shuffled.length-1];
  const shadow = base && !deck.some(d=>d.card===base) ? { card:base.name, reversed: drawnReversed() } : null;
  const intention = $('#intentionInput').value.trim();
  const relationshipContext = APP.currentSpread === 'relationship' ? collectRelationshipContext() : null;
  renderSpreadBoard($('#cardsArea'), APP.currentSpread, deck, cfg.positions, custom);
  const publicId = createReadingId();
  const chartSummary = chartSummaryPayload();
  $('#readingPanel').classList.remove('hidden');
  $('#printReadingBtn').classList.remove('hidden');
  $('#shareReadingBtn').classList.remove('hidden');
  $('#copyReadingBtn')?.classList.remove('hidden');
  $('#deeperReadingBtn')?.classList.remove('hidden'); $('#simplerReadingBtn')?.classList.remove('hidden'); window.Ledger?.onReadingReady?.();
  APP.currentReading = { id: crypto.randomUUID(), publicId, createdAt: new Date().toISOString(), spreadType: APP.currentSpread, spread: custom || null, positions: cfg.positions, draws: deck, intention, relationshipContext, chartSummary, shadow, source:'drawn', ...(window.VeilFeatures?.readingDefaults() || {}), interpretation: '' };
  // Durable copy is the labelled local reading until AI text lands; the
  // panel itself shows a calm pending state, never a template presented
  // as final and then swapped out from under the reader.
  APP.currentReading.interpretation = composeReadingHtml(APP.currentReading, 'local');
  $('#readingText').innerHTML = composeReadingHtml(APP.currentReading, 'pending');
  APP.readings.unshift(APP.currentReading);
  persistReadings();
  renderHistory();
  // Optional first-impression pause: your own words are captured before
  // any AI text is requested, and the note is never sent to the server.
  if(window.VeilFeatures?.shouldPause()) window.VeilFeatures.showFirstImpressionPause(APP.currentReading, () => enhanceTarotReading(APP.currentReading));
  else enhanceTarotReading(APP.currentReading);
  window.VeilFeatures?.onReadingShown(APP.currentReading);
}

function collectRelationshipContext(){
  const first = findReadingByIdentifier($('#relationshipIdA')?.value || '');
  const second = findReadingByIdentifier($('#relationshipIdB')?.value || '');
  if(!first && !second) return null;
  return { first, second };
}

// Reading presentation, one composer for fresh, saved, shared, fan, and
// print readings. States: 'pending' (cards visible, calm wait, no template),
// 'ai' (AI text IS the reading; patterns and card notes follow it), and
// 'local' (the on-device synthesis, plainly labelled as the fallback).
// Stored HTML from older versions is never trusted or re-shown: saved and
// shared readings are recomposed from their structured cards + aiText.
function composeReadingHtml(reading, state='local', note=''){
  const spreadType = reading.spreadType === 'fan' ? 'single' : boardSpreadType(reading.spreadType);
  const draws = reading.draws || [];
  const positions = (reading.positions && reading.positions.length === draws.length)
    ? reading.positions : (SPREAD_CONFIGS[spreadType]?.positions || draws.map((d,i)=>`Card ${i+1}`));
  const publicId = readingIdentifier(reading);
  const header = `${publicId ? `<p><strong>Reading ID:</strong> ${escapeHtml(publicId)}</p>` : ''}`
    + `${reading.intention && reading.spreadType !== 'fan' ? `<p><strong>Intention:</strong> ${escapeHtml(reading.intention)}</p>` : ''}`
    + `${reading.relationshipContext ? relationshipContextSummary(reading.relationshipContext) : ''}`;
  if(state === 'pending')
    return `${header}<div class="reading-pending" role="status"><span class="pending-ornament" aria-hidden="true">✦</span><p>Reading the cards…</p><p class="meta-copy">Your spread is laid out above. The interpretation will appear here.</p></div>`;
  const notes = `<section class="reading-notes"><h3 class="reading-notes-title">Card notes</h3>${draws.map((d,i) =>
    `<p><strong>${escapeHtml(positions[i] || `Card ${i+1}`)} — ${escapeHtml(d.card.name)}${d.reversed ? ' (Reversed)' : ''}:</strong> ${escapeHtml(d.reversed ? d.card.meaning_rev : d.card.meaning_up)}</p>`).join('')}</section>`;
  if(state === 'ai' && reading.aiText){
    const patterns = draws.length > 1
      ? `<section class="reading-notes"><h3 class="reading-notes-title">Patterns in the spread</h3>${spreadPatternFacts(draws).map(f=>`<p>${escapeHtml(f)}</p>`).join('')}</section>` : '';
    return `${header}<div class="ai-reading main-reading">${paragraphsToHtml(reading.aiText)}</div>${patterns}${notes}`;
  }
  const synthesis = tarotSynthesis(spreadType, draws, reading.intention || '', reading.relationshipContext || null, positions, reading.chartSummary || null);
  return `${header}<p class="reading-source">${escapeHtml(note || 'Local reading — woven on this device from the cards themselves, without AI.')}</p>${paragraphsToHtml(synthesis)}${notes}`;
}
function createTarotReading(spreadType, draws, positions, intention, relationshipContext=null, publicId='', chartSummary=null){
  return composeReadingHtml({ spreadType, draws, positions, intention, relationshipContext, publicId, chartSummary }, 'local');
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
// --- Yes/No rubric -------------------------------------------------------
// A stated rule, the same every time, driven by the cards themselves.
// Each card leans by the plain sense of this site's own printed meaning
// for the orientation drawn: +1 supports a yes, 0 sits on the fence,
// -1 supports a no. Reversed cards lean by their reversed meaning, so a
// reversed card whose meaning is release or recovery (The Devil, the
// Eight of Swords, the Five of Pentacles) leans toward yes, not no.
// [upright, reversed] for all 78:
const YESNO_LEAN = {
  'The Fool':[1,-1],'The Magician':[1,-1],'The High Priestess':[0,-1],'The Empress':[1,-1],
  'The Emperor':[1,-1],'The Hierophant':[0,0],'The Lovers':[1,-1],'The Chariot':[1,-1],
  'Strength':[1,-1],'The Hermit':[0,-1],'Wheel of Fortune':[0,-1],'Justice':[0,-1],
  'The Hanged Man':[-1,-1],'Death':[-1,-1],'Temperance':[1,-1],'The Devil':[-1,1],
  'The Tower':[-1,-1],'The Star':[1,-1],'The Moon':[-1,1],'The Sun':[1,-1],
  'Judgement':[1,-1],'The World':[1,-1],
  'Ace of Wands':[1,-1],'Two of Wands':[0,-1],'Three of Wands':[1,-1],'Four of Wands':[1,-1],
  'Five of Wands':[-1,0],'Six of Wands':[1,-1],'Seven of Wands':[0,-1],'Eight of Wands':[1,-1],
  'Nine of Wands':[1,-1],'Ten of Wands':[-1,1],'Page of Wands':[1,-1],'Knight of Wands':[1,-1],
  'Queen of Wands':[1,-1],'King of Wands':[1,-1],
  'Ace of Cups':[1,-1],'Two of Cups':[1,-1],'Three of Cups':[1,-1],'Four of Cups':[-1,1],
  'Five of Cups':[-1,1],'Six of Cups':[0,-1],'Seven of Cups':[0,1],'Eight of Cups':[0,-1],
  'Nine of Cups':[1,-1],'Ten of Cups':[1,-1],'Page of Cups':[1,-1],'Knight of Cups':[1,-1],
  'Queen of Cups':[1,-1],'King of Cups':[1,-1],
  'Ace of Swords':[1,-1],'Two of Swords':[0,-1],'Three of Swords':[-1,1],'Four of Swords':[0,-1],
  'Five of Swords':[-1,1],'Six of Swords':[1,-1],'Seven of Swords':[-1,0],'Eight of Swords':[-1,1],
  'Nine of Swords':[-1,1],'Ten of Swords':[-1,1],'Page of Swords':[0,-1],'Knight of Swords':[0,-1],
  'Queen of Swords':[1,-1],'King of Swords':[1,-1],
  'Ace of Pentacles':[1,-1],'Two of Pentacles':[0,-1],'Three of Pentacles':[1,-1],'Four of Pentacles':[0,1],
  'Five of Pentacles':[-1,1],'Six of Pentacles':[1,-1],'Seven of Pentacles':[0,-1],'Eight of Pentacles':[1,-1],
  'Nine of Pentacles':[1,-1],'Ten of Pentacles':[1,-1],'Page of Pentacles':[1,-1],'Knight of Pentacles':[1,-1],
  'Queen of Pentacles':[1,-1],'King of Pentacles':[1,-1]
};
// Weights follow the positions: the Answer counts three times, What
// Helps and What Hinders once each, the Situation and the Hidden Factor
// half each. What Hinders counts only its hard side — a gentle card in
// that place is a mild obstacle, not a point for yes.
function yesNoRubric(draws, positions=[]){
  const at = name => { const i = positions.findIndex(p => String(p||'').toLowerCase() === name); return i >= 0 ? i : null; };
  const idx = { answer:at('answer'), helps:at('what helps'), hinders:at('what hinders'),
    situation:at('the situation'), hidden:at('hidden factor') };
  const weight = i => i === idx.answer ? 3 : (i === idx.helps || i === idx.hinders) ? 1 : 0.5;
  const rows = draws.map((d,i) => {
    const pair = YESNO_LEAN[d.card.name] || [0,0];
    const lean = d.reversed ? pair[1] : pair[0];
    let counted = lean * weight(i);
    if(i === idx.hinders) counted = Math.min(0, lean);
    return { position:positions[i] || `Card ${i+1}`, card:d.card.name, reversed:Boolean(d.reversed),
      lean, counted, meaning:(d.reversed ? d.card.meaning_rev : d.card.meaning_up) };
  });
  const score = rows.reduce((s,r) => s + r.counted, 0);
  const verdict = score >= 3 ? 'Yes' : score >= 1 ? 'Leans yes' : score <= -3 ? 'No'
    : score <= -1 ? 'Leans no' : 'Too close to call';
  return { rows, score, verdict };
}
function tarotSynthesis(spreadType, draws, intention, relationshipContext=null, positions=[], chartSummary=null){
  if(!draws.length) return 'No cards were drawn.';
  const pos = i => positions[i] || SPREAD_CONFIGS[spreadType]?.positions[i] || `Card ${i+1}`;
  const meaning = d => (d.reversed ? d.card.meaning_rev : d.card.meaning_up).replace(/\.$/, '');
  const label = d => `${d.card.name}${d.reversed ? ' reversed' : ''}`;
  const facts = spreadPatternFacts(draws);
  // Local notes are honest about what simple rules can do. Orientation is
  // read through each card's own meaning for that orientation, never as
  // "reversed means blocked, upright means moving" — a reversed card can
  // be a release and an upright one can be a hard truth. No verdict is
  // manufactured from counting reversals, and no next step tells anyone
  // to express whatever a painful card names.
  if(draws.length === 1){
    const d = draws[0];
    return [
      `The thread of this reading is ${label(d)} in ${pos(0)}: ${meaning(d).toLowerCase()}. ${d.card.desc || ''} Read that as a prompt to look with, not a verdict${intention ? ', and apply it directly to the intention you named' : ''}.`,
      `${facts.join(' ')}${chartSummarySentence(chartSummary)} ${d.reversed ? 'The card is reversed, so the reversed meaning above is the one in play; what that asks of you depends on the card, not on the direction alone.' : 'The card is upright, so the upright meaning above is the one in play, welcome or not.'}`,
      `Practice: write down, in one plain sentence, where ${meaning(d).toLowerCase()} is already true in this situation, and one small thing you could check or do about it before you draw again.`
    ].join('\n\n');
  }
  const transitions = ['That sets the ground for', 'Against that,', 'The next turn is', 'This is complicated by', 'What carries it forward is', 'In response,', 'The pressure then moves to', 'That leaves', 'Finally,'];
  const clauses = draws.map((d,i) => i === 0
    ? `The reading opens in ${pos(i)} with ${label(d)}, bringing ${meaning(d).toLowerCase()}`
    : `${transitions[Math.min(i-1, transitions.length-1)]} ${pos(i)}, where ${label(d)} brings ${meaning(d).toLowerCase()}`);
  const story = [];
  for(let i=0; i<clauses.length; i+=3) story.push(clauses.slice(i,i+3).join('. ') + '.');
  const reversed = draws.map((d,i)=>d.reversed ? `${label(d)} in ${pos(i)}` : '').filter(Boolean);
  const orientation = reversed.length
    ? `Read each reversed card by its own reversed meaning, not by a blanket rule: ${reversed.join('; ')}. A reversal can be a release or a healing as easily as a block, and an upright card is not automatically good news.`
    : 'Every card is upright, so each upright meaning stands as written — which is not the same as every card being welcome.';
  // Pattern advice only when the pattern is actually there.
  const suitCounts = countValues(draws.map(d => String(d.card.suit || '').toLowerCase()).filter(x => ['wands','cups','swords','pentacles'].includes(x)));
  const rankCounts = countValues(draws.map(d => tarotCardRank(d.card.name)));
  const topSuit = Object.entries(suitCounts).sort((a,b)=>b[1]-a[1])[0];
  const majorCount = draws.filter(d => String(d.card.arcana || '').toLowerCase().includes('major') || d.card.suit === 'major').length;
  const patternNotes = [
    topSuit && topSuit[1] > 1 && topSuit[1] > draws.length/3 ? `The ${topSuit[0]} carry more of this spread than any other suit, so let that element weigh more than an isolated keyword.` : '',
    Object.values(rankCounts).some(n => n > 1) ? 'A rank repeats, which is worth reading as the same stage showing up in more than one place.' : '',
    majorCount ? `The ${majorCount === 1 ? 'Major Arcana card is' : 'Major Arcana are'} usually read as larger than a passing mood.` : ''
  ].filter(Boolean).join(' ');
  // Advice first, in the spread's own words. A Yes/No spread is never
  // settled by counting reversals, and What Helps is not its answer.
  const findPos = re => positions.findIndex(name => re.test(name || ''));
  const closingIndex = draws.length - 1;
  let actionIndex = [findPos(/^advice$/i), findPos(/best course/i), findPos(/next step|next make/i),
    findPos(/^answer$/i), findPos(/your attitude/i), findPos(/what helps/i)].find(i => i >= 0);
  if(actionIndex === undefined) actionIndex = closingIndex;
  const at = name => { const i = findPos(new RegExp(`^${name}$`, 'i')); return i >= 0 ? i : null; };
  let yesNo = '';
  if(spreadType === 'yesno'){
    const r = yesNoRubric(draws, positions);
    const leanWord = v => v > 0 ? 'supports a yes' : v < 0 ? 'supports a no' : 'sits on the fence';
    const working = r.rows.map(row => `${row.position}: ${row.card}${row.reversed ? ' reversed' : ''} ${leanWord(row.lean)} (${row.meaning.replace(/\.$/,'').toLowerCase()})${row.position === 'Answer' ? ', counted three times' : ''} \u2192 ${row.counted > 0 ? '+' : ''}${row.counted}`).join('; ');
    yesNo = `The answer, by this site's stated rule: ${r.verdict} (score ${r.score > 0 ? '+' : ''}${r.score}). Each card leans by the plain sense of its own meaning for the way it landed \u2014 a reversed card whose meaning is release or recovery leans toward yes, and no verdict ever comes from counting reversals. The working: ${working}. `;
  }
  const linked = relationshipContext
    ? ' The linked saved readings are background context for the people involved, not proof that either person must act a certain way.'
    : '';
  return [
    `${intention ? 'Read against your stated intention, this' : 'This'} spread is one movement, not a row of separate definitions: ${label(draws[0])} in ${pos(0)} leads, through the cards between, to ${label(draws[closingIndex])} in ${pos(closingIndex)}.`,
    ...story,
    `The pattern underneath matters too. ${facts.join(' ')}${patternNotes ? ' ' + patternNotes : ''}${linked}${chartSummarySentence(chartSummary)}`,
    orientation,
    `${yesNo}The practical place to look is ${label(draws[actionIndex])} in ${pos(actionIndex)}: ${meaning(draws[actionIndex]).toLowerCase()}. Write down one small, checkable thing that follows from that — a question to ask, a fact to get, or a step small enough to take — then judge the reading later by what actually changed.`
  ].join('\n\n');
}
async function enhanceTarotReading(reading){
  const text = await requestAIText(tarotPayload(reading));
  if(APP.currentReading !== reading) return; // a newer draw owns the panel now
  // A self-harm safety response (client or server) means no reading about
  // it is shown at all — the resources above are the whole answer, and the
  // support copy is never saved as a reading. Abuse keeps the visitor's
  // own choice: resources first, then the local reading they asked for.
  if(APP.lastAiError?.code === 'safety' && APP.lastAiError.category === 'self-harm'){
    $('#readingText').innerHTML = '<p class="reading-source">No reading was made about this. Please use the support resources above.</p>';
    return;
  }
  if(text){ reading.aiText = text; reading.interpretation = composeReadingHtml(reading, 'ai'); }
  else reading.interpretation = composeReadingHtml(reading, 'local', aiFallbackNote());
  if(APP.lastAiError?.code !== 'safety') window.Ledger?.trackReading?.('reading_finished', reading);
  $('#readingText').innerHTML = reading.interpretation;
  persistReadings();
  renderHistory();
  window.VeilFeatures?.onReadingShown(reading);
}

function structuredDraws(draws){ return draws.map(d => ({card:d.card.name, reversed:Boolean(d.reversed)})); }
function aiFallbackNote(){
  const e = APP.lastAiError || {};
  if(e.code === 'capped') return e.capReason === 'global' || (e.allowance?.globalCapped && !e.allowance?.visitorCapped)
    ? 'Local reading — the whole site has used its $0.25 AI budget for today, so this was woven on your device from the cards themselves. Limits reset at midnight Greenwich Mean Time.'
    : 'Local reading — today\u2019s free AI allowance is used up (10 tries), so this was woven on your device from the cards themselves. Limits reset at midnight Greenwich Mean Time.';
  if(e.code === 'bot-check') return 'Local reading — this site’s own pace check slowed that down, because there were too many tries too fast, so this was woven on your device from the cards themselves.';
  if(e.code === 'offline') return 'Local reading — AI needs a connection, so this was woven on your device from the cards themselves.';
  if(e.code === 'safety') return 'Local reading — AI was not used for this question. The support resources above are human-written; this was woven on your device from the cards themselves.';
  if(e.code === 'invalid-output') return 'Local reading — the AI text did not pass this site\u2019s checks against the cards actually drawn, so it was thrown away rather than shown, and this was woven on your device instead.';
  if(e.code === 'ai-disabled') return 'Local reading — AI is switched off right now, so this was woven on your device from the cards themselves. The full local reading is always free.';
  return 'Local reading — the AI reading is unavailable right now, so this was woven on your device from the cards themselves.';
}
function tarotPayload(reading, deeper=false){
  const depth = ['standard','simpler','deeper'].includes(deeper) ? deeper : deeper ? 'deeper' : 'standard';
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
    kind:'tarot', deeper:depth === 'deeper', depth,
    tone:['plain','gentle','direct','lyrical'].includes(window.Ledger?.tone?.()) ? window.Ledger.tone() : 'plain',
    spreadType: reading.spreadType === 'fan' ? 'fan' : reading.spreadType,
    publicId: readingIdentifier(reading), createdAt: reading.createdAt,
    intention: String(reading.intention || '').slice(0,500),
    draws: structuredDraws(reading.draws), linked, context,
    // Snapshot taken at draw time, so flipping the toggle later does not
    // quietly rewrite what a saved reading was based on. A deeper pass
    // re-checks the toggle: off means no chart, even for an older reading.
    chart: chartSummaryEnabled() ? (reading.chartSummary ?? chartSummaryPayload()) : null,
    ...(window.VeilFeatures?.payloadExtras(reading) || {})
  };
}
async function requestAIText(payload){
  APP.lastAiError = null;
  // The local-only switch: when AI is off in Settings, nothing is sent
  // for any reading — draws, fan, physical cards, charts, clarifiers,
  // and follow-ups all come through this one door, so closing it here
  // closes it everywhere. Every caller already falls back to the local
  // reading on an empty result.
  if(window.VeilFeatures?.aiEnabled && !window.VeilFeatures.aiEnabled()){
    APP.lastAiError = { code:'ai-disabled' }; window.Ledger?.onAiResult?.(); return '';
  }
  // Defence in depth: a self-harm question is never sent to AI, whatever
  // path built the payload. The visitor already saw resources at draw.
  if(globalThis.LedgerCore?.classifySafety(payload?.intention || '').kind === 'crisis'){
    APP.lastAiError = { code:'safety', category:'self-harm' }; return '';
  }
  if(typeof navigator !== 'undefined' && navigator.onLine === false){
    APP.lastAiError = { code:'offline' }; window.Ledger?.onAiResult?.(); return '';
  }
  try {
    const res = await fetch('/api/ai-reading', {
      method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)
    });
    const data = typeof res.json === 'function' ? await res.json().catch(() => ({})) : {};
    // Server safety (docs/server-gates.md): human-written support copy, no
    // AI call was made. It is NEVER a reading: the text is not returned, so
    // no caller can save it as aiText, a clarifier, or a follow-up. The
    // local, date-stamped resources are shown instead, and nothing about
    // this is counted anywhere.
    if(data && data.safety === true){
      APP.lastAiError = { code:'safety',
        category:['self-harm','abuse'].includes(data.category) ? data.category : 'self-harm' };
      window.Ledger?.showServerSafety?.(APP.lastAiError.category);
      return '';
    }
    // Every fallback shape lands in the same place: capped or bot-check
    // (429), invalid AI output thrown away server-side (200, empty
    // content), provider down (502), AI not configured (503). Empty string
    // means the complete local reading, with the reason named.
    if(!res.ok || data?.fallback === true){
      APP.lastAiError = { code:data?.code || (res.status === 429 ? 'capped' : 'unavailable'),
        error:data?.error || '', allowance:data?.allowance || null, capReason:data?.capReason || '',
        turnstileRequired:Boolean(data?.turnstileRequired) };
      window.Ledger?.trackFallback?.(APP.lastAiError.code);
      window.Ledger?.onAiResult?.(APP.lastAiError);
      return '';
    }
    window.Ledger?.onAiResult?.();
    return data.content?.[0]?.text || '';
  } catch(e) { console.warn('AI reading unavailable', e); APP.lastAiError = { code:'unavailable' }; return ''; }
}
async function regenerateDeeperReading(depth='deeper'){
  const reading = APP.currentReading;
  const btn = depth === 'simpler' ? $('#simplerReadingBtn') : $('#deeperReadingBtn');
  if(!reading || btn?.disabled) return;
  const original = btn?.textContent;
  if(btn){ btn.disabled = true; btn.textContent = depth === 'simpler' ? 'Saying it plainly...' : 'Reading deeper...'; }
  $('#aiReadingStatus')?.remove();
  $('#readingText').insertAdjacentHTML('beforeend', `<p class="meta-copy" id="aiReadingStatus" role="status">${depth === 'simpler' ? 'Saying it more simply' : 'Reading deeper'}… the reading above stays until the new one is ready. Plain language is never paywalled.</p>`);
  const text = await requestAIText(tarotPayload(reading, depth));
  if(btn){ btn.disabled = false; btn.textContent = original; }
  if(APP.currentReading !== reading) return;
  if(!text){ const st = $('#aiReadingStatus'); if(st) st.textContent = aiFallbackNote() + ' The reading above is unchanged.'; return; }
  reading.aiText = text;
  reading.interpretation = composeReadingHtml(reading, 'ai');
  $('#readingText').innerHTML = reading.interpretation;
  persistReadings(); renderHistory(); window.VeilFeatures?.onReadingShown(reading);
}

async function copyReading(){
  const text = $('#readingText')?.innerText?.trim();
  if(!text) return;
  try { await navigator.clipboard.writeText(text); $('#copyReadingBtn').textContent = 'Copied'; setTimeout(()=>{ $('#copyReadingBtn').textContent='Copy Reading'; }, 2000); }
  catch(e) { alert('Copy was blocked by the browser. Select the reading text and copy it manually.'); }
}
function clearHistory(){
  if(!confirm('Clear all saved readings from this browser? Journal notes go with them, locked or not. This cannot be undone.')) return;
  APP.readings = []; APP.currentReading = null;
  globalThis.LedgerVault?.clearAll?.();
  persistReadings(); renderHistory();
}

function paragraphsToHtml(text){
  return text.split(/\n{2,}/).map(p => `<p>${escapeHtml(p.trim())}</p>`).join('');
}

function bindRenderedCards(root, deck){
  $$('.tarot-card-inner', root).forEach((el, idx) => {
    const open = () => openCardModal(deck[idx].card, { position: el.closest('.tarot-card-wrap')?.dataset.position || '', reversed: deck[idx].reversed });
    el.addEventListener('click', open);
    el.addEventListener('keydown', e => { if(e.key==='Enter' || e.key===' ') { e.preventDefault(); open(); } });
  });
}

function buildInitialFan(){
  const deck = shuffle(APP.tarotDeck).slice(0, Math.min(APP.tarotDeck.length || 78, 78));
  const wrap = $('#fanWrapper');
  wrap.innerHTML = '';
  const availW = wrap.clientWidth || Math.min(window.innerWidth - 48, 800);
  const isMobile = window.matchMedia('(max-width: 720px)').matches;
  const cardW = isMobile ? 54 : 70;
  const n = deck.length;
  const angleSpan = Math.min(110, 36 + Math.min(availW - cardW, (n - 1) * 17) / 14);
  // A rotated end card swings its far top corner past its own box: with the
  // transform origin below the card, that corner sits (cardW/2)*cos +
  // originY*sin from the card centre, so it overhangs the box by the sweep
  // below. Reserve it on both sides or the ends leave the screen. Card
  // height follows the deck's --card-aspect, not a baked-in size.
  const aspect = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--card-aspect')) || .6;
  const cardH = cardW / aspect;
  const originY = isMobile ? cardH * 1.2 : cardH; // transform-origin in styles.css
  const half = angleSpan / 2 * Math.PI / 180;
  const sweep = Math.max(0, (cardW / 2) * Math.cos(half) + originY * Math.sin(half) - cardW / 2);
  const spreadW = Math.max(80, Math.min(availW - cardW - 2 * sweep - 4, (n - 1) * 17));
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
  const draw = { card, reversed: drawnReversed() };
  renderSpreadBoard($('#fanRevealArea'), 'single', [draw], ['Chosen Card']);
  const publicId = createReadingId();
  APP.currentReading = { id: crypto.randomUUID(), publicId, createdAt: new Date().toISOString(), spreadType: 'fan', positions: ['Chosen Card'], draws: [draw], intention: 'Intuitive fan draw', chartSummary: chartSummaryPayload(), interpretation: '' };
  APP.currentReading.interpretation = composeReadingHtml(APP.currentReading, 'local');
  $('#fanReadingText').innerHTML = composeReadingHtml(APP.currentReading, 'pending');
  APP.readings.unshift(APP.currentReading);
  persistReadings();
  renderHistory();
  enhanceFanReading(APP.currentReading);
  $('#fanReadingPanel').classList.remove('hidden');
  $('#printFanBtn').classList.remove('hidden');
}

async function enhanceFanReading(reading){
  const text = await requestAIText(tarotPayload(reading));
  if(APP.currentReading !== reading) return;
  if(text){ reading.aiText = text; reading.interpretation = composeReadingHtml(reading, 'ai'); }
  else reading.interpretation = composeReadingHtml(reading, 'local',
    'Local reading — the AI reading is unavailable right now, so this was woven on your device from the card itself.');
  if(APP.lastAiError?.code !== 'safety') window.Ledger?.trackReading?.('reading_finished', reading);
  $('#fanReadingText').innerHTML = reading.interpretation;
  persistReadings(); renderHistory(); window.VeilFeatures?.onReadingShown(reading);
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
      <button class="favorite-toggle ${fav?'active':''}" type="button" data-favorite-kind="cards" data-favorite-id="${escapeHtml(card.name)}" aria-label="Save or remove this favorite">★</button>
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

function openCardModal(card, context=null){
  if(!card) return;
  $('#modalName').textContent = card.name;
  $('#modalBadges').innerHTML = `<span class="badge">${escapeHtml(card.arcana || card.suit)}</span>`;
  $('#modalDesc').textContent = card.desc || 'A tarot archetype.';
  const longEl = $('#modalLong');
  if(longEl) longEl.textContent = globalThis.VeilData?.LONG_DESCRIPTIONS[card.name] || '';
  const depthEl = $('#modalDepth');
  if(depthEl){
    const C = globalThis.VeilCore, m = C?.meta(card.name), corr = C?.correspondence(card.name);
    depthEl.innerHTML = m ? `<p><strong>Element:</strong> ${escapeHtml(m.element)}${m.arcana==='Major' ? ` · <strong>Number:</strong> ${m.number}` : ` · <strong>Suit:</strong> ${escapeHtml(m.suit)} · <strong>Rank:</strong> ${escapeHtml(m.rank)}`}</p>
      ${corr ? `<p><strong>Correspondence:</strong> ${escapeHtml(corr.label)}${corr.ruler ? ` · ruler ${escapeHtml(corr.ruler)}` : ''}${corr.broad ? ' · broad quadrant, shown for reference and never used for contact claims' : ''}</p>` : ''}
      <p class="meta-copy">Golden Dawn-style attributions, stated because traditions differ. Numbered cards 2–10 hold one 10° decan each; courts are matched to the card's own name and picture here, following Book T (office-and-rank tables swap King and Knight spans, Queens the same); Aces and Pages get their element's three signs as this site's reference grouping, not Book T; planetary Major elements are this site's working table.</p>` : '';
  }
  $('#modalUpright').textContent = card.meaning_up;
  $('#modalReversed').textContent = card.meaning_rev;
  const ctx = $('#modalContext');
  if(ctx) ctx.textContent = context?.position ? `${context.position} · ${context.reversed ? 'Reversed' : 'Upright'}` : '';
  $('#modalImg').classList.toggle('reversed-art', Boolean(context?.reversed));
  $('#modalImg').innerHTML = safeImageUrl(card.image) ? `<img src="${escapeHtml(safeImageUrl(card.image))}" alt="${escapeHtml(card.name)}${context?.reversed ? ', reversed' : ''}" />` : `<span class="card-no-img">✧</span>`;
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
  const sign = AstrologyEngine.zodiacFromBirthdate ? AstrologyEngine.zodiacFromBirthdate(birth) : AstrologyEngine.zodiacFromDate(birth.slice(5));
  const signInfo = AstrologyEngine.signOf(signToLongitude(sign));
  $('#astroResult').classList.remove('hidden');
  $('#zodiacSymbol').textContent = signInfo.symbol;
  $('#zodiacName').textContent = sign;
  $('#zodiacDates').textContent = zodiacRange(sign) + ' · the usual dates';
  $('#horoscopeText').innerHTML = horoscopeText(sign, APP.horoTab)
    + '<p class="meta-copy">This sign is worked out from the Sun\u2019s real place at midday on your birth date, in your birth year — not from a fixed calendar table. The Sun changes sign at a different hour each year, so if you were born within about a day of a changeover, the hour you were born can still tip it to the neighbouring sign — a birth chart with your birth time settles it.</p>';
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

const SKY_ACCURACY_NOTE = 'Accuracy, plainly: planet places come from a proper ephemeris (Astronomy Engine, built on the VSOP87 series), checked against published values to within about an arcminute for every body across 1900–2050 — far inside the tenth of a degree shown here. A planet within a fraction of a degree of a sign or decan edge can still sit either side of it in truth.';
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
      const locNote = rising.location ? `Location matched: ${rising.location.displayName}.` : 'No birth city entered, so no Rising windows are shown and the planets are worked out for noon Greenwich Mean Time.';
      const tzNote = rising.iana ? ` Time zone: ${rising.iana}.` : '';
      $('#bcTimeNote').textContent = `Chart ID ${result.publicId}. No birth time entered, so the planets are shown for noon${rising.location ? ' where you were born' : ''} and there is no Rising, Midheaven, or houses. The Moon moves about 13 degrees a day, so without a time it can be several degrees off and can even change sign that day; the slow planets barely move. ${rising.rows.length ? 'Each window below names the Rising sign at the middle of that two-hour window — the sign can change inside a window, so treat it as a guide, not a boundary. ' : ''}${locNote}${tzNote} ${SKY_ACCURACY_NOTE}`;
      
      $('#bcRisingRows').innerHTML = rising.rows.map(r => {
        const midpoint = r.midpoint || calculateWindowMidpoint(r.window);
        return `<tr data-midpoint="${escapeHtml(midpoint)}" role="button" tabindex="0" style="cursor:pointer" aria-label="Select rising window ${escapeHtml(r.window)}">
          <td>${escapeHtml(r.window)}</td>
          <td><span class="planet-symbol">${r.symbol}</span>${escapeHtml(r.sign)}</td>
        </tr>`;
      }).join('');

      $('#bcRisingWrap').classList.toggle('hidden', !rising.rows.length);
      result._fallbackHtml = planetsOnlyInterpretation(result.natal);
      $('#bcAiText').innerHTML = '<div class="reading-pending" role="status"><span class="pending-ornament" aria-hidden="true">\u2726</span><p>Reading your chart\u2026</p></div>';
      $('#bcTransitText').innerHTML = `<p><strong>Transit note:</strong> ${escapeHtml(result.transitSummary)}</p><p><strong>Today's energy:</strong> ${escapeHtml(result.today.text)}</p>${transitAspectList(result.aspects)}`;
      const sun = result.natal.find(p=>p.name==='Sun');
      const moon = result.natal.find(p=>p.name==='Moon');
      $('#bcDominants').innerHTML = `<span class="dominant-pill">Sun ${escapeHtml(sun.sign)}</span><span class="dominant-pill">Moon ${escapeHtml(moon.sign)}</span><span class="dominant-pill">Rising unknown</span>`;
      renderPlanetTable(result);
      enhanceChartReading(result);
      return;
    }
    const result = await AstrologyEngine.generateChart({ dateStr, timeStr, city });
    result.publicId = createReadingId();
    APP.currentChart = result; updateChartSummaryToggle();
    $('#bcResult').classList.remove('hidden');
    $('#bcChartView').classList.remove('hidden');
    const locNote = `Location matched: ${result.location.displayName}.${result.location.matchCount > 1 ? ` The place finder found ${result.location.matchCount} places with that name and used the first; if yours is a different one, add the state or country and cast it again.` : ''}`;
    const tzNote = ` Time zone: ${result.iana} (daylight saving handled).`;
    const dstNote = AstrologyEngine.dstNoteFor ? AstrologyEngine.dstNoteFor(dateStr, timeStr, result.iana) : '';
    $('#bcTimeNote').textContent = `Chart ID ${result.publicId}. ${locNote}${tzNote}${dstNote ? ' ' + dstNote : ''} The wheel uses equal houses: twelve 30-degree houses counted from the Rising sign, numbered in the wheel. The Midheaven (MC) is plotted where it actually falls, which with equal houses is usually not the start of the tenth house. ${SKY_ACCURACY_NOTE}`;
    $('#bcWheel').innerHTML = result.wheelSvg;
    result._fallbackHtml = result.interpretation;
    $('#bcAiText').innerHTML = '<div class="reading-pending" role="status"><span class="pending-ornament" aria-hidden="true">\u2726</span><p>Reading your chart\u2026</p></div>';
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
  return `<p><strong>Sun in ${escapeHtml(sun.sign)}</strong> (${sun.degree.toFixed(1)}°) marks your core drive; <strong>Moon in ${escapeHtml(moon.sign)}</strong> (${moon.degree.toFixed(1)}°) shapes your emotional weather.</p><p>Without a birth time the Rising sign, Midheaven, and houses stay unknown, and the Moon above is a noon Moon that can be several degrees from your real one — but your planetary placements lean <strong>${element}</strong>: ${elMeaning}.</p><p>Check the table above for which rising sign matches your birth time, or enter a time and cast again.</p>`;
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
    kind:'chart', publicId: result.publicId, depth:'standard',
    tone:['plain','gentle','direct','lyrical'].includes(window.Ledger?.tone?.()) ? window.Ledger.tone() : 'plain',
    ascendant: result.ascLon == null ? null : AstrologyEngine.signOf(result.ascLon).name,
    midheaven: result.mcLon == null ? null : AstrologyEngine.signOf(result.mcLon).name,
    natal: placements(result.natal), transits: placements(result.transits),
    aspects: (result.aspects || []).slice(0,8).map(x => ({transit:x.transit, aspect:x.aspect, natal:x.natal, orb:Math.round(x.orb*10)/10}))
  });
  // Same rule as tarot: AI is the reading on success; the template is a
  // plainly labelled fallback only, never shown first and swapped.
  $('#bcAiText').innerHTML = text
    ? `<div class="ai-reading main-reading">${paragraphsToHtml(text)}</div>`
    : `<p class="reading-source">Local chart reading \u2014 the AI reading is unavailable right now, so this was woven on your device.</p>${result._fallbackHtml || result.interpretation || ''}`;
  window.VeilFeatures?.onChartCast(result);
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
      <div class="history-entry-spread">${escapeHtml(item.spread?.title || SPREAD_CONFIGS[item.spreadType]?.title || 'Reading')}</div>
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
  // Fan readings have no spread button; single keeps Draw usable after load.
  APP.currentSpread = boardSpreadType(item.spreadType); APP.currentCustomSpread = item.spread || APP.currentCustomSpread;
  renderSpreadCards();
  $('#intentionInput').value = item.intention || '';
  renderSpreadBoard($('#cardsArea'), item.spreadType, item.draws, item.positions || [], item.spread || null);
  // Recompose from structured cards + aiText: pre-layout saved readings get
  // the new presentation, and old stored HTML is never re-shown as-is.
  item.interpretation = composeReadingHtml(item, item.aiText ? 'ai' : 'local');
  $('#readingText').innerHTML = item.interpretation;
  $('#readingPanel').classList.remove('hidden');
  $('#printReadingBtn').classList.remove('hidden');
  $('#shareReadingBtn').classList.remove('hidden');
  $('#copyReadingBtn')?.classList.remove('hidden');
  $('#deeperReadingBtn')?.classList.remove('hidden'); $('#simplerReadingBtn')?.classList.remove('hidden'); window.Ledger?.onReadingReady?.();
  showSection('draws', $('[data-section="draws"]'));
  window.VeilFeatures?.onReadingShown(item);
}

function shareReading(){
  if(!APP.currentReading) return;
  const r = APP.currentReading;
  // Minimal, non-HTML payload: card names and plain text only. The opening
  // browser rebuilds everything from its own bundled deck.
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify({
    v:2, spreadType:r.spreadType, spread:r.spreadType==='custom' ? r.spread : null, publicId:readingIdentifier(r), createdAt:r.createdAt,
    intention:String(r.intention||'').slice(0,500), draws:structuredDraws(r.draws),
    aiText: r.aiText ? String(r.aiText).slice(0,6000) : ''
  }))));
  const url = `${location.origin}${location.pathname}#reading=${payload}`;
  navigator.clipboard?.writeText(url).catch(()=>{});
  alert('Share link copied. The link itself carries your question, the date, the cards, and the reading text, so anyone opening it will see all of that.');
}
function validatedSharedReading(raw){
  if(!raw || typeof raw !== 'object') return null;
  const spreadType = raw.spreadType === 'fan' ? 'single' : raw.spreadType;
  const customV = spreadType === 'custom' ? globalThis.VeilCore?.validateSpread(raw.spread || {}) : null;
  const cfg = spreadType === 'custom'
    ? (customV?.ok ? { n:customV.value.positions.length, positions:customV.value.positions } : null)
    : SPREAD_CONFIGS[spreadType];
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
  const publicId = /^(VEIL|LEDGER)-[A-Z0-9-]{4,24}$/.test(raw.publicId || '') ? raw.publicId : createReadingId();
  const intention = String(raw.intention || '').slice(0,500);
  const reading = { id: crypto.randomUUID(), publicId, createdAt: new Date().toISOString(),
    spreadType, spread: customV?.ok ? customV.value : null, positions: cfg.positions, draws, intention, relationshipContext:null, chartSummary:null, source:'shared', interpretation:'' };
  if(typeof raw.aiText === 'string' && raw.aiText.trim()) reading.aiText = raw.aiText.slice(0,6000);
  reading.interpretation = composeReadingHtml(reading, reading.aiText ? 'ai' : 'local',
    'Local reading — this shared link carried no AI text, so this was woven on your device from the cards themselves.');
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
    renderSpreadBoard($('#cardsArea'), reading.spreadType, reading.draws, reading.positions, reading.spread || null);
    $('#readingText').innerHTML = reading.interpretation;
    $('#readingPanel').classList.remove('hidden');
    ['#printReadingBtn','#shareReadingBtn','#copyReadingBtn','#deeperReadingBtn','#simplerReadingBtn'].forEach(s=>$(s)?.classList.remove('hidden'));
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
  $('#todayEnergyText').innerHTML = `<p><strong>${escapeHtml(energy.title)}</strong></p><p>${escapeHtml(energy.text)}</p><p class="install-note">Save this site to your home screen and your saved readings and favorites will be there even without a connection.</p>`;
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
  el.innerHTML = `<p><strong>${year} turning points, worked out on this device:</strong></p>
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
  link.download = 'the-decan-ledger-sigil.png';
  link.click();
}

function grimoireShell(title, subtitle, bodyContent){
  const baseHref = location.href.split('#')[0];
  return `<!DOCTYPE html><html><head><title>${escapeHtml(title)}</title><base href="${escapeHtml(baseHref)}" /><meta name="viewport" content="width=device-width, initial-scale=1" /><link rel="icon" type="image/svg+xml" href="./assets/favicon.svg" /><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Cinzel+Decorative:wght@400;700&family=Cinzel:wght@400;600&family=EB+Garamond:ital,wght@0,400;0,500;1,400&display=swap" rel="stylesheet"><style>
body{background:#f8f4ec;color:#1b1720;font-family:'EB Garamond',serif;padding:24px}
.no-print{margin:0 auto 18px;max-width:980px;display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.btn{padding:10px 16px;background:#fff;color:#1b1720;border:1px solid #7a6228;border-radius:6px;cursor:pointer;text-align:center}
.btn.active{background:#130d1e;color:#e8c97e;border-color:#c9a84c}
.wrap{max-width:980px;margin:0 auto;background:#fffdf8;border:1px solid #d4c39a;padding:26px;box-shadow:0 10px 30px rgba(20,12,8,.08)}
.grimoire-header{text-align:center;border-bottom:2px double #7a6228;padding-bottom:16px;margin-bottom:24px}
.g-title{font-family:'Cinzel Decorative',serif;font-size:24pt;color:#2a2031;letter-spacing:.1em}
.g-subtitle{font-family:'Cinzel',serif;font-size:9pt;letter-spacing:.3em;color:#7a6228;text-transform:uppercase;margin-top:4px}
.g-date{font-size:10pt;color:#5f5662;font-style:italic;margin-top:6px}
.grimoire-reading-title{font-family:'Cinzel',serif;font-size:9pt;letter-spacing:.2em;color:#7a6228;text-transform:uppercase;text-align:center;margin:18px 0 12px}
.grimoire-reading-text{font-size:11pt;line-height:1.8;color:#1b1720}.grimoire-reading-text p{margin-bottom:.8em}
.grimoire-cards{display:grid;gap:10px;justify-content:center;margin:0 auto 24px;max-width:760px}.grimoire-card-item{text-align:center;min-width:0;position:relative}
.g-number{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border:1px solid #7a6228;border-radius:50%;font-family:'Cinzel',serif;font-size:8pt;margin-bottom:3px;background:#fffdf8}
.grimoire-cards .pos-1{grid-area:p1}.grimoire-cards .pos-2{grid-area:p2}.grimoire-cards .pos-3{grid-area:p3}.grimoire-cards .pos-4{grid-area:p4}.grimoire-cards .pos-5{grid-area:p5}.grimoire-cards .pos-6{grid-area:p6}.grimoire-cards .pos-7{grid-area:p7}.grimoire-cards .pos-8{grid-area:p8}.grimoire-cards .pos-9{grid-area:p9}.grimoire-cards .pos-10{grid-area:p10}
.grimoire-cards.spread-single{grid-template-columns:minmax(0,190px);grid-template-areas:"p1"}
.grimoire-cards.spread-three{grid-template-columns:repeat(3,1fr);grid-template-areas:"p1 p2 p3"}
.grimoire-cards.spread-celtic{grid-template-columns:1fr 1fr 1fr .3fr 1fr;grid-template-areas:". . . . p10" ". p5 . . p10" ". p5 . . p9" "p4 p1 p6 . p9" "p4 p1 p6 . p8" ". p3 . . p8" ". p3 . . p7" ". . . . p7"}
.grimoire-cards.spread-celtic .pos-2{grid-area:p1;align-self:center;z-index:2;width:116%;margin-left:-8%;margin-top:78px}
.grimoire-cards.spread-celtic .pos-2 .g-position{background:#fffdf8;display:inline-block;padding:1px 6px;border:1px solid #7a6228;border-radius:999px}
.grimoire-cards.spread-celtic .g-card-box{min-height:88px}.grimoire-cards.spread-celtic .pos-2 .g-card-box{min-height:40px;background:#fffdf8}
.grimoire-cards.spread-horseshoe{grid-template-columns:repeat(5,1fr);grid-template-areas:". p3 p4 p5 ." "p2 . . . p6" "p1 . . . p7"}
.grimoire-cards.spread-relationship{grid-template-columns:repeat(3,1fr);max-width:560px;grid-template-areas:"p1 . p2" "p4 p3 p5" ". p6 ."}
.grimoire-cards.spread-yesno{grid-template-columns:repeat(4,1fr);grid-template-areas:"p1 p2 p3 p4" ". p5 p5 ."}
.grimoire-cards.spread-yesno .pos-5{justify-self:center;width:72%}
.grimoire-cards{grid-template-columns:repeat(auto-fit,minmax(110px,1fr))}.grimoire-cards.spread-custom,.grimoire-cards.spread-situation,.grimoire-cards.spread-two-paths,.grimoire-cards.spread-work,.grimoire-cards.spread-self,.grimoire-cards.spread-moon-cycle,.grimoire-cards.spread-shadow-work,.grimoire-cards.spread-week,.grimoire-cards.spread-elements,.grimoire-cards.spread-wheel,.grimoire-cards.spread-creative{grid-template-columns:repeat(auto-fit,minmax(110px,1fr))}.grimoire-cards.spread-situation .grimoire-card-item,.grimoire-cards.spread-two-paths .grimoire-card-item,.grimoire-cards.spread-work .grimoire-card-item,.grimoire-cards.spread-self .grimoire-card-item,.grimoire-cards.spread-moon-cycle .grimoire-card-item,.grimoire-cards.spread-shadow-work .grimoire-card-item,.grimoire-cards.spread-week .grimoire-card-item,.grimoire-cards.spread-elements .grimoire-card-item,.grimoire-cards.spread-wheel .grimoire-card-item,.grimoire-cards.spread-creative .grimoire-card-item{grid-area:auto}
.grimoire-reading-text .reading-notes{margin-top:16px}.grimoire-reading-text .reading-notes-title{font-family:'Cinzel',serif;font-size:9pt;letter-spacing:.2em;text-transform:uppercase;color:#7a6228}
.grimoire-reading-text .reading-source{font-style:italic}
.g-position{font-family:'Cinzel',serif;font-size:6.5pt;letter-spacing:.15em;color:#7a6228;text-transform:uppercase;margin-bottom:5px}
.g-card-box{border:1px solid #7a6228;background:#fff8e8;border-radius:6px;padding:8px 6px;margin-bottom:6px;min-height:54px}
.g-card-name{font-family:'Cinzel',serif;font-size:7pt;color:#2a2031;line-height:1.4}.g-card-orient{font-size:6pt;color:#7c2035;font-style:italic;margin-top:2px}
.grimoire-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.grimoire-panel{border:1px solid #d4c39a;background:#fff8e8;padding:12px;border-radius:6px}
.grimoire-footer{text-align:center;margin-top:28px;padding-top:12px;border-top:1px solid #7a6228;font-family:'Cinzel',serif;font-size:7pt;letter-spacing:.2em;color:#7a6228;text-transform:uppercase}
.grimoire-wheel{display:flex;justify-content:center;margin:16px 0}.grimoire-wheel svg{width:min(340px,80vw)!important;height:min(340px,80vw)!important}
.legend{display:flex;justify-content:center;gap:20px;margin:10px 0 14px;font-family:'Cinzel',serif;font-size:8pt;color:#1b1720}.dot{width:10px;height:10px;border-radius:50%;display:inline-block;margin-right:6px;border:1px solid #555}.dot.natal{background:#c9a84c}.dot.transit{background:#4ebec8}
body.print-color{background:#0d0a12;color:#f5ede0}.print-color .wrap{background:#130d1e;border-color:#c9a84c}.print-color .g-title,.print-color .g-card-name{color:#e8c97e}.print-color .grimoire-reading-text,.print-color .legend{color:#f5ede0}.print-color .grimoire-panel,.print-color .g-card-box{background:#1a1226;border-color:#c9a84c}
@media print{.no-print{display:none}body{padding:0;background:#fff!important;color:#111!important}.wrap{box-shadow:none;border-color:#777}.print-color{background:#0d0a12!important;color:#f5ede0!important}.print-color .wrap{background:#130d1e!important;color:#f5ede0!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body class="print-ink"><div class="no-print"><button class="btn" id="printBtn">Print / Save PDF</button><button class="btn active" id="inkBtn">Ink-friendly</button><button class="btn" id="colorBtn">Full color</button><button class="btn" id="closePrintBtn">Close</button></div><div class="wrap"><div class="grimoire-header"><div class="g-title">The Decan Ledger</div><div class="g-subtitle">${escapeHtml(title)}</div><div class="g-date">${escapeHtml(subtitle)}</div></div>${bodyContent}<div class="grimoire-footer">The Decan Ledger · Tarot & Astrology · For personal reflection only</div></div></body></html>`;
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
function grimoireBoardHtml(reading){
  // Same spread class + pos-N areas as the on-screen board, text tiles so
  // ink-friendly print stays ink-friendly. Number, position, name, and
  // orientation are all upright; the Celtic Challenge crosses the Present.
  const type = boardSpreadType(reading.spreadType);
  const positions = reading.positions || SPREAD_CONFIGS[type]?.positions || reading.draws.map((d,i)=>`Card ${i+1}`);
  const items = reading.draws.map((d,i) => `<div class="grimoire-card-item pos-${i+1}">${reading.draws.length>1?`<span class="g-number">${i+1}</span>`:''}<div class="g-position">${escapeHtml(positions[i] || '')}</div><div class="g-card-box"><div class="g-card-name">${escapeHtml(d.card.name)}</div>${d.reversed?'<div class="g-card-orient">↻ Reversed</div>':''}</div></div>`).join('');
  return `<div class="grimoire-cards spread-${type}">${items}</div>`;
}
function readingPrintBody(){
  if(!APP.currentReading) return `<div class="grimoire-reading-text"><p>No reading open yet.</p></div>`;
  return `<div class="grimoire-reading-title">${escapeHtml(APP.currentReading.spread?.title || SPREAD_CONFIGS[APP.currentReading.spreadType]?.title || 'Reading')} · ${escapeHtml(readingIdentifier(APP.currentReading))}</div>${grimoireBoardHtml(APP.currentReading)}<div class="grimoire-reading-title">The Reading</div><div class="grimoire-reading-text">${APP.currentReading.interpretation || $('#readingText').innerHTML || ''}</div>`;
}
function fanPrintBody(){
  if(!APP.currentReading) return `<div class="grimoire-reading-title">Fan Draw</div><div class="grimoire-reading-text"><p>No card drawn yet.</p></div>`;
  return `<div class="grimoire-reading-title">Fan Draw</div>${grimoireBoardHtml(APP.currentReading)}<div class="grimoire-reading-text">${APP.currentReading.interpretation || $('#fanReadingText').innerHTML || ''}</div>`;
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
