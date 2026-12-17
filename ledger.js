// The Decan Ledger — rooms, daily return, runes, Mirror, study, search,
// trust, safety, share image, calendar, AI controls, and the optional
// encrypted journal. Staged 2026-12-17. No accounts, ads, coins, streaks,
// fake readers, or pressure counters. Personal data stays on this device;
// the only network calls in this file are the AI allowance check and the
// enumerated aggregate counters below (no questions, never the safety page).
(function(){
  'use strict';
  const L = globalThis.LedgerCore, C = globalThis.VeilCore, D = globalThis.VeilData;
  const esc = escapeHtml;
  const go = id => showSection(id, null);
  const fmtDate = iso => { const d = new Date(iso); return Number.isFinite(d.getTime())
    ? d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : ''; };
  const byName = name => APP.tarotDeck.find(c => c.name === name);
  function bindGo(root){
    $$('[data-go]', root).forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
  }
  const toolRow = (id, title, desc) =>
    `<button type="button" class="tool-row-card" data-go="${id}"><strong>${esc(title)}</strong><span>${esc(desc)}</span></button>`;
  function download(name, blob){
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // --- Encrypted journal vault ----------------------------------------------
  // When enabled, journal fields live only in one AES-GCM record at rest.
  // Readings in localStorage keep cards/questions/AI text but no journal;
  // decrypted notes exist in memory after unlock. Reading IDs (only) are
  // listed in the vault record so pruning never eats a journaled reading.
  // Limits, plainly: questions and cards are NOT encrypted, a locked
  // journal cannot be searched or exported, and a forgotten passphrase
  // cannot be recovered by anyone.
  const VAULT_KEY = 'ledger.journalVault';
  const vault = {
    record: loadJSON(VAULT_KEY, null), key:null, salt:null, unlocked:false, timer:null, saveTimer:null
  };
  const journalEncrypted = () => Boolean(vault.record);
  const journalLocked = () => journalEncrypted() && !vault.unlocked;
  function journalsOf(list){
    const out = {};
    for(const r of list) if(r.id && r.journal && Object.values(r.journal).some(v => v !== '' && v != null && v !== false))
      out[r.id] = r.journal;
    return out;
  }
  function scheduleVaultSave(list){
    const key = vault.key, salt = vault.salt, journals = journalsOf(list);
    clearTimeout(vault.saveTimer);
    vault.saveTimer = setTimeout(async () => {
      if(!key || !vault.unlocked) return;
      try {
        vault.record = await L.encryptVault(journals, key, salt);
        saveJSON(VAULT_KEY, vault.record);
      } catch(e){
        APP.storageWarning = 'The locked journal could not be saved in this browser. Download a locked backup before closing this tab.';
      }
    }, 200);
  }
  // A linked reading is a whole reading nested inside another, journal
  // and all, so scrubbing only the top level left journal notes readable
  // in saved relationship readings. Scrub every nested copy too.
  function scrubJournal(reading){
    if(!reading || typeof reading !== 'object') return reading;
    const { interpretation, journal, ...rest } = reading;
    const out = { ...rest, journal:null };
    if(out.relationshipContext) out.relationshipContext = {
      first: scrubJournal(out.relationshipContext.first),
      second: scrubJournal(out.relationshipContext.second) };
    return out;
  }
  globalThis.LedgerVault = {
    hasJournalId: id => Boolean(id && vault.record?.ids?.includes(id)),
    scrubJournal,
    prepareReadings(list){
      if(!vault.record) return list.map(({interpretation, ...r}) => r);
      if(vault.unlocked) scheduleVaultSave(list);
      // Locked or unlocked, saved readings never carry journal plain text
      // while the lock exists — top level or nested in a linked reading.
      return list.map(scrubJournal);
    },
    // Clearing saved readings clears the locked journal with them, or the
    // notes would outlive the readings they belonged to.
    clearAll(){
      vault.record = null; vault.key = null; vault.salt = null; vault.unlocked = false;
      clearTimeout(vault.timer); clearTimeout(vault.saveTimer);
      localStorage.removeItem(VAULT_KEY);
    }
  };
  function armAutoLock(){
    clearTimeout(vault.timer);
    const minutes = Number(localStorage.getItem('ledger.autoLock') ?? 10);
    if(vault.unlocked && minutes > 0)
      vault.timer = setTimeout(() => lockJournal('auto'), minutes * 60000);
  }
  ['pointerdown','keydown'].forEach(ev => document.addEventListener(ev, () => { if(vault.unlocked) armAutoLock(); }, { passive:true }));
  function refreshJournalSurfaces(){
    window.VeilFeatures?.renderJournal(); window.VeilFeatures?.renderGrimoire();
    renderHistory(); renderGrimoireRoom(); renderMirror(); renderSettings(); renderTodayRoom();
    if(APP.currentReading) window.VeilFeatures?.renderReadingTools(APP.currentReading);
  }
  async function enableVault(passphrase){
    if(!passphrase || passphrase.length < 8) throw new Error('Use a passphrase of at least 8 characters.');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await L.deriveVaultKey(passphrase, salt);
    vault.record = await L.encryptVault(journalsOf(APP.readings), key, salt);
    saveJSON(VAULT_KEY, vault.record); // ciphertext first, then strip plain text
    vault.key = key; vault.salt = salt; vault.unlocked = true;
    persistReadings(); armAutoLock(); refreshJournalSurfaces();
  }
  async function unlockVault(passphrase){
    const { journals, key, salt } = await L.decryptVault(vault.record, passphrase);
    vault.key = key; vault.salt = salt; vault.unlocked = true;
    for(const r of APP.readings) if(journals[r.id]) r.journal = journals[r.id];
    armAutoLock(); refreshJournalSurfaces();
  }
  function lockJournal(){
    if(!vault.record) return;
    vault.key = null; vault.salt = null; vault.unlocked = false;
    clearTimeout(vault.timer); clearTimeout(vault.saveTimer);
    for(const r of APP.readings){ r.journal = null;
      if(r.relationshipContext) for(const k of ['first','second'])
        if(r.relationshipContext[k]) r.relationshipContext[k].journal = null; }
    refreshJournalSurfaces();
  }
  function disableVault(){
    if(!vault.unlocked) return;
    vault.record = null; vault.key = null; vault.salt = null; vault.unlocked = false;
    localStorage.removeItem(VAULT_KEY);
    persistReadings(); refreshJournalSurfaces();
  }
  function unlockFormHtml(prefix){
    return `<div class="reading-panel"><div class="reading-text">
      <p><strong>Your journal is locked.</strong> Notes are locked on this device with a passphrase only you know. Nobody can recover a forgotten passphrase — not this site, not anyone.</p></div>
      <div class="form-grid tool-form"><div class="form-group">
        <label for="${prefix}Pass">Journal passphrase</label>
        <input type="password" id="${prefix}Pass" autocomplete="current-password"></div></div>
      <p class="storage-warning" id="${prefix}Error" role="alert"></p>
      <div class="result-actions"><button type="button" class="draw-btn" id="${prefix}Unlock">Unlock journal</button></div></div>`;
  }
  function bindUnlock(prefix){
    const run = async () => {
      try { await unlockVault($('#'+prefix+'Pass').value); }
      catch(e){ $('#'+prefix+'Error').textContent = e.message; }
    };
    $('#'+prefix+'Unlock')?.addEventListener('click', run);
    $('#'+prefix+'Pass')?.addEventListener('keydown', e => { if(e.key === 'Enter') run(); });
  }
  function renderJournalLock(el){ el.innerHTML = unlockFormHtml('journal'); bindUnlock('journal'); }

  // --- Safety -----------------------------------------------------------------
  // Verified against the official pages on December 17, 2026:
  // SAMHSA 988 FAQs, Crisis Text Line FAQ, thehotline.org/get-help,
  // rainn.org, findahelpline.com. No tracking of who views any of this.
  function safetyResourcesHtml(){
    return `<div class="safety-resources">
      <p><strong>If you might act on thoughts of harming yourself, or you are in immediate danger, call your local emergency number now (911 in the US).</strong></p>
      <ul class="safety-list">
        <li><strong>988 Suicide &amp; Crisis Lifeline (US)</strong> — call or text <a href="tel:988">988</a>, or chat at <a href="https://988lifeline.org/" target="_blank" rel="noopener">988lifeline.org</a>. Free, 24/7, English and Spanish (press 2, or text AYUDA). Veterans press 1 or text 838255.</li>
        <li><strong>Crisis Text Line (US)</strong> — text <strong>HOME</strong> to <a href="sms:741741?&amp;body=HOME">741741</a> (HOLA for Spanish), 24/7. <a href="https://www.crisistextline.org/about-us/faq/" target="_blank" rel="noopener">crisistextline.org</a></li>
        <li><strong>National Domestic Violence Hotline (US)</strong> — call <a href="tel:+18007997233">1-800-799-7233</a>, text <strong>START</strong> to 88788, or chat at <a href="https://www.thehotline.org/get-help/" target="_blank" rel="noopener">thehotline.org</a>. Internet use can be monitored; the quick-exit button below leaves this site at once.</li>
        <li><strong>RAINN National Sexual Assault Hotline (US)</strong> — call <a href="tel:+18006564673">800-656-4673</a>, text <strong>HOPE</strong> to 64673, or chat at <a href="https://rainn.org/hotline" target="_blank" rel="noopener">rainn.org/hotline</a>. Free, confidential, 24/7, English and Spanish.</li>
        <li><strong>Outside the US</strong> — <a href="https://findahelpline.com" target="_blank" rel="noopener">findahelpline.com</a> is a directory of helplines by country and topic. Check each listing before relying on it — what a helpline costs, when it answers, and how private it is vary. It is a directory, not a crisis service; in immediate danger call your local emergency number.</li>
      </ul>
      <div class="result-actions"><button type="button" class="ghost-btn quick-exit" data-quick-exit>Quick exit</button></div>
      <p class="meta-copy">Checked against the official pages on December 17, 2026. Services change; each organisation's own site is the authority. This page is not in the site’s tallies and is not put in the address bar or remembered as where you left off, but your browser’s own history and the company that puts this site online still see that a page was asked for.</p>
    </div>`;
  }
  function bindQuickExit(root){
    $$('[data-quick-exit]', root).forEach(b => b.addEventListener('click', () => location.replace('https://www.google.com/')));
  }
  // Returns true when the draw must pause. Crisis: no reading about
  // self-harm intent, full stop. Abuse: resources first, then the
  // visitor's own choice. Ordinary grief never reaches either branch.
  function safetyGate(text, container, continueFn){
    const kind = L.classifySafety(text).kind;
    if(kind === 'none' || !container) return false;
    if(kind === 'crisis'){
      container.innerHTML = `<div class="reading-panel safety-panel" role="alert" tabindex="-1" id="safetyPanel">
        <div class="reading-text"><p><strong>Pausing here.</strong> What you wrote sounds like you may be thinking about harming yourself. Cards are not the right tool for that, and this site will not do a reading about it. A person is.</p></div>
        ${safetyResourcesHtml()}
        <p class="meta-copy">When things are steadier, the deck will still be here, and an ordinary question about grief, work, or a hard season is always welcome.</p></div>`;
    } else {
      container.innerHTML = `<div class="reading-panel safety-panel" role="alert" tabindex="-1" id="safetyPanel">
        <div class="reading-text"><p><strong>Before the cards:</strong> what you wrote sounds like someone may be hurting or controlling you. That is not your fault, and there are people whose whole job is this.</p></div>
        ${safetyResourcesHtml()}
        <div class="result-actions"><button type="button" class="ghost-btn" id="safetyContinue">I have seen this — continue with my reading</button></div></div>`;
      $('#safetyContinue', container)?.addEventListener('click', () => { container.innerHTML=''; continueFn?.(); });
    }
    bindQuickExit(container);
    $('#safetyPanel', container)?.focus();
    return true;
  }
  // The server can also stop a request (a linked reading, a custom spread
  // label, or wording the local check missed). Its support text is never
  // treated as a reading; the same date-stamped local resources are shown.
  function showServerSafety(category){
    const container = $('#safetyNotice') || $('#readSafety');
    if(!container) return;
    container.innerHTML = `<div class="reading-panel safety-panel" role="alert" tabindex="-1" id="safetyPanel">
      <div class="reading-text"><p><strong>Pausing here.</strong> ${category === 'abuse'
        ? 'What you wrote sounds like someone may be hurting or controlling you. That is not your fault, and AI was not used for this question.'
        : 'Cards are not the right tool for this, and this site will not do a reading about it. A person is.'}</p></div>
      ${safetyResourcesHtml()}</div>`;
    bindQuickExit(container);
    $('#safetyPanel', container)?.focus();
  }

  // --- Aggregate counters -----------------------------------------------------
  // Exactly the contract in docs/server-gates.md: one enumerated event and
  // its one enumerated dimension, validated here as well as server-side so
  // a bug cannot send free text. No cookies, no identifier, no question, no
  // cards, and no safety page value exists to send. Offline sends nothing,
  // a safety-classified question sends nothing, and every failure is silent
  // (including the 503 while counters are not configured).
  const ANALYTICS_PAGES = ['home','today','read','grimoire','learn','trust','help','privacy','terms','card','spread','moon','wheel','runes','chart','search','settings','other'];
  const ANALYTICS_CODES = ['ai_unavailable','capped','bot_check','invalid_output','offline','data_error','render_error','unknown'];
  const SECTION_PAGE = { 'today-room':'today', today:'today', astrology:'moon',
    'read-room':'read', draws:'read', physical:'read', fan:'read', runes:'runes',
    birthchart:'chart', builder:'spread', sigil:'other', 'grimoire-room':'grimoire',
    journal:'grimoire', grimoire:'grimoire', mirror:'grimoire', favorites:'grimoire',
    'learn-room':'learn', library:'card', reference:'learn', study:'learn',
    trust:'trust', search:'search', settings:'settings' };
  let pageTracked = false;
  function track(event, key, value){
    const spreads = [...Object.keys(SPREAD_CONFIGS), 'fan', 'custom'];
    const ok = (event === 'page_view' && key === 'page' && ANALYTICS_PAGES.includes(value))
      || (['reading_started','reading_finished'].includes(event) && key === 'spreadType' && spreads.includes(value))
      || (['local_fallback','cap_hit','error'].includes(event) && key === 'code' && ANALYTICS_CODES.includes(value));
    if(!ok || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    try {
      fetch('/api/analytics', { method:'POST', headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({ event, [key]:value }), keepalive:true }).catch(() => {});
    } catch(e){ /* counters never break a reading */ }
  }
  function trackSection(id){
    if(id === 'safety' || !SECTION_PAGE[id]) return; // the safety page is never counted
    pageTracked = true;
    track('page_view', 'page', SECTION_PAGE[id]);
  }
  function trackReading(event, reading){
    if(!reading || L.classifySafety(reading.intention || '').kind !== 'none') return;
    track(event, 'spreadType', reading.spreadType);
  }
  const trackFallback = code => track('local_fallback', 'code',
    ({ capped:'capped', 'bot-check':'bot_check', 'invalid-output':'invalid_output',
       offline:'offline', 'ai-disabled':'ai_unavailable', 'ai-unavailable':'ai_unavailable',
       unavailable:'ai_unavailable' })[code] || 'unknown');

  function renderSafety(){
    const el = $('#safetyContent'); if(!el) return;
    el.innerHTML = `<div class="reading-panel"><div class="reading-text">
      <p>Tarot is for reflection. It is not crisis care, medical care, legal advice, or a safety plan, and nothing here should delay getting a person involved.</p></div>
      ${safetyResourcesHtml()}</div>`;
    bindQuickExit(el);
  }

  // --- Age gate (shown at load; safety reachable before attesting) -------------
  (function ageGate(){
    const gate = $('#ageGate'); if(!gate) return;
    if(localStorage.getItem('ledger.age18') === 'yes') return;
    gate.classList.remove('hidden');
    document.body.classList.add('gate-open');
    $('#ageConfirmBtn')?.addEventListener('click', () => {
      localStorage.setItem('ledger.age18','yes');
      gate.classList.add('hidden'); document.body.classList.remove('gate-open');
    });
    $('#ageSafetyBtn')?.addEventListener('click', () => {
      const box = $('#ageSafetyContent');
      box.innerHTML = safetyResourcesHtml(); box.classList.remove('hidden'); bindQuickExit(box);
    });
    $('#ageConfirmBtn')?.focus();
  })();

  // --- Today --------------------------------------------------------------------
  function renderTodayRoom(){
    const el = $('#todayRoomContent'); if(!el || !APP.tarotDeck.length) return;
    const now = new Date();
    const daily = L.dailyIndex('card', APP.tarotDeck.length, now);
    const card = APP.tarotDeck[daily.index];
    const phase = AstrologyEngine.moonPhase(now);
    const sky = AstrologyEngine.getPlanetSet(now);
    const num = L.universalDay(now);
    const due = journalLocked() ? [] : C.journalDue(APP.readings);
    const draft = window.VeilFeatures?._store().resume.physical;
    const hasDraft = draft?.entries?.some(e => e.card);
    const last = APP.readings[0];
    // Almanac entry line + margin math: real local date and the same
    // computed Sun decan the header wheel lights. Nothing invented.
    const dayOfYear = Math.floor((new Date(now.getFullYear(),now.getMonth(),now.getDate())
      - new Date(now.getFullYear(),0,0)) / 86400000);
    const daysInYear = ((now.getFullYear()%4===0 && now.getFullYear()%100!==0) || now.getFullYear()%400===0) ? 366 : 365;
    const entryDate = now.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'});
    const decan = window.LedgerBrand?.currentDecan(now);
    el.innerHTML = `
      <p class="entry-line"><span>${esc(entryDate)}</span><span>Day ${dayOfYear} of ${daysInYear}</span></p>
      <div class="daily-panel">
        <div class="daily-card-art">${safeImageUrl(card.image)
          ? `<img src="${esc(safeImageUrl(card.image))}" alt="${esc(card.name)}" />` : '<span aria-hidden="true">✦</span>'}</div>
        <div>
          <p class="meta-copy">Today's card · ${esc(L.localDateKey(now))}</p>
          <h2 class="daily-card-name">${esc(card.name)}</h2>
          <p>${esc(card.meaning_up)}</p>
          <p class="meta-copy">${esc(D.LONG_DESCRIPTIONS[card.name] || card.desc || '')}</p>
          ${decan ? `<p class="margin-math">36 decans × 10° = 360°<br>Sun at ${decan.longitude.toFixed(1)}° · decan ${decan.index+1} of 36</p>` : ''}
          <details class="grimoire-details"><summary>Why this card?</summary><div class="tool-body">
            <p>${esc(daily.method)} It is a shared daily focus, not a personal prophecy, and missing a day costs nothing.</p>
          </div></details>
          <div class="result-actions daily-actions">
            <button type="button" class="draw-btn" id="todayDraw">Draw a reading · 3 cards</button>
            <button type="button" class="ghost-btn" id="todayCardOpen">About this card</button>
          </div>
        </div>
      </div>
      <div class="today-facts">
        <div class="home-card static"><strong>${esc(phase.name)}</strong>
          <span>Moon about ${phase.age.toFixed(1)} days old in ${esc(sky.find(p=>p.name==='Moon')?.sign || '')}. ${esc(seasonForDate(now)[1])} season, Sun in ${esc(sky.find(p=>p.name==='Sun')?.sign || '')}.</span>
          <button type="button" class="mini-btn" data-go="today">Today in the sky</button></div>
        <div class="home-card static"><strong>Day number ${num.value}</strong>
          <span>${esc(num.note)}</span>
          <span class="meta-copy">${esc(num.steps.join('; '))}. ${esc(num.method)}</span></div>
      </div>
      ${due.length || hasDraft || last || journalLocked() ? `<div class="resume-panel"><h3 class="reading-notes-title">Pick up where you left off</h3>
        ${journalLocked() ? '<p>Your journal is locked. <button type="button" class="mini-btn" data-go="journal">Unlock it</button></p>' : ''}
        ${due.length ? `<p>${due.length} journal ${due.length===1?'reading is':'readings are'} ready to revisit. <button type="button" class="mini-btn" data-go="journal">Open journal</button></p>` : ''}
        ${hasDraft ? '<p>A physical reading is half entered. <button type="button" class="mini-btn" data-go="physical">Finish it</button></p>' : ''}
        ${last ? `<p>Last reading: ${esc(last.spread?.title || SPREAD_CONFIGS[last.spreadType]?.title || 'Reading')}, ${esc(fmtDate(last.createdAt))}. <button type="button" class="mini-btn" id="todayResume">Open it</button></p>` : ''}
      </div>` : ''}
      <details class="grimoire-details"><summary>Personal day number (optional, not saved)</summary><div class="tool-body">
        <div class="form-grid tool-form"><div class="form-group"><label for="personalBirth">Birth date</label>
        <input type="date" id="personalBirth"></div></div>
        <div class="result-actions"><button type="button" class="ghost-btn" id="personalBtn">Work it out here</button></div>
        <p id="personalOut" aria-live="polite"></p>
      </div></details>
      <details class="grimoire-details"><summary>Moon and Wheel calendar file</summary><div class="tool-body">
        <p>New and full Moons for twelve months, plus the eight festivals, as one calendar file you can add to your calendar. Moon times are worked out from this site's Sun and Moon longitudes (within a few minutes of published 2026 moments when checked; allow about half an hour, not observatory grade); equinoxes and solstices to roughly ten minutes; fixed festivals keep their common dates. Each event says how its time was worked out.</p>
        <div class="result-actions"><button type="button" class="ghost-btn" id="calendarBtn">Download calendar file</button></div>
      </div></details>
      <p class="meta-copy center">No account. Your journal stays on this device. The whole reading is free.</p>`;
    bindGo(el);
    $('#todayDraw').addEventListener('click', () => {
      APP.currentSpread = 'three'; APP.currentCustomSpread = null;
      renderSpreadCards(); window.VeilFeatures?.renderCustomSpreads();
      $('#intentionInput').value = '';
      go('draws'); drawSpread();
    });
    $('#todayCardOpen').addEventListener('click', () => openCardModal(card));
    $('#todayResume')?.addEventListener('click', () => loadSavedReading(APP.readings[0].id));
    $('#personalBtn').addEventListener('click', () => {
      const r = L.personalDay($('#personalBirth').value, new Date());
      $('#personalOut').textContent = r ? `Personal day ${r.value}. ${r.note} (${r.steps.join('; ')}. ${r.method})`
        : 'Pick a birth date first. It is used here and not saved.';
    });
    $('#calendarBtn').addEventListener('click', downloadCalendar);
  }
  function downloadCalendar(){
    const now = new Date();
    const elongation = date => {
      const sky = AstrologyEngine.getPlanetSet(date);
      return ((sky.find(p=>p.name==='Moon').lon - sky.find(p=>p.name==='Sun').lon) % 360 + 360) % 360;
    };
    const moons = L.moonEvents(now, 12, elongation).map(e => ({
      uid:e.uid, title:e.kind, date:e.date, allDay:false,
      description:`The Decan Ledger. ${e.method}` }));
    const wheel = [...L.wheelEvents(now.getFullYear(), AstrologyEngine.seasonInstants),
      ...L.wheelEvents(now.getFullYear()+1, AstrologyEngine.seasonInstants)]
      .filter(e => new Date(e.date) >= new Date(now.getFullYear(), now.getMonth(), now.getDate()));
    download('the-decan-ledger-moon-and-wheel.ics',
      new Blob([L.buildIcs([...moons, ...wheel], now)], { type:'text/calendar' }));
  }

  // --- Rooms ----------------------------------------------------------------------
  function renderReadRoom(){
    const el = $('#readRoomContent'); if(!el) return;
    el.innerHTML = `
      <div class="quick-panel">
        <label for="readQuestion">A question, if you have one <span class="meta-copy">(optional)</span></label>
        <input id="readQuestion" maxlength="500" placeholder="What is on your mind?" autocomplete="off">
        <div id="readSafety"></div>
        <div class="result-actions">
          <button type="button" class="draw-btn" id="readQuick">Quick reading · 3 cards</button>
          <button type="button" class="ghost-btn" data-go="draws">All spreads</button>
        </div>
        <p class="meta-copy">Past, present, future. Reversals happen 33 times in 100 and are explained where they land.</p>
      </div>
      <h3 class="reading-notes-title">Other ways in</h3>
      <div class="tool-list">
        ${toolRow('physical','Enter physical cards','Your real deck, first-class')}
        ${toolRow('fan','Fan draw','Touch the card that calls')}
        ${toolRow('runes','Runes','24 Elder Futhark, daily or drawn')}
        ${toolRow('birthchart','Birth chart','Natal sky and today\u2019s transits')}
        ${toolRow('builder','Spread builder','Make and share your own spread')}
        ${toolRow('sigil','Sigil forge','An intention, drawn as a symbol')}
      </div>`;
    bindGo(el);
    $('#readQuick').addEventListener('click', () => {
      const q = $('#readQuestion').value.trim();
      if(safetyGate(q, $('#readSafety'), () => startQuick(q, true))) return;
      startQuick(q, false);
    });
    function startQuick(q, bypass){
      APP.currentSpread = 'three'; APP.currentCustomSpread = null;
      renderSpreadCards(); window.VeilFeatures?.renderCustomSpreads();
      $('#intentionInput').value = q;
      go('draws'); drawSpread(bypass ? { safetyBypass:true } : undefined);
    }
  }
  function renderGrimoireRoom(){
    const el = $('#grimoireRoomContent'); if(!el) return;
    el.innerHTML = `
      <div class="tool-list">
        ${toolRow('journal','Outcome journal', journalLocked() ? 'Locked — unlock to read or write' : 'What you thought, and what actually happened')}
        ${toolRow('mirror','The Mirror','Your patterns, counted on this device, with caveats')}
        ${toolRow('favorites','Favorites','Saved cards and reference entries')}
        ${toolRow('grimoire','Download and backup','A restorable file, plain text, print, or a locked backup')}
        ${toolRow('settings','Journal lock', journalEncrypted() ? (journalLocked() ? 'Lock on, locked' : 'Lock on, unlocked') : 'Optional passphrase lock')}
      </div>
      <details class="grimoire-details"><summary>Printable sheets</summary><div class="tool-body">
        <div class="form-grid tool-form"><div class="form-group"><label for="sheetSpread">Spread</label>
          <select id="sheetSpread">${Object.entries(SPREAD_CONFIGS).map(([k,v]) =>
            `<option value="${esc(k)}">${esc(v.title)} (${v.n})</option>`).join('')}</select></div></div>
        <div class="result-actions">
          <button type="button" class="ghost-btn" id="printSpreadSheet">Blank spread sheet</button>
          <button type="button" class="ghost-btn" id="printJournalSheet">Journal sheet</button>
        </div>
        <p class="meta-copy">Ink-friendly pages for a real deck and a real pen. Nothing personal is printed unless you write it.</p>
      </div></details>`;
    bindGo(el);
    $('#printSpreadSheet').addEventListener('click', () => {
      const cfg = SPREAD_CONFIGS[$('#sheetSpread').value];
      $('#printSheet').innerHTML = `<div class="grimoire-reading-title">${esc(cfg.title)} — blank sheet</div>
        <p>Question: ________________________________________________________________</p>
        <p>Date: __________________ &nbsp; Deck: __________________ &nbsp; Moon: __________________</p>
        ${cfg.positions.map((pos,i) => `<div class="grimoire-panel" style="margin:10px 0">
          <strong>${i+1}. ${esc(pos)}</strong>
          <p>Card: ______________________________________ &nbsp; Upright / reversed</p>
          <p>First notice: ___________________________________________________________</p>
          <p>________________________________________________________________________</p></div>`).join('')}
        <p>What would count as this playing out?</p><p>________________________________________________________________________</p>
        <p>Revisit on: __________________</p>`;
      printSection('printSheet', `${cfg.title} sheet`);
    });
    $('#printJournalSheet').addEventListener('click', () => {
      $('#printSheet').innerHTML = `<div class="grimoire-reading-title">Outcome journal sheet</div>
        ${Array.from({length:4}, () => `<div class="grimoire-panel" style="margin:12px 0">
          <p>Date: ________________ Spread: ________________ Cards: ________________________________</p>
          <p>Question: ________________________________________________________________________</p>
          <p>First impression, before meanings: __________________________________________________</p>
          <p>What would count as it playing out? ________________________________________________</p>
          <p>Revisit on: ____________ Outcome: played out / partly / did not / unclear</p>
          <p>What actually happened: ___________________________________________________________</p></div>`).join('')}`;
      printSection('printSheet', 'Journal sheet');
    });
  }
  function renderLearnRoom(){
    const el = $('#learnRoomContent'); if(!el) return;
    el.innerHTML = `<div class="brand-thistle-wrap">${window.LedgerBrand?.thistleSvg() || ''}</div><div class="tool-list">
      ${toolRow('study','Study path, practice, glossary','Six short steps and calm repetition')}
      ${toolRow('library','Card library','All 78, with decans and correspondences')}
      ${toolRow('reference','Reference','Candles, crystals, herbs, oils, deities')}
      ${toolRow('runes','Runes','The 24, and what each name means')}
      ${toolRow('astrology','Daily astrology','Sign, Moon phase, turning points')}
      ${toolRow('trust','How it works','Math, randomness, AI, privacy, uncertainty')}
    </div>`;
    bindGo(el);
  }

  // --- Question help and AI controls ----------------------------------------------
  const tone = () => L.TONES.includes(localStorage.getItem('ledger.tone')) ? localStorage.getItem('ledger.tone') : 'plain';
  let allowance = null, allowanceState = 'unknown';
  function allowanceText(){
    if(window.VeilFeatures?.aiEnabled && !window.VeilFeatures.aiEnabled())
      return 'AI is switched off in your Settings, so readings are made on this device only and nothing is sent for a reading. The full local reading is always free.';
    if(typeof navigator !== 'undefined' && navigator.onLine === false)
      return 'No connection: readings made on this device, the journal, and what this browser has already saved still work. AI, place lookup, and card art you have not seen yet may need a connection.';
    if(allowanceState === 'ok' && allowance){
      if(allowance.disabled) return 'AI is switched off right now, so readings are made on this device, free.';
      if(allowance.globalCapped && !allowance.visitorCapped)
        return 'The whole site has used its small daily AI budget ($0.25), even though you may have tries left. Readings are made on this device until the limits reset at midnight Greenwich Mean Time.';
      if(allowance.capped || allowance.remaining <= 0)
        return `Your 10 AI tries for today are used up (${allowance.used} of ${allowance.limit}). Readings are made on this device until the limits reset at midnight Greenwich Mean Time.`;
      return `AI tries today: ${allowance.remaining} of ${allowance.limit} left, and the whole site shares a $0.25 daily budget. Both reset at midnight Greenwich Mean Time. Drawing, the fan, physical cards, and casting a chart each try AI on their own unless there is no connection or a limit is reached. You can switch AI off in Settings; then readings are made on this device only.`;
    }
    if(APP.lastAiError?.code === 'bot-check')
      return 'This site\u2019s own pace check slowed that down — too many tries too fast. Readings made on this device work as usual; pause a moment before AI is tried again.';
    return 'AI is limited each day (10 tries per visitor and $0.25 for the whole site, resetting at midnight Greenwich Mean Time); how many are left shows here when the site answers. Drawing, the fan, physical cards, and casting a chart each try AI on their own. You can switch AI off in Settings; then readings are made on this device only.';
  }
  async function refreshAllowance(){
    if(window.VeilFeatures?.aiEnabled && !window.VeilFeatures.aiEnabled()){
      allowanceState = 'off'; const el0 = $('#aiAllowance'); if(el0) el0.textContent = allowanceText(); return;
    }
    try {
      const res = await fetch('/api/ai-allowance', { headers:{ 'Accept':'application/json' } });
      if(!res.ok) throw new Error('no answer');
      allowance = await res.json(); allowanceState = 'ok';
    } catch(e){ allowanceState = 'unavailable'; }
    const el = $('#aiAllowance'); if(el) el.textContent = allowanceText();
  }
  function renderAiControls(){
    const q = $('#questionTools'), a = $('#aiControls'); if(!q || !a) return;
    q.innerHTML = `<div class="tool-row question-help">
        <button type="button" class="mini-btn" id="refineBtn">Help me phrase it</button>
        <button type="button" class="mini-btn" id="suggestBtn">Suggest a spread</button>
      </div><div id="questionHelpOut" aria-live="polite"></div>`;
    a.innerHTML = `<div class="ai-controls">
        <div class="form-group"><label for="aiTone">Reading tone</label>
          <select id="aiTone">${L.TONES.map(t => `<option value="${t}" ${tone()===t?'selected':''}>${t[0].toUpperCase()+t.slice(1)}</option>`).join('')}</select></div>
        <p class="meta-copy" id="aiAllowance" role="status">${esc(allowanceText())}</p>
      </div>`;
    $('#aiTone').addEventListener('change', e => localStorage.setItem('ledger.tone', e.target.value));
    $('#refineBtn').addEventListener('click', () => {
      const r = L.refineQuestion($('#intentionInput').value);
      $('#questionHelpOut').innerHTML = `<div class="resume-panel">
        <p><strong>Your original:</strong> ${esc(r.original || '(nothing yet)')}</p>
        ${r.suggestions.map((s,i) => `<p><strong>${esc(s.label)}:</strong> ${esc(s.text)}<br>
          <span class="meta-copy">${esc(s.why)}</span>
          <button type="button" class="mini-btn" data-refine="${i}">Use this</button></p>`).join('')}
        <p class="meta-copy">${esc(r.note)}</p></div>`;
      $$('[data-refine]').forEach(b => b.addEventListener('click', () => {
        $('#intentionInput').value = r.suggestions[Number(b.dataset.refine)].text;
      }));
    });
    $('#suggestBtn').addEventListener('click', () => {
      const s = L.suggestSpread($('#intentionInput').value);
      APP.currentSpread = s.spread; APP.currentCustomSpread = null;
      renderSpreadCards(); window.VeilFeatures?.renderCustomSpreads();
      $('#questionHelpOut').innerHTML = `<div class="resume-panel"><p><strong>${esc(SPREAD_CONFIGS[s.spread].title)}</strong> selected. ${esc(s.why)}</p>
        <p class="meta-copy">${esc(s.method)}</p></div>`;
    });
  }

  // --- Shareable reading image -------------------------------------------------------
  function renderShareTools(){
    const el = $('#readingShareTools'); if(!el) return;
    if(!APP.currentReading){ el.innerHTML=''; return; }
    el.innerHTML = `<div class="share-tools">
      <button type="button" class="ghost-btn" id="shareImageBtn">Download reading image</button>
      <label class="share-opt"><input type="checkbox" id="shareIncludeIntention"> Include my question (off by default)</label>
      <p class="meta-copy">The image carries the title, date, cards, and positions, and your question only if you tick the box. Journal notes are never in it.</p>
    </div>`;
    $('#shareImageBtn').addEventListener('click', () => {
      const r = APP.currentReading;
      const model = L.shareModel(r, {
        includeIntention: $('#shareIncludeIntention').checked,
        title: r.spread?.title || SPREAD_CONFIGS[r.spreadType]?.title || 'Tarot reading' });
      drawShareImage(model);
    });
  }
  function drawShareImage(m){
    const canvas = document.createElement('canvas');
    canvas.width = 1080; canvas.height = 1350;
    const x = canvas.getContext('2d');
    x.fillStyle = '#130d1e'; x.fillRect(0,0,1080,1350);
    x.strokeStyle = '#c9a84c'; x.lineWidth = 3; x.strokeRect(36,36,1008,1278);
    x.textAlign = 'center'; x.fillStyle = '#e8c97e';
    x.font = '54px Georgia, serif'; x.fillText(m.brand, 540, 130);
    x.font = '34px Georgia, serif'; x.fillStyle = '#f5ede0'; x.fillText(m.title, 540, 195);
    x.font = '24px Georgia, serif'; x.fillStyle = '#c8a75a';
    x.fillText(`${m.date}${m.publicId ? ' · ' + m.publicId : ''}`, 540, 240);
    let y = 310;
    const wrap = (text, font, color, max=920, lh=36) => {
      x.font = font; x.fillStyle = color;
      const words = String(text).split(/\s+/); let line='';
      for(const w of words){
        if(x.measureText(line + ' ' + w).width > max && line){ x.fillText(line,540,y); y+=lh; line=w; }
        else line = line ? line+' '+w : w;
      }
      if(line){ x.fillText(line,540,y); y+=lh; }
    };
    if(m.intention){ wrap(`“${m.intention}”`, 'italic 28px Georgia, serif', '#f5ede0'); y += 18; }
    const step = Math.min(92, Math.floor((1120 - y) / Math.max(1, m.draws.length)));
    m.draws.forEach((d,i) => {
      x.font = '22px Georgia, serif'; x.fillStyle = '#c8a75a';
      x.fillText(`${i+1} · ${d.position.toUpperCase()}`, 540, y);
      x.font = `${step < 70 ? 30 : 38}px Georgia, serif`; x.fillStyle = '#f5ede0';
      x.fillText(`${d.card}${d.reversed ? ' · reversed' : ''}`, 540, y + Math.min(42, step - 18));
      y += step;
    });
    x.font = '22px Georgia, serif'; x.fillStyle = '#c8a75a';
    x.fillText(m.footer, 540, 1270);
    canvas.toBlob(b => download('the-decan-ledger-reading.png', b), 'image/png');
  }

  // --- Runes ---------------------------------------------------------------------------
  function runeCardHtml(item, label){
    const r = item.rune;
    return `<article class="rune-card">
      <p class="meta-copy">${esc(label)}</p>
      <div class="rune-glyph ${item.reversed ? 'rune-reversed' : ''}" aria-hidden="true">${esc(r.glyph)}</div>
      <h3>${esc(r.name)}${item.reversed ? ' · reversed' : ''}</h3>
      <p class="meta-copy">${r.modern ? 'Modern addition — not an Elder Futhark rune' : `${esc(r.aett)}'s aett · sound ${esc(r.sound)} · “${esc(r.literal)}”`}</p>
      <p>${esc(item.reversed && r.reversed ? r.reversed : r.meaning)}</p>
    </article>`;
  }
  function renderRunes(){
    const el = $('#runesContent'); if(!el) return;
    const daily = L.dailyIndex('rune', L.RUNES.length, new Date());
    el.innerHTML = `
      <div class="rune-grid">${runeCardHtml({ rune:L.RUNES[daily.index], reversed:false }, "Today's rune")}</div>
      <p class="meta-copy center">${esc(daily.method)}</p>
      <div class="result-actions">
        <button type="button" class="draw-btn" id="runeThree">Draw three runes</button>
        <button type="button" class="ghost-btn" id="runeOne">Draw one</button>
      </div>
      <details class="grimoire-details"><summary>Draw options</summary><div class="tool-body">
        <label class="share-opt"><input type="checkbox" id="runeReversals"> Allow reversed runes</label>
        <p class="meta-copy">Many readers use no rune reversals at all, so this starts off. When on, only runes whose glyph actually changes upside down can land reversed (33 in 100); Gebo, Isa, Sowilo and the other symmetrical runes have no reversed form.</p>
        <label class="share-opt"><input type="checkbox" id="runeBlank"> Include the blank rune (modern addition)</label>
        <p class="meta-copy">The blank rune is not in the Elder Futhark. It is a modern invention, labelled as one wherever it appears.</p>
      </div></details>
      <div id="runeResult" aria-live="polite"></div>
      <details class="grimoire-details"><summary>All 24 Elder Futhark runes</summary><div class="tool-body">
        <div class="rune-grid">${L.RUNES.map(r => runeCardHtml({ rune:r, reversed:false }, r.aett + "'s aett")).join('')}</div>
        <p class="meta-copy">Literal names are reconstructed glosses and several are genuinely uncertain (Kenaz, Algiz, Perthro, and the sound of Eihwaz among them); the family names are later labels, and reading runes for divination this way is a modern practice, not a recovered ancient one. Meanings here are original and plain, not copied from a book.</p>
      </div></details>`;
    const draw = n => {
      const items = L.drawRunes(n, {
        reversals: $('#runeReversals').checked,
        includeModernBlank: $('#runeBlank').checked });
      const labels = n === 1 ? ['Your rune'] : ['What was','What is','What may come'];
      $('#runeResult').innerHTML = `<div class="rune-grid">${items.map((it,i) => runeCardHtml(it, labels[i])).join('')}</div>
        <p class="meta-copy center">Drawn at random on this device, no rune repeated. Runes are not saved to the journal yet.</p>`;
    };
    $('#runeOne').addEventListener('click', () => draw(1));
    $('#runeThree').addEventListener('click', () => draw(3));
  }

  // --- Mirror -----------------------------------------------------------------------------
  function renderMirror(){
    const el = $('#mirrorContent'); if(!el) return;
    if(journalLocked()){
      el.innerHTML = `<p>The Mirror counts journal outcomes too, so it waits until the journal is unlocked.</p>`;
      el.innerHTML += unlockFormHtml('mirror'); bindUnlock('mirror'); return;
    }
    const m = L.mirrorStats(APP.readings, name => C.meta(name));
    if(!m.readings){ el.innerHTML = '<div class="reading-panel"><p>No readings yet. The Mirror needs something to count, and it will be honest about small numbers when it has them.</p></div>'; return; }
    const rows = list => list.map(x => `<tr><td>${esc(x.name)}</td><td>${x.count}</td></tr>`).join('');
    el.innerHTML = `
      <p><strong>${m.readings}</strong> readings · <strong>${m.draws}</strong> cards drawn or entered · <strong>${m.journaled}</strong> with journal notes.</p>
      ${m.caveats.map(c => `<p class="meta-copy">${esc(c)}</p>`).join('')}
      <h3 class="reading-notes-title">Most frequent cards</h3>
      <div class="table-wrap"><table class="veil-table"><caption>Expected per card if chance ruled: ${m.draws} ÷ 78 = ${m.expectedPerCard.toFixed(2)}</caption>
      <thead><tr><th>Card</th><th>Times</th><th>Share</th><th>Vs expected</th></tr></thead><tbody>
      ${m.cards.map(c => `<tr><td>${esc(c.name)}</td><td>${c.count}</td><td>${(c.share*100).toFixed(1)}%</td><td>${c.vsExpected.toFixed(1)}×</td></tr>`).join('')}
      </tbody></table></div>
      <p>Reversed: <strong>${m.reversed} of ${m.draws}</strong> (${(m.reversalRate*100).toFixed(1)}%; this site draws 33 in 100, physical decks vary).
      Major Arcana: <strong>${m.majors} of ${m.draws}</strong> (${(m.majorRate*100).toFixed(1)}%; a full deck is 22/78 = ${(m.expectedMajorRate*100).toFixed(1)}%).</p>
      <div class="mirror-grid">
        <div><h3 class="reading-notes-title">Suits</h3><div class="table-wrap"><table class="veil-table"><tbody>${rows(m.suits)}</tbody></table></div></div>
        <div><h3 class="reading-notes-title">Spreads used</h3><div class="table-wrap"><table class="veil-table"><tbody>${m.spreads.map(x => `<tr><td>${esc(SPREAD_CONFIGS[x.name]?.title || x.name)}</td><td>${x.count}</td></tr>`).join('')}</tbody></table></div></div>
        <div><h3 class="reading-notes-title">Outcomes judged</h3>${m.outcomes.length
          ? `<div class="table-wrap"><table class="veil-table"><tbody>${rows(m.outcomes)}</tbody></table></div>`
          : '<p class="meta-copy">None judged yet. Outcomes are the part that teaches.</p>'}</div>
      </div>
      <h3 class="reading-notes-title">Cards that keep meeting</h3>
      ${m.pairs.length ? `<div class="table-wrap"><table class="veil-table"><caption>Pairs in the same reading, more than once</caption><tbody>${rows(m.pairs)}</tbody></table></div>`
        : '<p class="meta-copy">No pair has repeated yet.</p>'}
      <p class="meta-copy">${esc(m.method)}</p>`;
  }

  // --- Search and tutor ---------------------------------------------------------------------
  function referenceEntries(){
    const out = [];
    const ref = APP.data?.reference || {};
    (ref.candles || []).forEach(i => out.push({ kind:'reference', refKind:'candles', id:i.color, title:`${i.color} candle`, body:i.properties || '', source:'Reference · Candles' }));
    ['crystals','herbs','oils'].forEach(k => (ref[k] || []).forEach(i =>
      out.push({ kind:'reference', refKind:k, id:i.name, title:i.name, body:[i.properties,i.zodiac,i.planet,i.element].filter(Boolean).join(' '), source:`Reference · ${k}` })));
    Object.entries(ref.deities || {}).forEach(([group, items]) => items.forEach(i =>
      out.push({ kind:'reference', refKind:'deities', id:i.name, title:i.name, body:`${i.domain || ''} ${group}`, source:`Reference · Deities · ${group}` })));
    return out;
  }
  function libraryEntries(includeJournal){
    const out = [
      ...APP.tarotDeck.map(c => ({ kind:'card', id:c.name, title:c.name,
        body:`${c.meaning_up} ${c.meaning_rev} ${D.LONG_DESCRIPTIONS[c.name] || ''} ${C.correspondence(c.name)?.label || ''}`,
        source:'Card library' })),
      ...Object.entries(SPREAD_CONFIGS).map(([k,v]) => ({ kind:'spread', id:k, title:v.title,
        body:`${v.desc} ${v.positions.join(' ')}`, source:'Spreads' })),
      ...L.GLOSSARY.map(g => ({ kind:'glossary', id:g.term, title:g.term, body:g.definition, source:'Glossary' })),
      ...L.RUNES.map(r => ({ kind:'rune', id:r.name, title:r.name, body:`${r.literal} ${r.meaning}`, source:'Runes' })),
      ...[['physical','Enter physical cards','real deck manual'],['birthchart','Birth chart','natal rising transits'],
          ['builder','Spread builder','custom spread'],['sigil','Sigil forge','intention symbol'],
          ['mirror','The Mirror','patterns counts'],['trust','How it works','math privacy randomness AI saved'],
          ['safety','Support and safety','crisis help resources'],['grimoire','Download and backup','backup plain text locked file'],
          ['today','Today in the sky','moon solstice equinox transits']].map(([id,title,body]) =>
          ({ kind:'tool', id, title, body, source:'Tools' })),
      ...referenceEntries()
    ];
    if(includeJournal) out.push(...APP.readings.filter(r => r.journal || r.intention).map(r => ({
      kind:'journal', id:r.id,
      title:`${r.spread?.title || SPREAD_CONFIGS[r.spreadType]?.title || 'Reading'} · ${fmtDate(r.createdAt)}`,
      body:[r.intention, r.journal?.firstImpression, r.journal?.countsAs, r.journal?.happened,
        (r.draws||[]).map(d => d.card.name).join(' ')].filter(Boolean).join(' '),
      source:'Your journal, on this device' })));
    return out;
  }
  function openEntry(e){
    if(e.kind === 'card') openCardModal(byName(e.id));
    else if(e.kind === 'spread'){ APP.currentSpread = e.id; APP.currentCustomSpread = null; renderSpreadCards(); go('draws'); }
    else if(e.kind === 'journal') loadSavedReading(e.id);
    else if(e.kind === 'reference') openReferenceModal(e.refKind, e.id);
    else if(e.kind === 'rune') go('runes');
    else if(e.kind === 'glossary') go('study');
    else go(e.id);
  }
  function renderSearch(){
    const el = $('#searchContent'); if(!el) return;
    el.innerHTML = `<div class="form-grid tool-form"><div class="form-group" style="grid-column:1/-1">
        <label for="ledgerSearch">Search this site and your journal</label>
        <input id="ledgerSearch" type="search" placeholder="Try “Tower”, “quintessence”, “moon”, or a journal word" autocomplete="off"></div></div>
      ${journalLocked() ? '<p class="meta-copy">Journal locked, so journal notes are not searched.</p>' : ''}
      <div id="ledgerSearchOut" aria-live="polite"></div>`;
    $('#ledgerSearch').addEventListener('input', e => {
      const hits = L.searchEntries(e.target.value, libraryEntries(true), { journalLocked: journalLocked() });
      $('#ledgerSearchOut').innerHTML = !e.target.value.trim() ? '' : hits.length
        ? `<div class="tool-list">${hits.map((h,i) =>
            `<button type="button" class="tool-row-card" data-hit="${i}"><strong>${esc(h.title)}</strong><span>${esc(h.source)} · ${esc(String(h.body).slice(0,140))}</span></button>`).join('')}</div>`
        : '<p class="meta-copy">Nothing here matches that yet.</p>';
      $$('[data-hit]', el).forEach(b => b.addEventListener('click', () => openEntry(hits[Number(b.dataset.hit)])));
    });
  }

  // --- Study ----------------------------------------------------------------------------------
  let studyQueue = [], studyAt = 0, studyRevealed = false;
  function renderStudy(){
    const el = $('#studyContent'); if(!el) return;
    const done = loadJSON('ledger.learning', {});
    el.innerHTML = `
      <h3 class="reading-notes-title">A short path</h3>
      ${L.LEARNING_PATH.map((s,i) => `<details class="grimoire-details" ${i===0 && !done[s.id] ? 'open' : ''}>
        <summary>${i+1}. ${esc(s.title)}${done[s.id] ? ' · done' : ''}</summary><div class="tool-body">
        <p>${esc(s.body)}</p>
        <label class="share-opt"><input type="checkbox" data-lesson="${esc(s.id)}" ${done[s.id]?'checked':''}> I have tried this</label>
        </div></details>`).join('')}
      <h3 class="reading-notes-title">Calm practice</h3>
      <div id="practiceOut"></div>
      <h3 class="reading-notes-title">Ask the library</h3>
      <p class="meta-copy">A grounded tutor with no AI in it: it searches this site's own cards, spreads, glossary, runes, and reference, quotes what it finds, and shows the source. If the library does not know, it says so.</p>
      <div class="form-grid tool-form"><div class="form-group" style="grid-column:1/-1">
        <label for="tutorQ">Your question</label>
        <input id="tutorQ" placeholder="What is a quintessence? What does the Tower mean?" autocomplete="off"></div></div>
      <div class="result-actions"><button type="button" class="ghost-btn" id="tutorBtn">Ask</button></div>
      <div id="tutorOut" aria-live="polite"></div>
      <h3 class="reading-notes-title">Glossary</h3>
      ${L.GLOSSARY.map(g => `<details class="grimoire-details"><summary>${esc(g.term)}</summary>
        <div class="tool-body"><p>${esc(g.definition)}</p></div></details>`).join('')}`;
    $$('[data-lesson]', el).forEach(c => c.addEventListener('change', () => {
      const state = loadJSON('ledger.learning', {});
      state[c.dataset.lesson] = c.checked; saveJSON('ledger.learning', state);
    }));
    $('#tutorBtn').addEventListener('click', () => {
      const r = L.tutorAnswer($('#tutorQ').value, libraryEntries(false));
      $('#tutorOut').innerHTML = `<div class="resume-panel"><p>${esc(r.text)}</p>
        ${r.hits.map((h,i) => `<p><strong>${esc(h.title)}</strong> <span class="meta-copy">Source: ${esc(h.source)}</span><br>
          ${esc(String(h.body).slice(0,420))}<br>
          <button type="button" class="mini-btn" data-tutor-hit="${i}">Open it</button></p>`).join('')}</div>`;
      $$('[data-tutor-hit]', el).forEach(b => b.addEventListener('click', () => openEntry(r.hits[Number(b.dataset.tutorHit)])));
    });
    const q = L.studyQueue(loadJSON('ledger.study', {}), C.ALL_CARDS, new Date());
    studyQueue = q.queue; studyAt = 0; studyRevealed = false;
    renderPractice(q.note);
  }
  function renderPractice(note){
    const el = $('#practiceOut'); if(!el) return;
    const name = studyQueue[studyAt];
    if(!name){
      el.innerHTML = `<p>Nothing due right now. ${esc(note || 'No streaks, no scores, no shame.')}</p>
        <div class="result-actions"><button type="button" class="ghost-btn" id="practiceMore">Practise five anyway</button></div>`;
      $('#practiceMore').addEventListener('click', () => {
        studyQueue = L.shuffleSecure(C.ALL_CARDS).slice(0,5); studyAt = 0; studyRevealed = false; renderPractice(note);
      });
      return;
    }
    const card = byName(name);
    el.innerHTML = `<div class="practice-card">
      <p class="meta-copy">Card ${studyAt+1} of ${studyQueue.length} · say what you remember first</p>
      ${safeImageUrl(card.image) ? `<img class="practice-art" src="${esc(safeImageUrl(card.image))}" alt="" />` : ''}
      <h3>${esc(name)}</h3>
      ${studyRevealed ? `<p><strong>Upright:</strong> ${esc(card.meaning_up)}</p>
        <p><strong>Reversed:</strong> ${esc(card.meaning_rev)}</p>
        <p class="meta-copy">${esc(D.LONG_DESCRIPTIONS[name] || '')}</p>
        <p class="meta-copy">${esc(C.correspondence(name)?.label || '')}</p>
        <div class="result-actions">
          <button type="button" class="ghost-btn" data-grade="again">Again soon</button>
          <button type="button" class="ghost-btn" data-grade="good">I had it</button>
          <button type="button" class="ghost-btn" data-grade="easy">Easy</button>
        </div>`
      : `<div class="result-actions"><button type="button" class="draw-btn" id="practiceReveal">Show the meaning</button></div>`}
      <p class="meta-copy">Boxes return in 0, 1, 3, 7, 14, then 30 days. ${esc(note || '')}</p></div>`;
    $('#practiceReveal')?.addEventListener('click', () => { studyRevealed = true; renderPractice(note); });
    $$('[data-grade]', el).forEach(b => b.addEventListener('click', () => {
      saveJSON('ledger.study', L.gradeCard(loadJSON('ledger.study', {}), name, b.dataset.grade, new Date()));
      studyAt++; studyRevealed = false; renderPractice(note);
    }));
  }

  // --- Settings and trust ------------------------------------------------------------------------
  function renderSettings(){
    const el = $('#settingsContent'); if(!el) return;
    const auto = localStorage.getItem('ledger.autoLock') ?? '10';
    el.innerHTML = `
      <h3 class="reading-notes-title">Display and ease</h3>
      ${window.VeilFeatures?.settingsHtml() || ''}
      <h3 class="reading-notes-title">Journal lock</h3>
      <div id="vaultPanel">
      ${!journalEncrypted() ? `
        <p>Optional. Turn this on and journal notes are locked on this device with a passphrase only you know. Cards and questions in saved readings are <strong>not</strong> locked — journal notes are.</p>
        <p class="storage-warning">A forgotten passphrase cannot be recovered. Download a locked backup first if these notes matter.</p>
        <div class="form-grid tool-form">
          <div class="form-group"><label for="vaultPass">Passphrase (8+ characters)</label><input type="password" id="vaultPass" autocomplete="new-password"></div>
          <div class="form-group"><label for="vaultPass2">Again</label><input type="password" id="vaultPass2" autocomplete="new-password"></div>
        </div><p class="storage-warning" id="vaultError" role="alert"></p>
        <div class="result-actions"><button type="button" class="ghost-btn" id="vaultEnable">Lock my journal</button></div>`
      : journalLocked() ? unlockFormHtml('settings')
      : `<p>The journal lock is on and the journal is unlocked. Notes stay locked away when you close or lock this tab, and are readable here only while it is unlocked.</p>
         <div class="result-actions">
           <button type="button" class="ghost-btn" id="vaultLock">Lock now</button>
           <button type="button" class="ghost-btn" id="vaultDisable">Turn the lock off</button>
         </div>`}
      </div>
      <div class="form-grid tool-form"><div class="form-group"><label for="autoLock">Auto-lock after</label>
        <select id="autoLock">${[['5','5 minutes'],['10','10 minutes'],['30','30 minutes'],['0','Never']]
          .map(([v,l]) => `<option value="${v}" ${auto===v?'selected':''}>${l}</option>`).join('')}</select></div></div>
      <h3 class="reading-notes-title">Connection</h3>
      <p id="offlineState" role="status">${navigator.onLine === false
        ? 'No connection. Readings made on this device, runes, journal, and what this browser has already saved still work. AI, place lookup, and card art or reference pages you have not seen yet may need a connection.'
        : 'Online. Much of this site also works without a connection once you have visited it, but AI, place lookup, and card art or reference pages you have not seen yet may need one.'}</p>
      <p class="meta-copy">AI, plainly: drawing cards, the fan, entering physical cards, and casting a chart each try AI (OpenAI) on their own when you are online — you do not press a separate AI button. You can switch AI off in Settings; then readings are made on this device only and nothing is sent for a reading. What is sent, the daily limits, and what never leaves this device are listed under How it works and Privacy.</p>
      <p class="meta-copy">Seasonal theme is at the top of the page. Reduced motion from your device is always respected.</p>`;
    window.VeilFeatures?.bindSettings();
    if(journalLocked()) bindUnlock('settings');
    $('#vaultEnable')?.addEventListener('click', async () => {
      if($('#vaultPass').value !== $('#vaultPass2').value)
        return void ($('#vaultError').textContent = 'The passphrases do not match.');
      try { await enableVault($('#vaultPass').value); }
      catch(e){ $('#vaultError').textContent = e.message; }
    });
    $('#vaultLock')?.addEventListener('click', lockJournal);
    $('#vaultDisable')?.addEventListener('click', () => {
      if(confirm('Turn the journal lock off? Notes will be saved readable in this browser again.')) disableVault();
    });
    $('#autoLock').addEventListener('change', e => { localStorage.setItem('ledger.autoLock', e.target.value); armAutoLock(); });
  }
  function renderTrust(){
    const el = $('#trustContent'); if(!el) return;
    const section = (title, body) => `<details class="grimoire-details"><summary>${esc(title)}</summary><div class="tool-body">${body}</div></details>`;
    el.innerHTML = `
      <div class="reading-panel"><div class="reading-text">
      <p><strong>The short version:</strong> no account, no ads, no coins, no streaks, no fake psychics. Your journal stays on this device. The site works out the cards and technique itself; AI, when it is used at all, only writes the words from that result. Every rule below is the rule this site actually follows.</p></div></div>
      ${section('Randomness, exactly', `<p>Shuffles, draws, clarifiers, and runes use <strong>${L.randomnessSource() === 'crypto.getRandomValues' ? 'your browser’s strongest built-in source of chance' : 'your browser’s built-in source of chance'}</strong>, with the numbers checked so no card is favoured over another, and the full 78 shuffled so every order is equally likely. No card can come up twice in one reading. A drawn tarot card is reversed <strong>33 times in 100</strong>. The optional cut rotates the shuffled deck where you chose; it does not shuffle anything again. Today's card and rune are different by design: each is chosen from the date alone, so the same date gives everyone the same one, upright, explained where they appear.</p>`)}
      ${section('The tarot math', `<p><strong>Elemental dignities</strong> only judge positions linked in the spread's design. The main scheme is a modern Golden Dawn-derived adaptation with this site's own scores: same element +2; Fire/Water and Air/Earth −2; Fire/Air and Water/Earth +1; Fire/Earth and Air/Water neutral at 0, which is the modern working, not a quotation. A simpler opposites-only scheme is in the reading tools.</p>
        <p><strong>Quintessence</strong> adds card numbers under conventions you pick (courts excluded, 11–14, or 1–4; Majors counted or excluded; Fool 0 or 22; adding digits or subtracting 22s) and shows every step. Reversals are not subtracted, and there is no separate choice for a total of 22: adding digits turns 22 into 4, subtracting 22s turns it into 0, The Fool.</p>
        <p><strong>Correspondences</strong> are Golden Dawn-style: Majors to sign, planet, or element; numbered cards 2–10 to the 36 decans with Chaldean rulers; courts to 30° spans matched to the card's own name and picture, following Book T (tables that map by Golden Dawn office and rank swap the King and Knight spans; the Queens are the same either way). Aces and Pages get the three signs of their element as this site's broad reference grouping, not Book T, shown for reference and never used for contact claims. The elements used for planetary Majors are this site's working table. Traditions differ, and this site names the one it uses.</p>
        <p><strong>Timing</strong> shows several methods side by side and says when they disagree. The suit speeds and ranges, Pentacles as seasons included, are this site's convention; other readers differ. None of them is a promise or a date.</p>`)}
      ${section('The astrology math', `<p>Planet longitudes come from a proper ephemeris worked out on this device (Astronomy Engine, built on the VSOP87 series), checked against published values to within about an arcminute for every body across 1900–2050. Equinox and solstice moments and calendar new and full Moons come from the same ephemeris and agree with published 2026 moments to within a few minutes; allow a few minutes rather than treating them as observatory times. The Moon's age in days is still counted on the average cycle and labelled approximate. A planet within a fraction of a degree of a sign or decan edge can still sit either side of it in truth. The wheel uses equal houses, the Midheaven is plotted where it actually falls, and without a birth time there is no Rising, Midheaven, or houses and the Moon is a noon Moon. If a birth place or its time zone cannot be found, no chart is cast rather than guess. Place lookup sends the place name you typed to Nominatim, the OpenStreetMap place finder, and the place it finds to timeapi.io for the time zone; your typed birth date and time are not sent to either.</p>`)}
      ${section('When AI is used, and what it gets', `<p><strong>AI is tried on its own, not only when you ask.</strong> Drawing cards, the fan, entering physical cards, and casting a chart each try AI when you are online, as do the clarifier, follow-up, simpler, and deeper buttons. You can switch AI off in Settings: then readings are made on this device only and nothing is sent for a reading. The AI company is <strong>OpenAI</strong>, reached through this site. AI is never the source of the cards.</p>
        <p>A card reading sends the spread and positions (a spread you built yourself goes as its title and position names), the drawn cards and base card, your question, the reading date, season and sky summary, tone and depth, a deck name and significator and deck interview cards if you use them, and any saved readings you linked, with their cards and questions. Only with the chart box above the draw ticked does it add Sun, Moon, Rising, transit aspects, and planets that actually fall in a drawn card's span, with their degrees. A chart reading sends the planetary signs and degrees, Rising and Midheaven when known, today's transits, and the aspects between them. Your typed birth date, birth time, and city are not sent to AI — but planet degrees, the Moon's especially, can narrow down the moment you were born, so treat a chart reading that way. Journal notes and deck notes are never sent.</p>
        <p>Free AI is limited to <strong>10 tries a day per visitor</strong> — readings, charts, clarifiers, follow-ups, and text this site throws away for failing its checks all count — and the whole site stops after <strong>$0.25 a day</strong>. Both reset at <strong>midnight Greenwich Mean Time</strong>, and the line where you draw says which limit was reached. When a limit is reached, there is no connection, AI is not answering, or its text fails the site's checks, a reading made on this device appears instead and says so; those local notes never give a yes or no verdict. Question phrasing help, spread suggestions, the study tutor in Learn, the Mirror, runes, and numerology are simple rules and counting done on your device — no AI, and labelled that way. There are no AI psychics, companions, or invented readers here.</p>`)}
      ${section('Privacy and what is saved', `<p><strong>Nothing is planted in your browser to follow you, and no outside company counts your visits here.</strong> The site keeps its own plain totals for about 90 days: how often a room was viewed, a reading was started or finished (by spread name), or a local reading was used instead of AI (by broad reason), with no question and no cards. To hold the daily limits it also keeps, for that day only, a scrambled marker for each visitor with counts and the recent times of tries, and scrambled markers that remember a reading already had its clarifier or follow-ups for about 30 days. A scrambled marker is not your name or address, but it is how the site recognises the same visitor that day, so this page says it exists. The support and safety page is not in the tallies at all and is not put in the address bar or remembered as where you left off — but your browser's own history and the company that puts this site online still see that a page was asked for, as with any site. Fonts come from Google Fonts. The pace check that slows down too many tries too fast is this site's own check, not the AI company's, and no “prove you are a person” widget is loaded now. Readings, journal, favorites, decks, spreads, settings, study boxes, tone, theme, and your 18-or-over answer are saved in this browser on this device. Clearing this site's saved information in your browser deletes them, so download a copy first.</p>
        <p>The optional journal lock keeps journal notes locked with a passphrase only you know, including notes inside linked readings. It does not lock questions or cards, a locked journal cannot be searched, downloaded, or imported into, and a forgotten passphrase is gone for good. A share link carries the question, date, cards, and reading text in the link itself — anyone with the link sees them. A share image carries the title, date, cards, and positions, your question only if you tick the box, and never journal notes. Downloads are your grimoire, not everything this browser remembers; the download page lists what each file holds. Listen uses your browser's own voice, and some browsers make that voice with an online service, so the reading words may leave the device for speech. The companies that put this site online and provide the AI necessarily see that your device visited and what was sent to AI; no site can honestly promise otherwise.</p>`)}
      ${section('Uncertainty, plainly', `<p>Tarot, astrology, runes, and numerology are reflective traditions, not evidence. This site is careful with the parts that can be checked — shuffles, degrees, sums, dates — because the rest cannot be. A reading cannot diagnose, predict a person, settle a medical, legal, or financial question, or tell you what someone else thinks. The journal exists so your own record, over time, outranks anyone's certainty.</p>
        <p>Safety wording is human-written. A narrow check on your own device pauses self-harm questions and shows resources before abuse questions; ordinary grief is not blocked, the check can be wrong in both directions, and the footer link is always there.</p>`)}
      ${section('Age, access, and support', `<p>18 or over — in the reader you simply confirm it yourself, with no identity check, and that answer is remembered on this device; the plain reference pages do not ask; support resources are reachable before you answer. Keyboard order follows position order, buttons are thumb-sized, reduced motion is respected, the text-only view gives every position, card, orientation, picture description, and meaning in ordered text (the interpretation and tools stay in the reading above it), and the pages are built to work on a narrow phone screen. Support links sit at the very bottom of the page, never inside a reading. There is no contact email published yet; rather than invent one, this page says so.</p>`)}
      <div class="result-actions"><button type="button" class="ghost-btn" data-go="safety">Support and safety</button></div>`;
    bindGo(el);
  }

  // --- Wiring --------------------------------------------------------------------------------------
  function onSection(id){
    trackSection(id);
    if(id === 'today-room') renderTodayRoom();
    else if(id === 'read-room') renderReadRoom();
    else if(id === 'grimoire-room') renderGrimoireRoom();
    else if(id === 'learn-room') renderLearnRoom();
    else if(id === 'runes') renderRunes();
    else if(id === 'mirror') renderMirror();
    else if(id === 'study') renderStudy();
    else if(id === 'search'){ renderSearch(); $('#ledgerSearch')?.focus(); }
    else if(id === 'settings') renderSettings();
    else if(id === 'trust') renderTrust();
    else if(id === 'safety') renderSafety();
    else if(id === 'draws') renderShareTools();
  }
  function init(){
    renderTodayRoom(); renderReadRoom(); renderGrimoireRoom(); renderLearnRoom();
    renderRunes(); renderMirror(); renderStudy(); renderSearch(); renderSettings();
    renderTrust(); renderSafety(); renderAiControls(); renderShareTools();
    $('#searchBtn')?.addEventListener('click', () => go('search'));
    $$('[data-footer-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.footerGo)));
    ['online','offline'].forEach(ev => window.addEventListener(ev, () => {
      const el = $('#aiAllowance'); if(el) el.textContent = allowanceText();
      if(ev === 'online') refreshAllowance();
    }));
    if(!pageTracked) trackSection(document.querySelector('.section.visible')?.id || 'today-room');
    refreshAllowance();
  }
  globalThis.Ledger = {
    init, onSection, tone, safetyGate, showServerSafety, trackReading, trackFallback,
    journalLocked, journalEncrypted, renderJournalLock,
    onReadingReady: renderShareTools,
    onAiResult: err => {
      if(err?.allowance){ allowance = err.allowance; allowanceState = 'ok';
        const el = $('#aiAllowance'); if(el) el.textContent = allowanceText(); }
      else refreshAllowance();
    },
    _vault: () => ({ encrypted:journalEncrypted(), locked:journalLocked() })
  };
})();
