// The Decan Ledger — physical decks, physical decks, sky windows, outcome journal, spread
// builder, portable grimoire, and the grimoire-depth reading tools.
// Design rules (Eric, 2026-12-16): correct, easy, and enjoyable are equal
// requirements. One tap to a quick reading, a calm shuffle you can skip or
// switch off, clear progress, and advanced depth behind plain disclosures
// that feel like opening a good grimoire. No account, ads, coins, streaks,
// fake urgency, or paywall ambushes anywhere in this file. Everything
// personal stays in this browser; journal and deck notes are never sent
// to the server.
(function(){
  const C = globalThis.VeilCore, D = globalThis.VeilData;
  const esc = escapeHtml;
  const STORE_KEY = 'veil.library';
  let store = (() => {
    const raw = loadJSON(STORE_KEY, {});
    return { decks:Array.isArray(raw.decks)?raw.decks:[], spreads:Array.isArray(raw.spreads)?raw.spreads:[],
      settings:C.sanitizeSettings(raw.settings || {}), resume:raw.resume || {} };
  })();
  let selectedCut = null, openTool = '', journalSelected = '', importPending = null, builderMessage = '';
  const saveStore = () => { try { saveJSON(STORE_KEY, store); } catch(e){ APP.storageWarning = 'This browser has no room left to save in. Download a copy of your grimoire to keep everything safe.'; } };
  const settings = () => store.settings;
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2,8));
  const byName = name => APP.tarotDeck.find(c => c.name === name);
  const fmtDate = iso => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : ''; };
  const deckById = id => store.decks.find(d => d.id === id) || null;
  const go = id => showSection(id, $(`[data-section="${id}"]`));

  function applySettings(){
    const s = settings();
    document.body.classList.toggle('text-large', s.textSize === 'large');
    document.body.classList.toggle('text-larger', s.textSize === 'larger');
    document.body.classList.toggle('contrast-high', s.contrast === 'high');
    document.body.classList.toggle('motion-off', s.motion === 'off');
    document.body.classList.toggle('motion-reduced', s.motion === 'reduced');
  }
  const motionLevel = () => matchMedia('(prefers-reduced-motion: reduce)').matches && settings().motion === 'full'
    ? 'reduced' : settings().motion;

  // --- Ritual, without slowing anyone down --------------------------------
  function shuffleRitual(container){
    if(!container || motionLevel() === 'off') return Promise.resolve();
    const ms = motionLevel() === 'reduced' ? 180 : 750;
    container.innerHTML = `<div class="shuffle-ritual" role="status" aria-label="Shuffling">
      <div class="shuffle-cards" aria-hidden="true">${'<span></span>'.repeat(5)}</div>
      <p>Shuffling…</p><button type="button" class="mini-btn" id="skipShuffle">Skip</button></div>`;
    return new Promise(resolve => {
      const done = () => { clearTimeout(t); resolve(); };
      const t = setTimeout(done, ms);
      $('#skipShuffle', container)?.addEventListener('click', done, { once:true });
    });
  }
  function renderCutChoice(){
    const el = $('#cutChoice'); if(!el) return;
    const btn = (v,label) => `<button type="button" class="mini-btn" data-cut="${v}" aria-pressed="${String(selectedCut===v)}">${label}</button>`;
    el.innerHTML = `<details class="grimoire-details cut-details"><summary>Cut the deck (optional)</summary>
      <p class="meta-copy">After the shuffle, the deck is cut where you choose and the reading is dealt from there. Skip it and nothing is lost.</p>
      <div class="tool-row" role="group" aria-label="Cut the deck">${btn('','No cut')}${btn('0.25','Left pile')}${btn('0.5','Middle pile')}${btn('0.75','Right pile')}</div></details>`;
    $$('[data-cut]', el).forEach(b => b.addEventListener('click', () => {
      selectedCut = b.dataset.cut === '' ? null : Number(b.dataset.cut);
      $$('[data-cut]', el).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    }));
  }
  function setStep(n){
    $$('#readingSteps li').forEach(li => {
      li.classList.toggle('current', Number(li.dataset.step) === n);
      li.classList.toggle('done', Number(li.dataset.step) < n);
    });
  }

  // --- AI payload extras -----------------------------------------------------
  function skyAt(reading){
    const when = reading?.createdAt ? new Date(reading.createdAt) : new Date();
    try { return AstrologyEngine.getPlanetSet(Number.isFinite(when.getTime()) ? when : new Date()); }
    catch(e){ return []; }
  }
  function contactRows(reading){
    const natal = APP.currentChart?.natal || [];
    return C.contactMap(reading.draws, reading.positions, natal, skyAt(reading));
  }
  function payloadExtras(reading){
    const out = { source:reading.source || 'drawn' };
    if(reading.spreadType === 'custom' && reading.spread)
      out.spread = { title:reading.spread.title, positions:reading.spread.positions, adjacency:reading.spread.adjacency || [] };
    if(reading.shadow?.card) out.shadow = reading.shadow;
    const deck = deckById(reading.deckId);
    if(deck || reading.significator)
      out.deck = { name:deck?.name || '', significator:reading.significator || deck?.significator || '',
        interview:deck?.interview || [] };
    // Contacts only with the chart toggle on, actual in-span planets only.
    if(chartSummaryEnabled()) out.contacts = C.aiContacts(contactRows(reading), Boolean(APP.currentChart?.natal?.length));
    return out;
  }
  const aiBase = reading => ({ spreadType:reading.spreadType === 'fan' ? 'fan' : reading.spreadType,
    ...(reading.spreadType === 'custom' ? { spread:{ title:reading.spread.title, positions:reading.spread.positions, adjacency:reading.spread.adjacency || [] } } : {}),
    publicId:readingIdentifier(reading), intention:String(reading.intention||'').slice(0,500),
    tone:['plain','gentle','direct','lyrical'].includes(window.Ledger?.tone?.()) ? window.Ledger.tone() : 'plain',
    draws:structuredDraws(reading.draws) });

  // --- First impression, before any interpretation -------------------------
  function showFirstImpressionPause(reading, next){
    setStep(2);
    $('#readingText').innerHTML = `<div class="first-impression">
      <p><strong>The cards are laid out.</strong> Before any interpretation — what do you notice first?</p>
      <label for="firstImpressionInput">Your first impression <span class="meta-copy">(optional, stays on this device, never sent to AI)</span></label>
      <textarea id="firstImpressionInput" maxlength="1500" placeholder="A card that pulls at you, a feeling, a guess. Or leave it blank."></textarea>
      <div class="result-actions"><button type="button" class="draw-btn" id="showReadingBtn">Show my reading</button></div>
      <p class="meta-copy">Prefer no pause? Turn it off under Settings.</p></div>`;
    $('#showReadingBtn').addEventListener('click', () => {
      const note = $('#firstImpressionInput').value.trim();
      if(note) reading.journal = { ...(reading.journal||{}), firstImpression:note.slice(0,1500),
        firstImpressionBeforeAi:true, firstImpressionAt:new Date().toISOString(), updatedAt:new Date().toISOString() };
      persistReadings();
      $('#readingText').innerHTML = composeReadingHtml(reading, 'pending');
      setStep(3); next();
    });
  }

  // --- Reading tools: the grimoire under the reading -----------------------
  const tool = (id, title, body, open=false) => `<details class="grimoire-details" data-tool="${id}" ${open || openTool===id ? 'open' : ''}>
    <summary>${title}</summary><div class="tool-body">${body}</div></details>`;
  const select = (id, label, options, value) => `<div class="form-group"><label for="${id}">${label}</label>
    <select id="${id}">${options.map(([v,l])=>`<option value="${esc(v)}" ${String(value)===String(v)?'selected':''}>${esc(l)}</option>`).join('')}</select></div>`;

  function techniqueHtml(reading){
    const s = settings();
    const t = C.technique(reading, { ...s, significator:reading.significator || s.significator });
    const b = t.balance, q = t.quintessence;
    const pairs = t.pairs.length ? `<div class="table-wrap"><table class="veil-table"><caption>Elemental dignities — only positions linked in the spread's design</caption>
      <thead><tr><th>Linked positions</th><th>Cards</th><th>Elements</th><th>Rule</th></tr></thead><tbody>
      ${t.pairs.map(p=>`<tr><td>${p.i+1}. ${esc(p.positions[0])} + ${p.j+1}. ${esc(p.positions[1])}</td>
        <td>${esc(p.cards[0])} · ${esc(p.cards[1])}</td><td>${esc(p.elements[0])} + ${esc(p.elements[1])}</td>
        <td>${esc(p.rule)}</td></tr>`).join('')}</tbody></table></div>
      <p>Net dignity by position: ${t.net.map((n,i)=>`${i+1} ${n>0?'+':''}${n}`).join(' · ')}. Positive cards are supported by their neighbours; negative ones are being argued with.</p>`
      : '<p>One card, or no linked positions defined, so there are no dignities to judge.</p>';
    return `<p class="meta-copy">Technique worked out on this device, the same way every time. Traditions differ, so the conventions are yours to choose — the arithmetic is always shown.</p>
      <div class="form-grid tool-form">
        ${select('convDignity','Dignity scheme',[['golden-dawn','Golden Dawn-derived (modern, this site’s scores)'],['simple-opposites','Simple opposites']],s.dignityScheme)}
        ${select('convCourts','Court cards in quintessence',[['exclude','Excluded'],['eleven','Page 11 – King 14'],['low','Page 1 – King 4']],s.courtValues)}
        ${select('convMajors','Major Arcana',[['number','Their number'],['exclude','Excluded']],s.majorValues)}
        ${select('convFool','The Fool counts as',[['0','0'],['22','22']],s.foolValue)}
        ${select('convReversed','Reversed cards in quintessence',[['ignore','Count the same as upright'],['subtract','Subtract their value']],s.reversedMode)}
        ${select('convReduction','Reduction',[['digits','Add the digits'],['modulo','Subtract 22s'],['stop22','Stop at 22 (The Fool)']],s.reduction)}
      </div>
      <h4>Elemental dignities</h4>${pairs}
      <h4>Quintessence</h4>
      <ul>${q.parts.map(p=>`<li>${esc(p.card)} — ${p.value===null ? esc(p.why) : `${p.value} <span class="meta-copy">(${esc(p.why)})</span>`}</li>`).join('')}</ul>
      <p><strong>${q.steps.map(esc).join('<br>')}</strong></p>
      ${q.card ? `<p>${esc(D.LONG_DESCRIPTIONS[q.card] || '')}</p>` : ''}
      <h4>Base (shadow) card</h4>
      <p>${t.shadow.card ? `<strong>${esc(t.shadow.card)}${t.shadow.reversed?' (reversed)':''}</strong> — ` : ''}${esc(t.shadow.note)}</p>
      ${t.significator ? `<h4>Significator</h4><p><strong>${esc(t.significator.card)}</strong> — ${esc(t.significator.note)}</p>` : '<p class="meta-copy">No significator chosen. Pick one under Display &amp; ease, or per deck.</p>'}
      <h4>Balance</h4>
      <p>${b.total} cards: ${b.majors} Major, ${b.courts} courts, ${b.reversed} reversed.
      Suits: ${Object.entries(b.suits).map(([k,v])=>`${v} ${k}`).join(', ') || 'none'}${b.missingSuits.length?`; missing ${b.missingSuits.join(', ')}`:''}.
      Elements (Majors included): ${Object.entries(b.elements).map(([k,v])=>`${v} ${k}`).join(', ')}.
      Pip numbers: ${b.odd} odd, ${b.even} even, sum ${b.pipSum}${b.repeatedNumbers.length?`; repeated ${b.repeatedNumbers.map(r=>`${r.count}× ${r.number}`).join(', ')}`:''}.</p>`;
  }
  function contactHtml(reading){
    const rows = contactRows(reading);
    const hasChart = Boolean(APP.currentChart?.natal?.length);
    const cell = list => list.length ? list.map(c=>`${esc(c.body)} ${c.degree}° ${esc(c.sign)}`).join('<br>') : '<span class="meta-copy">—</span>';
    return `<p class="meta-copy">Golden Dawn-style attributions: decans for 2–10, sign / planet / element for Majors, 30° spans for courts, matched here to the card's own name and picture, following Book T (tables that map by Golden Dawn office and rank swap the King and Knight spans; the Queens are the same either way). Aces and Pages get the three signs of their element as this site's broad reference grouping, not Book T, and the elements used for planetary Majors are this site's working table.
      A contact means the planet actually falls inside the card's span. Aces, Pages, and elemental Majors are too broad to claim contacts.
      ${hasChart ? 'Natal contacts use the chart cast this session. Casting it looked the city up with the OpenStreetMap place finder and its time zone with timeapi.io; the typed birth date and time were not sent to either, or to AI.' : 'No chart cast this session, so this is the sky at reading time only. Cast a birth chart to add natal contacts.'}</p>
      <div class="table-wrap"><table class="veil-table"><caption>Cards and sky, by degree</caption>
      <thead><tr><th>Position</th><th>Card</th><th>Correspondence</th>${hasChart?'<th>Natal contacts</th>':''}<th>Sky at reading time</th><th>Ruler</th></tr></thead><tbody>
      ${rows.map(r=>`<tr><td>${r.index+1}. ${esc(r.position)}</td><td><strong>${esc(r.card)}</strong>${r.reversed?' ↻':''}</td>
        <td>${esc(r.correspondence?.label || '')}</td>${hasChart?`<td>${cell(r.natal)}</td>`:''}<td>${cell(r.transits)}</td>
        <td>${r.ruler ? esc([r.ruler.natal?`natal ${r.ruler.planet} ${r.ruler.natal.degree}° ${r.ruler.natal.sign}`:'',
          r.ruler.transit?`sky ${r.ruler.planet} ${r.ruler.transit.degree}° ${r.ruler.transit.sign}`:''].filter(Boolean).join(' · ') || r.ruler.planet) : '<span class="meta-copy">—</span>'}</td></tr>`).join('')}
      </tbody></table></div>`;
  }
  function timingHtml(reading){
    const sky = skyAt(reading), when = new Date(reading.createdAt || Date.now());
    const phase = AstrologyEngine.moonPhase(when);
    const t = C.timing(reading, { sunLon:sky.find(p=>p.name==='Sun')?.lon, moonAge:phase.age, moonPhase:phase.name });
    return `<p>Outcome card: <strong>${esc(t.outcome)}</strong>. Four traditional methods, side by side — including when they disagree.</p>
      <div class="table-wrap"><table class="veil-table"><caption>Timing methods compared</caption>
      <thead><tr><th>Method</th><th>Scale</th><th>Working</th></tr></thead><tbody>
      ${t.methods.map(m=>`<tr><td><strong>${esc(m.method)}</strong></td><td>${esc(m.scale)}</td><td>${esc(m.text)}</td></tr>`).join('')}
      </tbody></table></div><p><strong>${esc(t.agreement)}</strong></p><p class="meta-copy">${esc(t.caveat)}</p>`;
  }
  function textFirstHtml(reading){
    return `<div class="tool-row"><button type="button" class="ghost-btn" id="listenBtn">Listen to this reading</button>
      <button type="button" class="ghost-btn" id="stopListenBtn">Stop</button></div>
      <p class="meta-copy">Every position, card, orientation, picture description, and meaning as ordered text — no images, no dragging. The interpretation and the other tools stay in the reading above; this table does not repeat them. Listen uses your browser’s own voice, and some browsers make that voice with an online service, so the reading words may leave the device for speech.</p>
      <div class="table-wrap"><table class="veil-table text-first"><caption>${esc(reading.spread?.title || SPREAD_CONFIGS[reading.spreadType]?.title || 'Reading')}${reading.intention?` — ${esc(reading.intention)}`:''}</caption>
      <thead><tr><th>#</th><th>Position</th><th>Card</th><th>What the card shows</th><th>Meaning here</th></tr></thead><tbody>
      ${reading.draws.map((d,i)=>`<tr><td>${i+1}</td><td>${esc(reading.positions[i]||'')}</td>
        <td><strong>${esc(d.card.name)}</strong><br>${d.reversed?'Reversed':'Upright'}</td>
        <td>${esc(D.LONG_DESCRIPTIONS[d.card.name] || d.card.desc || '')}</td>
        <td>${esc(d.reversed ? d.card.meaning_rev : d.card.meaning_up)}</td></tr>`).join('')}
      </tbody></table></div>`;
  }
  function clarifierHtml(reading){
    const c = reading.clarifier, ups = reading.followUps || [];
    return `<p class="meta-copy">Bounded on purpose: one clarifier card and up to two follow-ups from a menu, per reading. No open-ended chat, no meter running.</p>
      ${c ? `<p><strong>Clarifier for ${c.positionIndex+1}. ${esc(reading.positions[c.positionIndex])}:</strong> ${esc(c.card)}${c.reversed?' (reversed)':''} <span class="meta-copy">(${c.ai?'AI':'made here'})</span></p>${paragraphsToHtml(c.text||'')}`
        : `<div class="form-grid tool-form">
            ${select('clarPosition','Position to clarify',reading.positions.map((p,i)=>[String(i),`${i+1}. ${p} — ${reading.draws[i].card.name}`]),'0')}
            <div class="form-group"><label for="clarCard">Clarifier card <span class="meta-copy">(blank = draw from the remaining deck)</span></label>
            <input id="clarCard" list="cardNames" placeholder="e.g. 3 cups" autocomplete="off"></div>
            <div class="form-group"><label><input type="checkbox" id="clarReversed"> Entered card is reversed</label></div>
          </div><div class="result-actions"><button type="button" class="ghost-btn" id="drawClarifierBtn">Draw one clarifier</button></div>
          <p class="meta-copy" id="clarError" role="alert"></p>`}
      ${ups.map(f=>`<h4>${esc(C.FOLLOW_UPS[f.type]||f.type)}</h4><p class="meta-copy">${f.ai?'AI answer':'Answer made here'}</p>${paragraphsToHtml(f.text||'')}`).join('')}
      ${ups.length < C.LIMITS.followUpsPerReading ? `<div class="form-grid tool-form">
          ${select('followUpType','One follow-up, from the menu',Object.entries(C.FOLLOW_UPS),'plain-language')}</div>
        <div class="result-actions"><button type="button" class="ghost-btn" id="askFollowUpBtn">Ask (${ups.length} of ${C.LIMITS.followUpsPerReading} used)</button></div>`
        : '<p class="meta-copy">Both follow-ups used. A new question deserves a new spread.</p>'}`;
  }
  function journalQuickHtml(reading){
    if(window.Ledger?.journalLocked()) return `<p>Your journal is locked, so notes are not shown or written here.</p>
      <div class="result-actions"><button type="button" class="ghost-btn" id="openJournalBtn">Unlock in the journal</button></div>`;
    const j = reading.journal || {};
    return `${j.firstImpression ? `<p><strong>Your first impression</strong>${j.firstImpressionBeforeAi?' (written before the reading)':''}: ${esc(j.firstImpression)}</p>` : ''}
      <div class="form-grid tool-form">
        <div class="form-group" style="grid-column:1/-1"><label for="jqCounts">What would count as this playing out?</label>
        <textarea id="jqCounts" maxlength="800" placeholder="Something you could actually check later.">${esc(j.countsAs||'')}</textarea></div>
        <div class="form-group"><label for="jqRevisit">Revisit on</label><input type="date" id="jqRevisit" value="${esc(j.revisitDate||'')}"></div>
        ${select('jqOutcome','Outcome so far',[['','Not judged yet'],['too-soon','Too soon'],['played-out','Played out'],['partly','Partly'],['did-not','Did not'],['unclear','Unclear']],j.outcome||'')}
        <div class="form-group" style="grid-column:1/-1"><label for="jqHappened">What actually happened?</label>
        <textarea id="jqHappened" maxlength="2000">${esc(j.happened||'')}</textarea></div>
      </div>
      <div class="result-actions"><button type="button" class="ghost-btn" id="saveJournalQuick">Save journal note</button>
      <button type="button" class="ghost-btn" id="openJournalBtn">Open the journal</button></div>
      <p class="meta-copy" id="jqSaved" role="status"></p>`;
  }

  // Phone tables become labelled stacked rows instead of a sideways scroll.
  function decorateTables(root=document){
    $$('.veil-table', root).forEach(table => {
      const heads = $$('thead th', table).map(th => th.textContent.trim());
      $$('tbody tr', table).forEach(tr => $$('td', tr).forEach((td,i) => { if(heads[i]) td.dataset.label = heads[i]; }));
    });
  }
  function renderReadingTools(reading){
    const el = $('#readingTools'); if(!el || !reading?.draws?.length) return;
    window.Ledger?.onReadingReady?.();
    const deck = deckById(reading.deckId);
    el.innerHTML = `<section class="grimoire-under" aria-label="Deeper tools for this reading">
      <h3 class="reading-notes-title">Under the reading</h3>
      ${deck ? `<p class="meta-copy">Deck: <strong>${esc(deck.name)}</strong>${deck.interview?.length?` · interview — ${deck.interview.map(x=>`${esc(x.question)}: ${esc(x.card)}${x.reversed?' ↻':''}`).join(' · ')}`:''}</p>` : ''}
      ${APP.storageWarning ? `<p class="storage-warning" role="alert">${esc(APP.storageWarning)}</p>` : ''}
      ${APP.readings.length >= C.LIMITS.readingsWarn ? `<p class="storage-warning">${APP.readings.length} readings saved on this device. A good moment to download a copy of your grimoire.</p>` : ''}
      ${tool('journal','✦ Journal this reading',journalQuickHtml(reading))}
      ${tool('technique','✦ Show your work — dignities, quintessence, shadow',techniqueHtml(reading))}
      ${tool('contacts','✦ Cards and sky — decans and contacts',contactHtml(reading))}
      ${tool('timing','✦ Timing, carefully',timingHtml(reading))}
      ${tool('clarifier','✦ One clarifier, one follow-up',clarifierHtml(reading))}
      ${tool('text','✦ Text-only reading and listening',textFirstHtml(reading), settings().textFirst)}
    </section>`;
    $$('[data-tool]', el).forEach(d => d.addEventListener('toggle', () => { if(d.open) openTool = d.dataset.tool; }));
    const conv = { convDignity:'dignityScheme', convCourts:'courtValues', convMajors:'majorValues', convReduction:'reduction', convReversed:'reversedMode' };
    Object.entries(conv).forEach(([id,key]) => $('#'+id)?.addEventListener('change', e => {
      settings()[key] = e.target.value; saveStore(); openTool='technique'; renderReadingTools(reading); }));
    $('#convFool')?.addEventListener('change', e => { settings().foolValue = Number(e.target.value); saveStore(); openTool='technique'; renderReadingTools(reading); });
    $('#saveJournalQuick')?.addEventListener('click', () => {
      reading.journal = { ...(reading.journal||{}), countsAs:$('#jqCounts').value.trim().slice(0,800),
        revisitDate:$('#jqRevisit').value, outcome:$('#jqOutcome').value,
        happened:$('#jqHappened').value.trim().slice(0,2000), updatedAt:new Date().toISOString() };
      persistReadings(); $('#jqSaved').textContent = 'Saved on this device.'; renderJournal(); renderHome();
    });
    $('#openJournalBtn')?.addEventListener('click', () => { journalSelected = reading.id; renderJournal(); go('journal'); });
    $('#drawClarifierBtn')?.addEventListener('click', () => drawClarifier(reading));
    $('#askFollowUpBtn')?.addEventListener('click', () => askFollowUp(reading));
    $('#listenBtn')?.addEventListener('click', () => listen(reading));
    $('#stopListenBtn')?.addEventListener('click', () => speechSynthesis?.cancel());
    decorateTables(el);
  }
  function listen(reading){
    if(!('speechSynthesis' in window)) return alert('This browser has no built-in voice.');
    speechSynthesis.cancel();
    const cards = reading.draws.map((d,i)=>`Position ${i+1}, ${reading.positions[i]}: ${d.card.name}, ${d.reversed?'reversed':'upright'}.`).join(' ');
    const text = `${reading.intention ? 'Question: '+reading.intention+'. ' : ''}${cards} ${$('#readingText')?.innerText || ''}`;
    const u = new SpeechSynthesisUtterance(text.slice(0,6000)); u.rate = .96;
    speechSynthesis.speak(u);
  }
  async function drawClarifier(reading){
    if(reading.clarifier) return;
    const i = Number($('#clarPosition').value);
    const entered = $('#clarCard').value.trim();
    let clar;
    if(entered){
      const name = C.resolveCard(entered);
      if(!name) return void ($('#clarError').textContent = 'That card name is ambiguous or unknown — pick from the suggestions.');
      if(reading.draws.some(d=>d.card.name===name) || reading.shadow?.card === name)
        return void ($('#clarError').textContent = 'That card is already on the table. A clarifier comes from the remaining deck.');
      clar = { card:name, reversed:$('#clarReversed').checked };
    } else clar = C.pickClarifier(reading.draws, [reading.shadow?.card]);
    if(!clar) return;
    const btn = $('#drawClarifierBtn'); if(btn){ btn.disabled = true; btn.textContent = 'Drawing…'; }
    const ai = await requestAIText({ kind:'clarifier', ...aiBase(reading), positionIndex:i, clarifier:clar });
    const card = byName(clar.card), base = reading.draws[i];
    const local = `${clar.card}${clar.reversed?' reversed':''} clarifies ${reading.positions[i]}, where ${base.card.name}${base.reversed?' reversed':''} sits. The clarifier brings ${(clar.reversed?card.meaning_rev:card.meaning_up).toLowerCase()} to a position already coloured by ${(base.reversed?base.card.meaning_rev:base.card.meaning_up).toLowerCase()}.\n\n${D.LONG_DESCRIPTIONS[clar.card] || ''} Read it as a lens on that one position, not a second verdict on the whole spread.`;
    reading.clarifier = { ...clar, positionIndex:i, text:ai || local, ai:Boolean(ai) };
    persistReadings(); openTool='clarifier'; renderReadingTools(reading);
  }
  async function askFollowUp(reading){
    reading.followUps = reading.followUps || [];
    if(reading.followUps.length >= C.LIMITS.followUpsPerReading) return;
    const type = $('#followUpType').value;
    const btn = $('#askFollowUpBtn'); if(btn){ btn.disabled = true; btn.textContent = 'Asking…'; }
    const ai = await requestAIText({ kind:'followup', ...aiBase(reading), followUpType:type });
    reading.followUps.push({ type, text:ai || localFollowUp(reading, type), ai:Boolean(ai) });
    persistReadings(); openTool='clarifier'; renderReadingTools(reading);
  }
  function localFollowUp(reading, type){
    const t = C.technique(reading, settings()), b = t.balance;
    const last = reading.draws[reading.draws.length-1], first = reading.draws[0];
    const meaning = d => (d.reversed?d.card.meaning_rev:d.card.meaning_up).toLowerCase().replace(/\.$/,'');
    if(type === 'timing-carefully'){ const sky = skyAt(reading);
      const tm = C.timing(reading, { sunLon:sky.find(p=>p.name==='Sun')?.lon, moonAge:AstrologyEngine.moonPhase(new Date(reading.createdAt)).age });
      return tm.methods.map(m=>`${m.method}: ${m.text}`).join('\n\n') + `\n\n${tm.agreement}`; }
    if(type === 'shadow') return t.shadow.card
      ? `Underneath sits ${t.shadow.card}${t.shadow.reversed?' reversed':''}: ${meaning({card:byName(t.shadow.card),reversed:t.shadow.reversed})}. That is the part of the question nobody said out loud.`
      : `No base card was captured, so look at the missing suits instead: ${b.missingSuits.join(', ') || 'none missing'}. What a spread leaves out is often the shadow.`;
    if(type === 'next-step') return `The smallest step to consider comes from ${last.card.name} (${meaning(last)}): write down one checkable thing that follows from it — a question to ask, a fact to get, or a step small enough to take — before you draw again. That is not an instruction to act out whatever the card names.`;
    if(type === 'what-am-i-missing') return `Check the balance: ${b.majors} Major Arcana, ${b.reversed} reversed, missing ${b.missingSuits.join(', ') || 'no suit'}. The quintessence is ${t.quintessence.card || 'unresolved'} (${t.quintessence.steps.join(' ')}). That summary card is usually the thing being underweighted.`;
    if(type === 'if-i-wait') return `Waiting keeps you with ${first.card.name} — ${meaning(first)} — and postpones ${last.card.name}. The spread does not say waiting is wrong; it says the first card is the price of it.`;
    return `Plainly: this starts with ${first.card.name} (${meaning(first)}) and ends with ${last.card.name} (${meaning(last)}). Everything between is how you get from one to the other.`;
  }

  // Rooms live in ledger.js; display settings stay here with the store.
  function settingsHtml(){
    const s = settings();
    const check = (id,label,on) => `<div class="form-group"><label><input type="checkbox" id="${id}" ${on?'checked':''}> ${label}</label></div>`;
    return `<div class="form-grid tool-form">
      ${select('setText','Text size',[['normal','Normal'],['large','Large'],['larger','Larger']],s.textSize)}
      ${select('setContrast','Contrast',[['standard','Standard'],['high','High contrast']],s.contrast)}
      ${select('setMotion','Motion and shuffle',[['full','Full — brief shuffle, cards turn over'],['reduced','Reduced'],['off','Off — cards appear at once']],s.motion)}
      <div class="form-group"><label for="setSignificator">Your significator <span class="meta-copy">(optional)</span></label>
        <input id="setSignificator" list="cardNames" value="${esc(s.significator)}" placeholder="e.g. Queen of Cups" autocomplete="off">
        <p class="meta-copy">Your significator stays in the deck and can be drawn like any other card; when it is, the technique panel says so plainly. Clear the box to stop using one.</p></div>
      ${check('setAi','Use AI readings when they are available (off means readings are made on this device only, and nothing is sent)',s.aiEnabled)}
      ${check('setPause','Pause for my first impression before the interpretation',s.firstImpressionPause)}
      ${check('setTextFirst','Open the text-only reading by default',s.textFirst)}
    </div><p class="meta-copy">Saved on this device. Your device's reduced-motion setting is always respected.</p>`;
  }
  function bindSettings(){
    const map = { setText:'textSize', setContrast:'contrast', setMotion:'motion' };
    Object.entries(map).forEach(([id,key]) => $('#'+id)?.addEventListener('change', e => { settings()[key]=e.target.value; saveStore(); applySettings(); }));
    $('#setAi')?.addEventListener('change', e => { settings().aiEnabled = e.target.checked; saveStore(); });
    $('#setPause')?.addEventListener('change', e => { settings().firstImpressionPause = e.target.checked; saveStore(); });
    $('#setTextFirst')?.addEventListener('change', e => { settings().textFirst = e.target.checked; saveStore(); });
    $('#setSignificator')?.addEventListener('change', e => { settings().significator = C.resolveCard(e.target.value) || ''; e.target.value = settings().significator; saveStore(); });
  }
  function nextTurning(now=new Date()){
    const rows = [];
    for(const y of [now.getFullYear(), now.getFullYear()+1]){
      const s = AstrologyEngine.seasonInstants(y);
      rows.push(['Ostara · March equinox',s.marchEquinox],['Litha · June solstice',s.juneSolstice],
        ['Mabon · September equinox',s.septemberEquinox],['Yule · December solstice',s.decemberSolstice]);
    }
    return rows.filter(([,d])=>d>now).sort((a,b)=>a[1]-b[1]);
  }
  function renderHome(){ window.Ledger?.onSection('today-room'); } // old name, Today room now
  function renderCustomSpreads(){
    const el = $('#customSpreadArea'); if(!el) return;
    el.innerHTML = store.spreads.length ? `<h3 class="reading-notes-title">Your spreads</h3>
      <div class="spread-grid">${store.spreads.map(s=>`<button type="button" class="spread-card ${APP.currentSpread==='custom'&&APP.currentCustomSpread?.id===s.id?'selected':''}" data-custom-spread="${esc(s.id)}">
        <span class="spread-icon">✧</span><span class="spread-name">${esc(s.title)}</span>
        <span class="spread-count">${s.positions.length} cards · ${esc(s.positions.slice(0,3).join(' · '))}</span></button>`).join('')}</div>` : '';
    $$('[data-custom-spread]', el).forEach(b => b.addEventListener('click', () => {
      APP.currentCustomSpread = store.spreads.find(s=>s.id===b.dataset.customSpread);
      APP.currentSpread = 'custom'; renderSpreadCards(); renderCustomSpreads(); updateRelationshipTools();
    }));
  }

  // --- Physical decks ---------------------------------------------------------
  const spreadChoices = () => [
    ...Object.entries(SPREAD_CONFIGS).map(([k,v])=>[k, `${v.title} (${v.n})`]),
    ...store.spreads.map(s=>[`custom:${s.id}`, `${s.title} (${s.positions.length}, yours)`])];
  function chosenSpread(key){
    if(String(key).startsWith('custom:')){
      const s = store.spreads.find(x=>x.id===key.slice(7));
      return s ? { spreadType:'custom', spread:s, positions:s.positions } : null;
    }
    return SPREAD_CONFIGS[key] ? { spreadType:key, spread:null, positions:SPREAD_CONFIGS[key].positions } : null;
  }
  // While a journal lock exists, a first impression is held in memory
  // only. Writing it into the saved draft would leave journal words
  // readable on the device, locked or not.
  let physicalFirstInMemory = '';
  const firstImpressionHeld = () => Boolean(window.Ledger?.journalEncrypted?.() || window.Ledger?.journalLocked?.());
  function physicalDraft(){
    const d = store.resume.physical || {};
    return { deckId:d.deckId||'', spreadKey:d.spreadKey||'three', intention:d.intention||'',
      entries:Array.isArray(d.entries)?d.entries:[], shadow:d.shadow||'', shadowReversed:Boolean(d.shadowReversed),
      firstImpression: firstImpressionHeld() ? physicalFirstInMemory : (d.firstImpression||'') };
  }
  function renderPhysical(){
    const el = $('#physicalContent'); if(!el) return;
    const d = physicalDraft();
    const chosen = chosenSpread(d.spreadKey) || chosenSpread('three');
    const deck = deckById(d.deckId);
    el.innerHTML = `
      <div class="form-grid tool-form">
        ${select('physDeck','Deck',[['','No deck profile'],...store.decks.map(x=>[x.id,x.name])],d.deckId)}
        ${select('physSpread','Spread',spreadChoices(),d.spreadKey)}
        <div class="form-group" style="grid-column:1/-1"><label for="physIntention">Question <span class="meta-copy">(optional)</span></label>
          <textarea id="physIntention" maxlength="500">${esc(d.intention)}</textarea></div>
      </div>
      <p class="meta-copy">Type a few letters and pick from the suggestions, or use shorthand: <strong>3 cups</strong>, <strong>q w</strong>, <strong>10 p</strong>. Tab moves position to position. Your entry is kept as a draft on this device.</p>
      <ol class="entry-list">${chosen.positions.map((p,i)=>`<li>
        <div class="form-group"><label for="physCard${i}">${i+1}. ${esc(p)}</label>
        <input id="physCard${i}" data-phys="${i}" list="cardNames" autocomplete="off" value="${esc(d.entries[i]?.card||'')}" placeholder="Card name"></div>
        <label class="rev-check"><input type="checkbox" id="physRev${i}" data-phys-rev="${i}" ${d.entries[i]?.reversed?'checked':''}> Reversed</label></li>`).join('')}
      </ol>
      <div class="form-grid tool-form">
        <div class="form-group"><label for="physShadow">Base card <span class="meta-copy">(bottom of the deck, optional)</span></label>
          <input id="physShadow" list="cardNames" autocomplete="off" value="${esc(d.shadow)}"></div>
        <div class="form-group"><label><input type="checkbox" id="physShadowRev" ${d.shadowReversed?'checked':''}> Base card reversed</label></div>
        <div class="form-group" style="grid-column:1/-1"><label for="physFirst">Your first impression <span class="meta-copy">(optional, before any interpretation; never sent to AI)</span></label>
          <textarea id="physFirst" maxlength="1500">${esc(d.firstImpression)}</textarea></div>
      </div>
      <div id="physicalSafety"></div>
      <p class="storage-warning" id="physError" role="alert"></p>
      <div class="result-actions"><button type="button" class="draw-btn" id="readPhysicalBtn">✦ Read these cards</button>
      <button type="button" class="ghost-btn" id="clearPhysicalBtn">Clear draft</button></div>
      ${deck ? deckPanelHtml(deck) : ''}
      <details class="grimoire-details" ${store.decks.length?'':'open'}><summary>✦ ${store.decks.length?'Add another deck':'Add your deck'}</summary><div class="tool-body">
        <div class="form-grid tool-form">
          <div class="form-group"><label for="newDeckName">Deck name</label><input id="newDeckName" maxlength="80" placeholder="e.g. My worn RWS"></div>
          ${select('newDeckKind','Kind',[['physical','Physical deck I own'],['original','Original deck in progress'],['digital','Digital deck']],'physical')}
          <div class="form-group"><label for="newDeckSig">Significator <span class="meta-copy">(optional)</span></label><input id="newDeckSig" list="cardNames" autocomplete="off"></div>
          <div class="form-group"><label for="newDeckNotes">Notes <span class="meta-copy">(private, never sent)</span></label><input id="newDeckNotes" maxlength="500"></div>
        </div>
        <p class="meta-copy">Original decks keep the same name for each card in your grimoire file, with room to note artwork later. No art is uploaded or sent anywhere.</p>
        <div class="result-actions"><button type="button" class="ghost-btn" id="addDeckBtn">Save deck profile</button></div>
      </div></details>
      ${store.decks.length ? `<h3 class="reading-notes-title">Your decks</h3><div class="home-grid">${store.decks.map(x=>{
        const rs = APP.readings.filter(r=>r.deckId===x.id);
        const judged = rs.filter(r=>r.journal?.outcome);
        return `<div class="home-card static"><strong>${esc(x.name)}</strong><span>${esc(x.kind)} · ${rs.length} readings · ${judged.length} outcomes judged${x.significator?` · significator ${esc(x.significator)}`:''}</span>
        <span class="tool-row"><button type="button" class="mini-btn" data-deck-use="${esc(x.id)}">Use</button>
        <button type="button" class="mini-btn" data-deck-delete="${esc(x.id)}">Delete profile</button></span></div>`;}).join('')}</div>` : ''}`;
    const persist = () => {
      physicalFirstInMemory = $('#physFirst').value;
      store.resume.physical = { deckId:$('#physDeck').value, spreadKey:$('#physSpread').value,
        intention:$('#physIntention').value, shadow:$('#physShadow').value, shadowReversed:$('#physShadowRev').checked,
        firstImpression: firstImpressionHeld() ? '' : $('#physFirst').value,
        entries:chosen.positions.map((p,i)=>({ card:$(`#physCard${i}`)?.value || '', reversed:Boolean($(`#physRev${i}`)?.checked) })) };
      saveStore();
    };
    $$('#physicalContent input, #physicalContent textarea').forEach(x=>x.addEventListener('input', persist));
    $('#physDeck').addEventListener('change', () => { persist(); renderPhysical(); });
    $('#physSpread').addEventListener('change', e => {
      store.resume.physical = { ...physicalDraft(), firstImpression: firstImpressionHeld() ? '' : physicalDraft().firstImpression, spreadKey:e.target.value, entries:[] }; saveStore(); renderPhysical(); });
    $('#clearPhysicalBtn').addEventListener('click', () => { delete store.resume.physical; physicalFirstInMemory=''; saveStore(); renderPhysical(); });
    $('#readPhysicalBtn').addEventListener('click', () => { persist(); readPhysical(chosen); });
    $('#addDeckBtn')?.addEventListener('click', () => {
      const v = C.validateDeck({ id:newId(), name:$('#newDeckName').value, kind:$('#newDeckKind').value,
        significator:C.resolveCard($('#newDeckSig').value), notes:$('#newDeckNotes').value });
      if(!v.ok) return alert(v.errors.join('\n'));
      store.decks.push(v.value);
      store.resume.physical = { ...physicalDraft(), firstImpression: firstImpressionHeld() ? '' : physicalDraft().firstImpression, deckId:v.value.id };
      saveStore(); renderPhysical();
    });
    $$('[data-deck-use]', el).forEach(b=>b.addEventListener('click',()=>{ store.resume.physical={...physicalDraft(),firstImpression: firstImpressionHeld() ? '' : physicalDraft().firstImpression,deckId:b.dataset.deckUse}; saveStore(); renderPhysical(); }));
    $$('[data-deck-delete]', el).forEach(b=>b.addEventListener('click',()=>{
      if(!confirm('Delete this deck profile? Readings made with it stay in your journal.')) return;
      store.decks = store.decks.filter(x=>x.id!==b.dataset.deckDelete); saveStore(); renderPhysical(); }));
    bindDeckPanel(deck);
  }
  function deckPanelHtml(deck){
    const rs = APP.readings.filter(r=>r.deckId===deck.id);
    return `<details class="grimoire-details" id="deckInterview"><summary>✦ ${esc(deck.name)} — deck interview</summary><div class="tool-body">
      <p class="meta-copy">Five questions, answered once and carried into later readings with this deck. ${rs.length} readings so far${deck.interviewAt?` · interviewed ${esc(fmtDate(deck.interviewAt))}`:''}.</p>
      <ol class="entry-list">${C.INTERVIEW_QUESTIONS.map(([k,label],i)=>{
        const a = deck.interview?.find(x=>x.question===k);
        return `<li><div class="form-group"><label for="intCard${i}">${esc(label)}</label>
        <input id="intCard${i}" list="cardNames" autocomplete="off" value="${esc(a?.card||'')}"></div>
        <label class="rev-check"><input type="checkbox" id="intRev${i}" ${a?.reversed?'checked':''}> Reversed</label></li>`;}).join('')}</ol>
      <p class="storage-warning" id="intError" role="alert"></p>
      <div class="result-actions"><button type="button" class="ghost-btn" id="saveInterviewBtn">Save interview</button>
      <button type="button" class="ghost-btn" id="drawInterviewBtn">Draw it for me</button></div>
    </div></details>`;
  }
  function bindDeckPanel(deck){
    if(!deck) return;
    $('#drawInterviewBtn')?.addEventListener('click', () => {
      const cards = shuffle(APP.tarotDeck).slice(0,5);
      cards.forEach((c,i)=>{ $(`#intCard${i}`).value = c.name; $(`#intRev${i}`).checked = drawnReversed(); });
    });
    $('#saveInterviewBtn')?.addEventListener('click', () => {
      const interview = [], seen = new Set();
      for(let i=0;i<5;i++){
        const raw = $(`#intCard${i}`).value.trim(); if(!raw) continue;
        const name = C.resolveCard(raw);
        if(!name || seen.has(name)) return void ($('#intError').textContent = 'Each interview card must be a known card, used once.');
        seen.add(name); interview.push({ question:C.INTERVIEW_QUESTIONS[i][0], card:name, reversed:$(`#intRev${i}`).checked });
      }
      deck.interview = interview; deck.interviewAt = new Date().toISOString();
      saveStore(); renderPhysical();
    });
  }
  function readPhysical(chosen, safetyBypass=false){
    const d = physicalDraft(), err = $('#physError');
    if(!safetyBypass && window.Ledger?.safetyGate(d.intention, $('#physicalSafety'),
      () => readPhysical(chosen, true))) return;
    if(d.firstImpression.trim() && window.Ledger?.journalLocked())
      return void (err.textContent = 'Your journal is locked. Unlock it first, or clear the first-impression note — it will not be saved unlocked.');
    const draws = [], seen = new Set();
    for(let i=0;i<chosen.positions.length;i++){
      const raw = d.entries[i]?.card?.trim();
      if(!raw) return void (err.textContent = `Position ${i+1} (${chosen.positions[i]}) is empty.`);
      const name = C.resolveCard(raw);
      if(!name) return void (err.textContent = `“${raw}” is ambiguous or unknown. Pick the full card name from the suggestions.`);
      if(seen.has(name)) return void (err.textContent = `${name} appears twice. One deck, one of each card.`);
      seen.add(name); draws.push({ card:byName(name), reversed:Boolean(d.entries[i].reversed) });
    }
    let shadow = null;
    if(d.shadow.trim()){
      const name = C.resolveCard(d.shadow);
      if(!name || seen.has(name)) return void (err.textContent = 'The base card must be a known card that is not already on the table.');
      shadow = { card:name, reversed:d.shadowReversed };
    }
    const deck = deckById(d.deckId);
    const reading = { id:newId(), publicId:createReadingId(), createdAt:new Date().toISOString(),
      spreadType:chosen.spreadType, spread:chosen.spread, positions:chosen.positions, draws,
      intention:d.intention.trim().slice(0,500), relationshipContext:null, chartSummary:chartSummaryPayload(),
      shadow, source:'physical', deckId:deck?.id || '', significator:deck?.significator || settings().significator || '',
      journal:d.firstImpression.trim() ? { firstImpression:d.firstImpression.trim().slice(0,1500),
        firstImpressionBeforeAi:true, firstImpressionAt:new Date().toISOString(), updatedAt:new Date().toISOString() } : null,
      interpretation:'' };
    delete store.resume.physical; physicalFirstInMemory = ''; saveStore();
    presentReading(reading, true);
  }
  function presentReading(reading, enhance=false){
    APP.currentReading = reading;
    APP.currentSpread = reading.spreadType === 'fan' ? 'single' : reading.spreadType;
    APP.currentCustomSpread = reading.spread || null;
    if(!APP.readings.some(r=>r.id===reading.id)) APP.readings.unshift(reading);
    reading.interpretation = composeReadingHtml(reading, 'local');
    persistReadings(); renderHistory(); renderSpreadCards(); renderCustomSpreads();
    $('#intentionInput').value = reading.intention || '';
    renderSpreadBoard($('#cardsArea'), reading.spreadType, reading.draws, reading.positions, reading.spread);
    $('#readingText').innerHTML = enhance ? composeReadingHtml(reading,'pending') : reading.interpretation;
    $('#readingPanel').classList.remove('hidden');
    ['#printReadingBtn','#shareReadingBtn','#copyReadingBtn','#deeperReadingBtn'].forEach(s=>$(s)?.classList.remove('hidden'));
    setStep(3); go('draws'); renderReadingTools(reading);
    if(enhance) enhanceTarotReading(reading);
  }

  // --- Today: actual-sky windows ---------------------------------------------
  function renderToday(){
    const el = $('#todayContent'); if(!el) return;
    const now = new Date(), phase = AstrologyEngine.moonPhase(now);
    // Next new/full Moons from the real elongation, bisected on this
    // device — the same sums as the Moon calendar, good to minutes —
    // with the mean-cycle estimate only as a fallback.
    let moon = C.moonWindow(phase.age, now);
    try {
      const elong = dt => { const s = AstrologyEngine.getPlanetSet(dt);
        return ((s.find(p=>p.name==='Moon').lon - s.find(p=>p.name==='Sun').lon) % 360 + 360) % 360; };
      const events = window.LedgerCore?.moonEvents(now, 2, elong) || [];
      const nextFull = events.find(e => e.kind === 'Full Moon')?.date;
      const nextNew = events.find(e => e.kind === 'New Moon')?.date;
      if(nextFull && nextNew) moon = { nextFull, nextNew,
        note:'Next new and full Moons worked out on this device from the real Sun and Moon; checked within a few minutes of published 2026 moments. The phase name covers a stretch of about 3.7 days, and the age in days is counted on the average cycle.' };
    } catch(e){ /* mean-cycle fallback above stands */ }
    const sky = AstrologyEngine.getPlanetSet(now);
    const fmt = d => d.toLocaleString('en-US',{weekday:'long',month:'long',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
    const chart = APP.currentChart;
    const aspects = chart?.natal?.length ? AstrologyEngine.transitAspects(chart.natal, sky) : [];
    el.innerHTML = `
      <div class="home-grid">
        <div class="home-card static"><strong>${esc(phase.name)} ${esc(phase.symbol||'')}</strong>
          <span>Moon about ${phase.age.toFixed(1)} days old in ${esc(sky.find(p=>p.name==='Moon')?.sign||'')}, about ${phase.illumination}% lit. Next full Moon about ${esc(fmtDate(moon.nextFull))}, next new Moon about ${esc(fmtDate(moon.nextNew))}.</span>
          <span class="meta-copy">${esc(moon.note)}</span>
          <button type="button" class="mini-btn" data-window="moon">Reflect with the Moon · 3 cards</button></div>
        <div class="home-card static"><strong>Sun in ${esc(sky.find(p=>p.name==='Sun')?.sign||'')}</strong>
          <span>${esc(seasonForDate(now)[1])} season. The theme turns when the sky does, in your timezone.</span>
          <button type="button" class="mini-btn" data-window="turning">Season turning · 3 cards</button></div>
      </div>
      <h3 class="reading-notes-title">Exact turning points, your local time</h3>
      <div class="table-wrap"><table class="veil-table"><caption>Worked out from the Sun\u2019s apparent longitude, accurate to roughly ten minutes</caption>
      <thead><tr><th>Turning point</th><th>When</th></tr></thead><tbody>
      ${nextTurning(now).slice(0,4).map(([label,d])=>`<tr><td><strong>${esc(label)}</strong></td><td>${esc(fmt(d))}</td></tr>`).join('')}
      </tbody></table></div>
      <h3 class="reading-notes-title">Your transits</h3>
      ${chart?.natal?.length ? (aspects.length ? `<div class="table-wrap"><table class="veil-table"><caption>Checkable contacts: today\u2019s planets against your natal chart</caption>
        <thead><tr><th>Transiting</th><th>Aspect</th><th>Natal</th><th>Orb</th><th>Tone</th></tr></thead><tbody>
        ${aspects.slice(0,8).map(a=>`<tr><td>${esc(a.transit)}</td><td>${esc(a.aspect)}</td><td>${esc(a.natal)}</td><td>${a.orb.toFixed(1)}°</td><td>${esc(a.tone)}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="result-actions"><button type="button" class="ghost-btn" data-window="transit">Reflect on the strongest transit · 3 cards</button></div>`
        : '<p>No major transit aspects within the usual orbs today. A quiet sky is also an answer.</p>')
      : `<p>Cast a birth chart and your actual transit contacts appear here, by degree. The typed birth date and time are not sent to the place finder or to AI, though planet degrees can narrow the moment.</p>
         <div class="result-actions"><button type="button" class="ghost-btn" data-go-today="birthchart">Cast my chart</button></div>`}
      <p class="meta-copy">These are windows for reflection, worked out from real positions. Nothing here promises an outcome or a date.</p>`;
    decorateTables(el);
    $$('[data-go-today]', el).forEach(b=>b.addEventListener('click',()=>go(b.dataset.goToday)));
    $$('[data-window]', el).forEach(b=>b.addEventListener('click',()=>{
      const kind = b.dataset.window;
      const spreads = {
        turning:{ title:'Season Turning', positions:['What is ending','What is turning','What to carry forward'] },
        moon:{ title: moon.waxing ? 'Waxing Moon' : 'Waning Moon',
          positions: moon.waxing ? ['The seed','What feeds it','First step'] : ['What is full','What to release','What rests'] },
        transit:{ title:'Transit Check-In', positions:['The pressure','What it asks','How to meet it'] }
      };
      const s = spreads[kind];
      APP.currentCustomSpread = { id:'', title:s.title, description:'Reflective sky-window spread',
        positions:s.positions, adjacency:[[0,1],[1,2]], columns:3 };
      APP.currentSpread = 'custom';
      $('#intentionInput').value = kind === 'transit' && aspects[0]
        ? `Transiting ${aspects[0].transit} ${aspects[0].aspect.toLowerCase()} natal ${aspects[0].natal} (orb ${aspects[0].orb.toFixed(1)}°)` : '';
      go('draws');
      drawSpread().then(()=>{ if(APP.currentReading){ APP.currentReading.source='window'; persistReadings(); } });
    }));
  }

  // --- Outcome journal ---------------------------------------------------------
  function renderJournal(){
    const el = $('#journalContent'); if(!el) return;
    if(window.Ledger?.journalLocked()){ window.Ledger.renderJournalLock(el); return; }
    if(!APP.readings.length){
      el.innerHTML = `<div class="reading-panel"><div class="reading-text"><p>No readings yet. Draw three cards or enter a physical spread, write what you notice first, and this becomes the place you find out what your readings actually do over time.</p></div>
        <div class="result-actions"><button type="button" class="draw-btn" data-j-go="read-room">Start a reading</button></div></div>`;
      $$('[data-j-go]',el).forEach(b=>b.addEventListener('click',()=>go(b.dataset.jGo)));
      return;
    }
    const due = C.journalDue(APP.readings);
    const selected = APP.readings.find(r=>r.id===journalSelected) || due[0] || APP.readings[0];
    journalSelected = selected.id;
    const j = selected.journal || {};
    const same = C.sameQuestion(APP.readings, selected);
    const judged = APP.readings.filter(r=>r.journal?.outcome && r.journal.outcome!=='too-soon');
    el.innerHTML = `
      <p class="meta-copy">${APP.readings.length} readings · ${due.length} ready to revisit · ${judged.length} outcomes judged. All of it only in this browser.</p>
      ${APP.storageWarning?`<p class="storage-warning" role="alert">${esc(APP.storageWarning)}</p>`:''}
      ${window.Ledger?.journalLocked()?'<p class="storage-warning">Journal locked: copies downloaded now contain readings without journal notes. Unlock first for a complete copy.</p>':window.Ledger?.journalEncrypted()?'<p class="meta-copy">Journal unlocked: a restorable or plain text copy will contain your journal notes readable. The locked backup below will not.</p>':''}
      <div class="form-group"><label for="journalPick">Reading</label>
        <select id="journalPick">${APP.readings.map(r=>`<option value="${esc(r.id)}" ${r.id===selected.id?'selected':''}>${esc(fmtDate(r.createdAt))} · ${esc(r.spread?.title || SPREAD_CONFIGS[r.spreadType]?.title || 'Reading')}${r.intention?` · ${esc(r.intention.slice(0,60))}`:''}${due.includes(r)?' · revisit now':''}</option>`).join('')}</select></div>
      <div class="resume-panel">
        <p><strong>${esc(selected.spread?.title || SPREAD_CONFIGS[selected.spreadType]?.title || 'Reading')}</strong> · ${esc(fmtDate(selected.createdAt))} · ${esc(readingIdentifier(selected))}${selected.source?` · ${esc(selected.source)}`:''}</p>
        ${selected.intention?`<p>Question: ${esc(selected.intention)}</p>`:''}
        <ol>${selected.draws.map((d,i)=>`<li><strong>${esc(selected.positions[i]||'')}</strong> — ${esc(d.card.name)}${d.reversed?' (reversed)':''}</li>`).join('')}</ol>
        <div class="result-actions"><button type="button" class="mini-btn" id="journalOpen">Open the full reading</button></div>
      </div>
      <div class="form-grid tool-form">
        <div class="form-group" style="grid-column:1/-1"><label for="jFirst">Your first impression ${j.firstImpressionBeforeAi?'<span class="meta-copy">(written before the interpretation)</span>':''}</label>
          <textarea id="jFirst" maxlength="1500">${esc(j.firstImpression||'')}</textarea></div>
        <div class="form-group" style="grid-column:1/-1"><label for="jCounts">What would count as it playing out?</label>
          <textarea id="jCounts" maxlength="800" placeholder="Checkable, in your own words.">${esc(j.countsAs||'')}</textarea></div>
        <div class="form-group"><label for="jRevisit">Revisit on</label><input type="date" id="jRevisit" value="${esc(j.revisitDate||'')}"></div>
        ${select('jOutcome','Outcome',[['','Not judged yet'],['too-soon','Too soon'],['played-out','Played out'],['partly','Partly'],['did-not','Did not'],['unclear','Unclear']],j.outcome||'')}
        <div class="form-group" style="grid-column:1/-1"><label for="jHappened">What actually happened?</label>
          <textarea id="jHappened" maxlength="2000">${esc(j.happened||'')}</textarea></div>
      </div>
      <div class="result-actions"><button type="button" class="draw-btn" id="jSave">Save journal entry</button></div>
      <p class="meta-copy" id="jSaved" role="status"></p>
      <h3 class="reading-notes-title">Same question, other times</h3>
      ${same.length ? `<div class="table-wrap"><table class="veil-table"><caption>Readings whose questions share most of their words</caption>
        <thead><tr><th>When</th><th>Question</th><th>Cards</th><th>Outcome</th><th></th></tr></thead><tbody>
        ${same.map(({reading:r,score})=>`<tr><td>${esc(fmtDate(r.createdAt))}<br><span class="meta-copy">${Math.round(score*100)}% alike</span></td>
          <td>${esc(r.intention)}</td><td>${r.draws.map(d=>esc(d.card.name)+(d.reversed?' ↻':'')).join(' · ')}</td>
          <td>${esc(r.journal?.outcome || 'not judged')}${r.journal?.happened?`<br><span class="meta-copy">${esc(r.journal.happened.slice(0,120))}</span>`:''}</td>
          <td><button type="button" class="mini-btn" data-j-open="${esc(r.id)}">Compare</button></td></tr>`).join('')}
        </tbody></table></div>`
        : '<p class="meta-copy">No earlier reading asks close to the same question yet. When one does, the comparison lands here — cards, outcomes, and all.</p>'}`;
    decorateTables(el);
    $('#journalPick').addEventListener('change', e => { journalSelected = e.target.value; renderJournal(); });
    $('#journalOpen').addEventListener('click', () => loadSavedReading(selected.id));
    $$('[data-j-open]', el).forEach(b=>b.addEventListener('click',()=>{ journalSelected=b.dataset.jOpen; renderJournal(); }));
    $('#jSave').addEventListener('click', () => {
      selected.journal = { ...(selected.journal||{}),
        firstImpression:$('#jFirst').value.trim().slice(0,1500),
        countsAs:$('#jCounts').value.trim().slice(0,800), revisitDate:$('#jRevisit').value,
        outcome:$('#jOutcome').value, happened:$('#jHappened').value.trim().slice(0,2000),
        updatedAt:new Date().toISOString() };
      persistReadings(); renderJournal(); renderHome();
      const n = $('#jSaved'); if(n) n.textContent = 'Saved on this device.';
    });
  }

  // --- Spread builder ------------------------------------------------------------
  function builderDraft(){
    const d = store.resume.builder || {};
    return { id:d.id||'', title:d.title||'', description:d.description||'',
      positions:Array.isArray(d.positions)&&d.positions.length?d.positions:['The situation','What helps','What comes next'],
      adjacencyText:d.adjacencyText ?? '1-2, 2-3', columns:d.columns||3 };
  }
  function builderSpread(){
    const d = builderDraft();
    const parsed = C.parseAdjacency(d.adjacencyText, d.positions.length);
    if(parsed.errors.length) return { ok:false, errors:parsed.errors };
    return C.validateSpread({ id:d.id, title:d.title, description:d.description,
      positions:d.positions, adjacency:parsed.pairs, columns:d.columns });
  }
  function renderBuilder(){
    const el = $('#builderContent'); if(!el) return;
    const d = builderDraft();
    el.innerHTML = `
      ${builderMessage?`<p class="resume-panel" role="status">${esc(builderMessage)}</p>`:''}
      <div class="form-grid tool-form">
        <div class="form-group"><label for="bTitle">Spread name</label><input id="bTitle" maxlength="80" value="${esc(d.title)}" placeholder="e.g. The Kitchen Table"></div>
        ${select('bColumns','Board columns',[['1','1'],['2','2'],['3','3'],['4','4'],['5','5']],d.columns)}
        <div class="form-group" style="grid-column:1/-1"><label for="bDesc">What it is for <span class="meta-copy">(optional)</span></label>
          <input id="bDesc" maxlength="240" value="${esc(d.description)}"></div>
      </div>
      <h3 class="reading-notes-title">Positions, in reading order</h3>
      <p class="meta-copy">The order below is the reading order, the keyboard order, and the manual-entry order. Move rows with the arrows — nothing needs dragging.</p>
      <ol class="entry-list">${d.positions.map((p,i)=>`<li>
        <div class="form-group"><label for="bPos${i}">Position ${i+1}</label>
        <input id="bPos${i}" data-b-pos="${i}" maxlength="80" value="${esc(p)}"></div>
        <span class="tool-row">
          <button type="button" class="mini-btn" data-b-move="${i}:-1" aria-label="Move position ${i+1} earlier">↑</button>
          <button type="button" class="mini-btn" data-b-move="${i}:1" aria-label="Move position ${i+1} later">↓</button>
          <button type="button" class="mini-btn" data-b-remove="${i}" aria-label="Remove position ${i+1}">Remove</button>
        </span></li>`).join('')}</ol>
      <div class="result-actions"><button type="button" class="ghost-btn" id="bAdd" ${d.positions.length>=C.LIMITS.spreadPositions?'disabled':''}>Add a position (${d.positions.length} of ${C.LIMITS.spreadPositions})</button></div>
      <div class="form-group"><label for="bAdjacency">Positions that touch <span class="meta-copy">(pairs like 1-2, 2-3 — used for elemental dignities)</span></label>
        <input id="bAdjacency" value="${esc(d.adjacencyText)}" placeholder="1-2, 2-3"></div>
      <div class="tool-row" role="group" aria-label="Positions that touch, shortcuts">
        <button type="button" class="mini-btn" data-b-adj="chain">Chain</button>
        <button type="button" class="mini-btn" data-b-adj="centre">All touch the first</button>
        <button type="button" class="mini-btn" data-b-adj="none">None</button></div>
      <p class="storage-warning" id="bError" role="alert"></p>
      <div class="result-actions">
        <button type="button" class="draw-btn" id="bSave">Save spread</button>
        <button type="button" class="ghost-btn" id="bRead">Save and read with it</button>
        <button type="button" class="ghost-btn" id="bLink">Copy spread link</button>
        <button type="button" class="ghost-btn" id="bJson">Download spread file</button>
        <button type="button" class="ghost-btn" id="bNew">Start over</button>
      </div>
      <details class="grimoire-details"><summary>✦ Bring a spread in</summary><div class="tool-body">
        <div class="form-group"><label for="bImport">Paste a spread link, or what is inside a spread file</label>
        <textarea id="bImport" placeholder="Paste the link or the file contents here"></textarea></div>
        <div class="result-actions"><button type="button" class="ghost-btn" id="bImportBtn">Load it into the builder</button></div>
      </div></details>
      ${store.spreads.length?`<h3 class="reading-notes-title">Your spreads</h3><div class="home-grid">${store.spreads.map(s=>`
        <div class="home-card static"><strong>${esc(s.title)}</strong><span>${s.positions.length} cards · ${esc(s.positions.join(' · '))}</span>
        <span class="tool-row"><button type="button" class="mini-btn" data-s-read="${esc(s.id)}">Read</button>
        <button type="button" class="mini-btn" data-s-physical="${esc(s.id)}">Physical</button>
        <button type="button" class="mini-btn" data-s-edit="${esc(s.id)}">Edit</button>
        <button type="button" class="mini-btn" data-s-delete="${esc(s.id)}">Delete</button></span></div>`).join('')}</div>`:''}`;
    const persist = () => {
      store.resume.builder = { id:d.id, title:$('#bTitle').value, description:$('#bDesc').value,
        columns:Number($('#bColumns').value), adjacencyText:$('#bAdjacency').value,
        positions:d.positions.map((p,i)=>$(`#bPos${i}`)?.value ?? p) };
      saveStore();
    };
    $$('#builderContent input, #builderContent select').forEach(x=>x.addEventListener('input', persist));
    const mutate = fn => { persist(); const cur = builderDraft(); fn(cur); store.resume.builder = cur; saveStore(); renderBuilder(); };
    $('#bAdd').addEventListener('click', () => mutate(cur => cur.positions.push('')));
    $$('[data-b-remove]',el).forEach(b=>b.addEventListener('click',()=>mutate(cur=>cur.positions.splice(Number(b.dataset.bRemove),1))));
    $$('[data-b-move]',el).forEach(b=>b.addEventListener('click',()=>{
      const [i,dir] = b.dataset.bMove.split(':').map(Number);
      mutate(cur=>{ const j=i+dir; if(j<0||j>=cur.positions.length) return;
        [cur.positions[i],cur.positions[j]]=[cur.positions[j],cur.positions[i]]; });
    }));
    $$('[data-b-adj]',el).forEach(b=>b.addEventListener('click',()=>mutate(cur=>{
      const n=cur.positions.length;
      cur.adjacencyText = b.dataset.bAdj==='chain' ? Array.from({length:n-1},(_,i)=>`${i+1}-${i+2}`).join(', ')
        : b.dataset.bAdj==='centre' ? Array.from({length:n-1},(_,i)=>`1-${i+2}`).join(', ') : '';
    })));
    const save = () => {
      persist();
      const v = builderSpread();
      if(!v.ok){ $('#bError').textContent = v.errors.join(' '); return null; }
      const spread = { ...v.value, id:v.value.id || newId() };
      const i = store.spreads.findIndex(s=>s.id===spread.id);
      if(i>=0) store.spreads[i]=spread; else store.spreads.push(spread);
      store.resume.builder = { ...builderDraft(), id:spread.id };
      saveStore(); renderCustomSpreads();
      return spread;
    };
    $('#bSave').addEventListener('click', () => { if(save()){ builderMessage='Spread saved. It is in Readings and Physical Deck now.'; renderBuilder(); } });
    $('#bRead').addEventListener('click', () => { const s=save(); if(!s) return;
      APP.currentCustomSpread=s; APP.currentSpread='custom'; renderSpreadCards(); renderCustomSpreads(); go('draws'); });
    $('#bLink').addEventListener('click', async () => {
      persist(); const v=builderSpread();
      if(!v.ok) return void ($('#bError').textContent=v.errors.join(' '));
      const url = `${location.origin}${location.pathname}#spread=${C.spreadToUrlParam(v.value)}`;
      try { await navigator.clipboard.writeText(url); $('#bError').textContent='Spread link copied. It carries the spread only — no readings, no journal.'; }
      catch(e){ $('#bError').textContent=url; }
    });
    $('#bJson').addEventListener('click', () => {
      persist(); const v=builderSpread();
      if(!v.ok) return void ($('#bError').textContent=v.errors.join(' '));
      download('the-decan-ledger-spread.json', JSON.stringify(v.value,null,2), 'application/json');
    });
    $('#bNew').addEventListener('click', () => { delete store.resume.builder; builderMessage=''; saveStore(); renderBuilder(); });
    $('#bImportBtn').addEventListener('click', () => {
      const raw = $('#bImport').value.trim();
      let v;
      if(raw.includes('#spread=')) v = C.spreadFromUrlParam(raw.split('#spread=')[1]);
      else { try { v = C.validateSpread(JSON.parse(raw)); } catch(e){ v={ok:false,errors:['That was not a spread link or a readable spread file.']}; } }
      if(!v.ok) return void ($('#bError').textContent=v.errors.join(' '));
      loadBuilder(v.value, 'Spread loaded into the builder. Nothing is saved until you say so.');
    });
    $$('[data-s-read]',el).forEach(b=>b.addEventListener('click',()=>{
      APP.currentCustomSpread=store.spreads.find(s=>s.id===b.dataset.sRead); APP.currentSpread='custom';
      renderSpreadCards(); renderCustomSpreads(); go('draws'); }));
    $$('[data-s-physical]',el).forEach(b=>b.addEventListener('click',()=>{
      store.resume.physical={...physicalDraft(),firstImpression: firstImpressionHeld() ? '' : physicalDraft().firstImpression,spreadKey:`custom:${b.dataset.sPhysical}`,entries:[]};
      saveStore(); renderPhysical(); go('physical'); }));
    $$('[data-s-edit]',el).forEach(b=>b.addEventListener('click',()=>loadBuilder(store.spreads.find(s=>s.id===b.dataset.sEdit),'')));
    $$('[data-s-delete]',el).forEach(b=>b.addEventListener('click',()=>{
      if(!confirm('Delete this spread? Past readings keep their own copy.')) return;
      store.spreads=store.spreads.filter(s=>s.id!==b.dataset.sDelete); saveStore(); renderBuilder(); renderCustomSpreads(); }));
  }
  function loadBuilder(spread, message){
    if(!spread) return;
    store.resume.builder = { id:spread.id||'', title:spread.title, description:spread.description||'',
      positions:[...spread.positions], columns:spread.columns||3,
      adjacencyText:(spread.adjacency||[]).map(([i,j])=>`${i+1}-${j+1}`).join(', ') };
    builderMessage = message; saveStore(); renderBuilder();
  }

  // --- Portable grimoire -----------------------------------------------------------
  function download(name, text, type='text/plain'){
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text],{type})); a.download = name; a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href), 4000);
  }
  const grimoireState = () => ({ readings:APP.readings, decks:store.decks, spreads:store.spreads,
    favorites:APP.favorites, settings:settings() });
  function rehydrate(r){
    return { ...r, draws:(r.draws||[]).map(d=>({ card:typeof d.card==='string'?byName(d.card):d.card, reversed:Boolean(d.reversed) }))
      .filter(d=>d.card) };
  }
  function renderGrimoire(){
    const el = $('#grimoireContent'); if(!el) return;
    const p = importPending;
    el.innerHTML = `
      <p class="meta-copy">${APP.readings.length} readings · ${store.decks.length} decks · ${store.spreads.length} spreads · ${Object.keys(APP.favorites.cards||{}).length} favorite cards. Saved only in this browser until you download a copy. The restorable file holds readings (with journal notes, when unlocked), deck profiles, your spreads, favorites, and display settings, and is the one to bring back here. The plain text file and print hold readings, decks, and spreads for reading anywhere. None of them holds study boxes, learning ticks, drafts, tone or theme choices, your 18-or-over answer, or a chart cast this visit — so a download is your grimoire, not everything this browser remembers.</p>
      ${window.Ledger?.journalLocked() ? '<p class="storage-warning" role="alert">Your journal is locked, so downloads and imports are paused here. A file made now would quietly leave your journal notes out, and a file brought in now could not keep its journal notes. Unlock the journal first.</p>' : ''}
      ${APP.storageWarning?`<p class="storage-warning" role="alert">${esc(APP.storageWarning)}</p>`:''}
      <h3 class="reading-notes-title">Take it with you</h3>
      <div class="result-actions">
        <button type="button" class="draw-btn" id="gJson">Restorable file</button>
        <button type="button" class="ghost-btn" id="gMd">Plain text file</button>
        <button type="button" class="ghost-btn" id="gPrint">Print / PDF</button>
      </div>
      <details class="grimoire-details"><summary>✦ Locked backup</summary><div class="tool-body">
        <p class="meta-copy">Locked with a passphrase only you know, all on this device. There is no way back in without it: lose the passphrase and the backup stays shut.</p>
        <div class="form-grid tool-form">
          <div class="form-group"><label for="gPass">Passphrase (8+ characters)</label><input type="password" id="gPass" autocomplete="new-password"></div>
          <div class="form-group"><label for="gPass2">Again</label><input type="password" id="gPass2" autocomplete="new-password"></div>
        </div>
        <div class="result-actions"><button type="button" class="ghost-btn" id="gEncrypted">Download locked backup</button></div>
        <p class="storage-warning" id="gEncError" role="alert"></p>
      </div></details>
      <h3 class="reading-notes-title">Bring one back</h3>
      <div class="form-grid tool-form">
        <div class="form-group"><label for="gFile">Grimoire file (restorable or locked, up to 2 MB)</label>
          <input type="file" id="gFile" accept=".json,.veil,application/json,text/plain"></div>
        <div class="form-group"><label for="gImportPass">Passphrase <span class="meta-copy">(locked files only)</span></label>
          <input type="password" id="gImportPass" autocomplete="current-password"></div>
      </div>
      <p class="storage-warning" id="gError" role="alert"></p>
      ${p ? `<div class="resume-panel" aria-live="polite">
        <h4>Before anything changes</h4>
        <p>The file holds <strong>${p.value.readings.length} readings, ${p.value.decks.length} decks, ${p.value.spreads.length} spreads</strong>.
        Already here: ${p.conflicts.readings} readings, ${p.conflicts.decks} decks, ${p.conflicts.spreads} spreads.
        ${p.skipped.readings+p.skipped.decks+p.skipped.spreads ? `Left out because they could not be read: ${p.skipped.readings} readings, ${p.skipped.decks} decks, ${p.skipped.spreads} spreads.` : 'Everything in it read cleanly.'}</p>
        <fieldset><legend>When something already exists</legend>
          <label><input type="radio" name="gStrategy" value="keep-mine" checked> Keep mine</label>
          <label><input type="radio" name="gStrategy" value="use-imported"> Use the copy from the file</label>
          <label><input type="radio" name="gStrategy" value="keep-both"> Keep both</label>
        </fieldset>
        <label><input type="checkbox" id="gSettings"> Also apply the file\u2019s display settings</label>
        <div class="result-actions"><button type="button" class="draw-btn" id="gApply">Bring it in</button>
        <button type="button" class="ghost-btn" id="gCancel">Cancel</button></div>
      </div>` : ''}
      <div id="grimoirePrint" class="hidden"></div>`;
    const lockedOut = () => { if(!window.Ledger?.journalLocked()) return false;
      const e = $('#gError'); if(e) e.textContent = 'Your journal is locked. Unlock it first, so nothing is left out quietly.'; return true; };
    $('#gJson').addEventListener('click', () => { if(lockedOut()) return;
      download('the-decan-ledger-grimoire.json', JSON.stringify(C.exportGrimoire(grimoireState()),null,2), 'application/json'); });
    $('#gMd').addEventListener('click', () => { if(lockedOut()) return; download('the-decan-ledger-grimoire.md', C.grimoireMarkdown(grimoireState())); });
    $('#gPrint').addEventListener('click', () => { if(lockedOut()) return;
      $('#grimoirePrint').innerHTML = `<div class="grimoire-reading-text">${APP.readings.map(r=>`
        <div class="grimoire-reading-title">${esc(r.spread?.title || SPREAD_CONFIGS[r.spreadType]?.title || 'Reading')} · ${esc(fmtDate(r.createdAt))}</div>
        ${r.intention?`<p><strong>Question:</strong> ${esc(r.intention)}</p>`:''}
        <ol>${r.draws.map((d,i)=>`<li><strong>${esc(r.positions[i]||'')}</strong> — ${esc(d.card.name)}${d.reversed?' (reversed)':''}</li>`).join('')}</ol>
        ${r.aiText?paragraphsToHtml(r.aiText):''}
        ${r.journal?.firstImpression?`<p><strong>First impression:</strong> ${esc(r.journal.firstImpression)}</p>`:''}
        ${r.journal?.happened?`<p><strong>What happened:</strong> ${esc(r.journal.happened)}</p>`:''}`).join('') || '<p>No readings yet.</p>'}</div>`;
      printSection('grimoirePrint','My Grimoire');
    });
    $('#gEncrypted').addEventListener('click', async () => { if(lockedOut()) return;
      const a=$('#gPass').value, b=$('#gPass2').value;
      if(a!==b) return void ($('#gEncError').textContent='The passphrases do not match.');
      try { download('the-decan-ledger-grimoire.encrypted.json',
        await C.encryptText(JSON.stringify(C.exportGrimoire(grimoireState())), a), 'application/json'); }
      catch(e){ $('#gEncError').textContent=e.message; }
    });
    $('#gFile').addEventListener('change', async e => { if(lockedOut()) return;
      const file = e.target.files[0]; if(!file) return;
      if(file.size > C.LIMITS.importBytes) return void ($('#gError').textContent='That file is over the 2 MB size limit.');
      try {
        let text = await file.text();
        if((text.includes('the-decan-ledger-grimoire-encrypted') || text.includes('the-veil-grimoire-encrypted'))) text = await C.decryptText(text, $('#gImportPass').value);
        const v = C.validateGrimoire(JSON.parse(text));
        if(!v.ok) return void ($('#gError').textContent=v.errors.join(' '));
        importPending = { ...v, conflicts:C.grimoireConflicts(
          { readings:APP.readings, decks:store.decks, spreads:store.spreads }, v.value) };
        renderGrimoire();
      } catch(err){ $('#gError').textContent = err.message || 'That file could not be read.'; }
    });
    $('#gCancel')?.addEventListener('click', () => { importPending=null; renderGrimoire(); });
    $('#gApply')?.addEventListener('click', () => { if(lockedOut()) return;
      const strategy = document.querySelector('input[name="gStrategy"]:checked')?.value || 'keep-mine';
      const merged = C.mergeGrimoire(
        { readings:APP.readings, decks:store.decks, spreads:store.spreads, favorites:APP.favorites },
        importPending.value, strategy, newId);
      APP.readings = merged.readings.map(rehydrate).filter(r=>r.draws.length === r.positions.length);
      store.decks = merged.decks; store.spreads = merged.spreads; APP.favorites = merged.favorites;
      if($('#gSettings')?.checked) store.settings = importPending.value.settings;
      importPending = null;
      persistReadings(); saveJSON(STORAGE_KEYS.favorites, APP.favorites); saveStore(); applySettings();
      renderHistory(); renderFavorites(); renderLibrary(); renderCustomSpreads();
      renderHome(); renderPhysical(); renderJournal(); renderBuilder(); renderGrimoire();
    });
  }

  // --- Wiring -----------------------------------------------------------------------
  function onSection(id){
    if(!id) return;
    // The safety page is never remembered as where you left off.
    if(id === 'safety'){ if(store.resume.section === 'safety'){ delete store.resume.section; saveStore(); } }
    else { store.resume.section = id; saveStore(); }
    if(id==='home') renderHome();
    else if(id==='today') renderToday();
    else if(id==='journal') renderJournal();
    else if(id==='grimoire') renderGrimoire();
    else if(id==='physical') renderPhysical();
    else if(id==='builder') renderBuilder();
  }
  function init(){
    applySettings();
    const dl = $('#cardNames');
    if(dl) dl.innerHTML = APP.tarotDeck.map(c=>`<option value="${esc(c.name)}"></option>`).join('');
    APP.readings = APP.readings.map(rehydrate).filter(r=>r.draws?.length);
    renderCutChoice(); renderCustomSpreads(); renderHome(); renderPhysical();
    renderToday(); renderJournal(); renderBuilder(); renderGrimoire();
    $('#easeBtn')?.addEventListener('click', () => go('settings'));
    if(location.hash.startsWith('#spread=')){
      const v = C.spreadFromUrlParam(location.hash.slice(8));
      if(v.ok){ loadBuilder({ ...v.value, id:'' }, 'A shared spread, loaded into the builder. Nothing is saved until you say so.'); go('builder'); }
      else { builderMessage = v.errors.join(' '); renderBuilder(); go('builder'); }
    }
    if(APP.currentReading) renderReadingTools(APP.currentReading);
  }
  globalThis.VeilFeatures = {
    init, onSection, shuffleRitual, cutFraction:() => selectedCut,
    shouldPause:() => settings().firstImpressionPause && !window.Ledger?.journalLocked(),
    showFirstImpressionPause, payloadExtras,
    readingDefaults:() => ({ significator:settings().significator || '', deckId:'' }),
    onReadingShown:reading => { setStep(3); renderReadingTools(reading); },
    onChartCast:() => { renderToday(); if(APP.currentReading) renderReadingTools(APP.currentReading); },
    renderHome, renderPhysical, renderToday, renderJournal, renderBuilder, renderGrimoire,
    renderReadingTools, renderCustomSpreads, presentReading, settings, settingsHtml, bindSettings, nextTurning,
    aiEnabled:() => settings().aiEnabled !== false,
    _store:() => store, _saveStore:saveStore, _setOpenTool:id => { openTool=id; }
  };
})();
