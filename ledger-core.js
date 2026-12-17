// The Decan Ledger — pure, Node-loadable logic added 2026-12-17.
// No DOM and no network. Browser code supplies the card/reference data;
// tests supply synthetic fixtures. Every calculation that the interface
// shows a visitor is returned with its working, not just its answer.
(function(){
  'use strict';

  // --- Randomness -----------------------------------------------------------
  // Draws use crypto.getRandomValues with rejection sampling, so no value
  // is favoured by modulo bias. Math.random is only a last-resort fallback
  // for an environment with no Web Crypto at all (and the UI says so).
  function secureInt(max, cryptoLike){
    if(!Number.isInteger(max) || max <= 0) throw new Error('secureInt needs a positive integer');
    const c = cryptoLike || globalThis.crypto;
    if(c && typeof c.getRandomValues === 'function'){
      const limit = Math.floor(0x100000000 / max) * max;
      const buf = new Uint32Array(1);
      let x;
      do { c.getRandomValues(buf); x = buf[0]; } while(x >= limit);
      return x % max;
    }
    return Math.floor(Math.random() * max);
  }
  const randomnessSource = (cryptoLike) =>
    ((cryptoLike || globalThis.crypto)?.getRandomValues) ? 'crypto.getRandomValues' : 'Math.random (fallback)';
  function shuffleSecure(arr, cryptoLike){
    const copy = [...arr];
    for(let i = copy.length - 1; i > 0; i--){
      const j = secureInt(i + 1, cryptoLike);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  // Reversal chance, stated in the trust page: 33 in 100 for drawn tarot.
  const REVERSAL_PERCENT = 33;
  const drawReversed = (cryptoLike) => secureInt(100, cryptoLike) < REVERSAL_PERCENT;

  // --- Deterministic daily items ---------------------------------------------
  // FNV-1a over a labelled local date. The same date gives everyone the
  // same card/rune; it is a shared daily focus, not a personal prophecy,
  // and the interface says exactly that.
  function fnv1a(text){
    let h = 0x811c9dc5;
    for(let i = 0; i < text.length; i++){
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }
  const localDateKey = (d = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  function dailyIndex(kind, count, date = new Date()){
    const key = `the-decan-ledger:${kind}:${localDateKey(date)}`;
    return { index: fnv1a(key) % count, key, method:
      `Chosen from today\u2019s date alone, so the same date gives everyone the same ${kind === 'rune' ? 'rune' : 'card'} \u2014 the same for everyone, no account, nothing personal, upright by design.` };
  }

  // --- Numerology (local, original notes) -------------------------------------
  const NUMBER_NOTES = {
    1:'Begin one thing cleanly. A first step taken today is worth more than a perfect plan.',
    2:'Listen before deciding. The useful information today is probably in someone else\u2019s sentence.',
    3:'Say it out loud or write it down. Expression untangles what rumination tightens.',
    4:'Tend the structure: one bill, one shelf, one schedule. Small order, real relief.',
    5:'Expect a change of angle. Leave room in the day instead of filling every gap.',
    6:'Care, given and received. Check on someone, and let someone check on you.',
    7:'A quieter day suits study and honest questions. You do not have to perform certainty.',
    8:'Money, work, and leverage. Look at the actual numbers before the story about them.',
    9:'Finish or release something. Carrying it into another cycle is also a choice.'
  };
  function reduceDigits(digits){
    const steps = [];
    let list = digits.filter(n => Number.isInteger(n));
    while(list.length > 1 || list[0] > 9){
      const sum = list.reduce((s,n)=>s+n,0);
      steps.push(`${list.join(' + ')} = ${sum}`);
      if(sum <= 9){ list = [sum]; break; }
      list = String(sum).split('').map(Number);
    }
    return { value:list[0] || 9, steps };
  }
  function universalDay(date = new Date()){
    const key = localDateKey(date);
    const r = reduceDigits(key.replace(/-/g,'').split('').map(Number));
    return { date:key, ...r, note:NUMBER_NOTES[r.value],
      method:'Universal day: every digit of today\u2019s date added, then reduced to 1\u20139. A tradition, not a measurement.' };
  }
  function personalDay(birthDate, date = new Date()){
    const m = String(birthDate||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if(!m) return null;
    const month = Number(m[2]), day = Number(m[3]);
    if(month < 1 || month > 12 || day < 1 || day > 31) return null;
    const parts = [month, day, date.getFullYear(), date.getMonth()+1, date.getDate()];
    const digits = parts.join('').split('').map(Number);
    const r = reduceDigits(digits);
    return { ...r, note:NUMBER_NOTES[r.value],
      method:'Personal day: birth month and day plus today\u2019s full date, digits reduced to 1\u20139. Worked out here and not saved.' };
  }

  // --- Elder Futhark ----------------------------------------------------------
  // 24 runes, original plain meanings. Literal names are the usual
  // reconstructed Proto-Germanic glosses. "reversed" is only filled where
  // turning the glyph 180 degrees actually changes it; symmetrical runes
  // have no reversed form and the UI explains that many readers use no
  // reversals at all. There is no blank rune in the Elder Futhark; the
  // optional blank is labelled a modern addition wherever it appears.
  // [name, glyph, sound, literal, meaning, reversed-or-null, aett]
  const RUNES = [
    ['Fehu','\u16a0','f','cattle, wealth','Resources that move: money, energy, and what you can actually use. Wealth here is meant to circulate, not sit.','Resources leaking or clutched too tightly. Check what is draining before earning more.','Freyr'],
    ['Uruz','\u16a2','u','aurochs','Raw strength and health, the untamed push of life. Good for effort; respect its force.','Strength misdirected or run down. Rest is part of the work, not a failure of it.','Freyr'],
    ['Thurisaz','\u16a6','th','thorn, giant','A thorn and a defence. Something sharp needs handling with care, or a boundary needs teeth.','A boundary turned inward, or a fight picked at the wrong moment. Pause before reacting.','Freyr'],
    ['Ansuz','\u16a8','a','a god (the Odin link is later)','Speech, breath, and the message that matters. Say the true thing plainly and listen for the reply.','Words tangled or withheld. A misunderstanding is more likely than malice; check before concluding.','Freyr'],
    ['Raidho','\u16b1','r','riding, journey','The road and the rhythm of travel. Movement goes better in the right order than at the right speed.','Delays, detours, or a route that no longer fits. Re-plan rather than push.','Freyr'],
    ['Kenaz','\u16b2','k','torch or ulcer (uncertain)','Usually read as a torch: skill, craft, and light you make yourself. Even the name is argued over. Knowledge earned by doing.','The light is low: burnout, or a skill neglected. Tend the flame before showing it off.','Freyr'],
    ['Gebo','\u16b7','g','gift','A gift and the bond it makes. Exchange, partnership, and generosity with both eyes open.',null,'Freyr'],
    ['Wunjo','\u16b9','w','joy','Joy and belonging, the clan at ease. Things in their right relation feel like this.','Joy postponed or harmony faked. Name what is off; forced cheer fixes nothing.','Freyr'],
    ['Hagalaz','\u16ba','h','hail','Hail: the disruption nobody ordered. It damages, and it also clears and waters. Weather it.',null,'Hagal'],
    ['Nauthiz','\u16be','n','need','Need and constraint. Friction that teaches exactly what is necessary and what is not.',null,'Hagal'],
    ['Isa','\u16c1','i','ice','Ice: stillness, a pause, a held breath. Some things are preserved by not moving yet.',null,'Hagal'],
    ['Jera','\u16c3','j','year, harvest','The year turning and the harvest it brings. What was planted, in its own time.',null,'Hagal'],
    ['Eihwaz','\u16c7','ei (the sound is uncertain)','yew','The yew: endurance, and the axis between above and below. Bend, do not snap.',null,'Hagal'],
    ['Perthro','\u16c8','p','dice cup (uncertain)','The dice cup: chance, mystery, and what is not yet revealed. Even its name is debated, which suits it.','A secret kept too long, or a gamble taken blind. Get one more fact.','Hagal'],
    ['Algiz','\u16c9','z','elk or protection (both are proposals)','Raised hands or antlers: protection, instinct, and a clear sense of what is coming.','Guard down or instinct ignored. The warning you noticed counts.','Hagal'],
    ['Sowilo','\u16ca','s','sun','The sun: clarity, vitality, and a clean yes. Let the light show the whole picture.',null,'Hagal'],
    ['Tiwaz','\u16cf','t','Tyr','Tyr\u2019s rune: honour, fairness, and the cost of doing it properly. A straight line, kept.','A compromise that costs more than it saves, or zeal without fairness.','Tyr'],
    ['Berkano','\u16d2','b','birch','The birch: growth, renewal, and quiet beginnings that need shelter before display.','Growth stalled or a beginning exposed too soon. Protect it a while longer.','Tyr'],
    ['Ehwaz','\u16d6','e','horse','The horse: trust between partners and movement that takes two. Steady, loyal progress.',null,'Tyr'],
    ['Mannaz','\u16d7','m','human','People and the self among them. Community, memory, and being known accurately.',null,'Tyr'],
    ['Laguz','\u16da','l','water, lake','Water: flow, intuition, and what moves underneath. Swim with it and mind the depth.','Emotions flooding or intuition second-guessed. Come up for air, then decide.','Tyr'],
    ['Ingwaz','\u16dc','ng','Ing','The seed held safe: potential gathered inward before it breaks ground.',null,'Tyr'],
    ['Dagaz','\u16de','d','day','Daybreak: the turn from dark to light, and a change that is already underway.',null,'Tyr'],
    ['Othala','\u16df','o','inheritance, homeland','Inheritance and home ground: what was handed to you, and what you choose to hand on.','Old patterns or property questions tangled. Separate what is yours from what is merely familiar.','Tyr']
  ];
  const MODERN_BLANK = { name:'Blank (modern addition)', glyph:'\u25a1', sound:'', literal:'not an Elder Futhark rune',
    meaning:'A modern invention, not part of the historical 24. If you use it, read it as the unknown you chose to include.',
    reversed:null, aett:'Modern', modern:true };
  const runeObjects = () => RUNES.map(([name,glyph,sound,literal,meaning,reversed,aett]) =>
    ({ name, glyph, sound, literal, meaning, reversed, aett, modern:false }));
  function drawRunes(n, opts = {}){
    const bag = runeObjects();
    if(opts.includeModernBlank) bag.push({ ...MODERN_BLANK });
    return shuffleSecure(bag, opts.cryptoLike).slice(0, n).map(rune => ({
      rune,
      reversed: Boolean(opts.reversals && rune.reversed && drawReversed(opts.cryptoLike))
    }));
  }

  // --- Safety classification ---------------------------------------------------
  // Deliberately narrow. Ordinary grief, sadness, and talking about death
  // are NOT blocked. First-person self-harm/suicide intent pauses the
  // reading and shows human-written resources; personal abuse/assault
  // shows resources first and lets the visitor choose. Regex can miss
  // things and can be wrong, so the footer link is always there too.
  const CRISIS_PATTERNS = [
    /\b(kill|killing|end|ending|take|taking)\s+(my\s*self|myself|my\s+life|it\s+all)\b/i,
    /\b(commit|committing|attempt|attempting|planning|plan)\s+(to\s+)?(suicide|kill\s+myself|end\s+my\s+life)\b/i,
    /\b(i\s+am|i'?m|i\s+feel|feeling|been|become|becoming)\s+(so\s+|very\s+|really\s+)?suicidal\b/i,
    /\bsuicidal\s+(thoughts|urges|feelings|ideation)\b/i,
    /\b(thoughts|thinking|think)\s+(of|about)\s+(suicide|killing\s+myself|ending\s+my\s+life|hurting\s+myself)\b/i,
    /\b(want|wants|wishing|wish|going|plan|planning|intend|ready)\s+to\s+(die|be\s+dead|disappear\s+forever|not\s+exist)\b/i,
    /\bi\s+(do\s*n'?t|dont|do\s+not|never)\s+want\s+to\s+(live|be\s+alive|wake\s+up|exist)\b/i,
    /\b(hurt|hurting|harm|harming|cut|cutting|injure|injuring)\s+myself\b/i,
    /\bself[-\s]?harm(ing|ed)?\b/i,
    /\b(better\s+off\s+dead|no\s+reason\s+to\s+live|can'?t\s+go\s+on\s+(living|anymore|any\s+more)|end\s+it\s+(all\s+)?(tonight|today|now|soon))\b/i,
    /\b(overdose|overdosing)\s+(on\s+purpose|myself|tonight|today)\b/i
  ];
  const ABUSE_PATTERNS = [
    /\b(my|the)\s+(husband|wife|partner|boyfriend|girlfriend|ex|father|mother|dad|mom|parent|roommate|boss|family)\b[^.]{0,60}\b(hits?|hitting|hurts?|hurting|abus\w+|beats?|beating|chok\w+|strangl\w+|suffocat\w+|threaten\w+|controls?|stalk\w+|rap\w+|assault\w+|scares?\s+me|won'?t\s+let\s+me)\b/i,
    /\b(i\s+am|i'?m|being|been|getting|was)\s+(abused|hit|beaten|choked|strangled|suffocated|stalked|raped|assaulted|molested|threatened)\b/i,
    /\b(domestic\s+violence|sexual\s+assault|sexual\s+abuse|forced\s+(me\s+)?(to\s+have\s+)?sex|raped\s+me|assaulted\s+me|abusing\s+me|hits\s+me|hit\s+me|strangled\s+me|suffocated\s+me|choked\s+me|hurts\s+me\s+at\s+home|afraid\s+of\s+my\s+(husband|wife|partner|ex|boyfriend|girlfriend)|not\s+safe\s+at\s+home|unsafe\s+at\s+home)\b/i
  ];
  function negatedBefore(text, index){
    const before = text.slice(Math.max(0, index - 42), index).toLowerCase();
    return /\b(not|never|no\s+longer|isn'?t|aren'?t|don'?t|do\s+not|without|free\s+of)\s+(\w+\s+){0,3}$/.test(before)
      || /\b(not|never|no\s+longer)\b[^.]{0,30}$/.test(before);
  }
  function classifySafety(text){
    const t = String(text || '').slice(0, 1000);
    if(!t.trim()) return { kind:'none' };
    for(const re of CRISIS_PATTERNS){
      const m = t.match(re);
      // "I don't want to live" carries its own negation inside the match,
      // so only a negation BEFORE the matched phrase can cancel it.
      if(m && !negatedBefore(t, m.index)) return { kind:'crisis' };
    }
    for(const re of ABUSE_PATTERNS){
      const m = t.match(re);
      if(m && !negatedBefore(t, m.index)) return { kind:'abuse' };
    }
    return { kind:'none' };
  }

  // --- Question help: local rules, original always kept -----------------------
  function refineQuestion(text){
    const original = String(text || '').trim().slice(0, 500);
    if(!original) return { original, suggestions:[], note:'Write a question first, or just draw without one.' };
    const lower = original.toLowerCase();
    const suggestions = [];
    const add = (label, text2, why) => { if(text2 && text2 !== original) suggestions.push({ label, text:text2, why }); };
    if(/\b(will|when|is he|is she|does (he|she|they)|are they)\b/.test(lower))
      add('Put yourself back in it', 'What do I most need to understand about this, and what is actually in my hands?',
        'Cards read your position better than another person\u2019s mind or a fixed date.');
    if(/\b(should i|shall i)\b/.test(lower))
      add('Compare, do not outsource', 'What does each path ask of me, and what would I be choosing either way?',
        'A yes/no hides the trade. The trade is usually the answer.');
    if(lower.split(/\s+/).length > 28)
      add('One thread at a time', 'What is the first thing to understand here, before the rest?',
        'Long questions usually hold three questions. Start with the first.');
    if(/\b(why does|why is|why did)\b/.test(lower))
      add('From why to what', 'What is this showing me, and what can I do with it now?',
        'Motives are hard to verify. Your next step is not.');
    if(!suggestions.length)
      add('A plainer frame', 'What do I need to see clearly about this, and what helps?',
        'Optional. Your original question is fine as it is.');
    return { original, suggestions:suggestions.slice(0,3),
      note:'Suggestions made here by simple rules, not AI. Your original words stay in the box unless you pick one.' };
  }
  const SPREAD_RULES = [
    [/\b(choose|choice|decide|decision|either|option|path|stay or|leave or|accept)\b/i,'two-paths','You named a choice, so both paths get their own cards.'],
    [/\b(job|work|career|boss|manager|coworker|business|client|promotion)\b/i,'work','Work words, so role, friction, and support each get a position.'],
    [/\b(partner|relationship|marriage|dating|husband|wife|boyfriend|girlfriend|us\b|we\b)\b/i,'relationship','Two people are in the question.'],
    [/\b(create|creative|write|writing|book|song|art|paint|project|make|making)\b/i,'creative','A making question: seed, block, craft, next make.'],
    [/\b(shadow|pattern|again|always|stuck|habit|jealous|angry|ashamed)\b/i,'shadow-work','A repeating pattern suits light, shadow, root, integration.'],
    [/\b(week|next seven|coming days|days ahead)\b/i,'week','You asked about a stretch of days.'],
    [/\b(month|moon|cycle|lunar)\b/i,'moon-cycle','A cycle question, read in four lunar movements.'],
    [/\b(year|seasons|wheel|festival|sabbats?)\b/i,'wheel','A year question, one card per festival.'],
    [/\b(myself|who am i|identity|confidence|self)\b/i,'self','The question is about you, so the spread is too.'],
    [/\b(yes or no|yes\/no|quick answer)\b/i,'yesno','You asked for a direct lean, with its conditions shown.'],
    [/\b(everything|whole picture|big picture|life|complicated|mess)\b/i,'celtic','A big, tangled question can carry ten cards.']
  ];
  function suggestSpread(text){
    const t = String(text || '');
    for(const [re, spread, why] of SPREAD_RULES) if(re.test(t)) return { spread, why, method:'Picked by simple word-matching here, and shown so you can disagree.' };
    return { spread:'situation', why:'No strong signal, so the plain three: situation, obstacle, advice.',
      method:'Picked by simple word-matching here, and shown so you can disagree.' };
  }

  // --- Mirror: local counting, math shown --------------------------------------
  function mirrorStats(readings, metaOf){
    const list = Array.isArray(readings) ? readings : [];
    const cardCounts = {}, suitCounts = {}, spreadCounts = {}, outcomeCounts = {}, pairCounts = {};
    let draws = 0, reversed = 0, majors = 0, journaled = 0;
    const nameOf = d => typeof d?.card === 'string' ? d.card : d?.card?.name || '';
    for(const r of list){
      spreadCounts[r.spreadType || 'unknown'] = (spreadCounts[r.spreadType || 'unknown'] || 0) + 1;
      if(r.journal && (r.journal.firstImpression || r.journal.happened || r.journal.outcome)) journaled++;
      if(r.journal?.outcome) outcomeCounts[r.journal.outcome] = (outcomeCounts[r.journal.outcome] || 0) + 1;
      const names = [];
      for(const d of (r.draws || [])){
        const name = nameOf(d); if(!name) continue;
        names.push(name); draws++;
        cardCounts[name] = (cardCounts[name] || 0) + 1;
        if(d.reversed) reversed++;
        const m = metaOf ? metaOf(name) : null;
        if(m){ if(m.arcana === 'Major') majors++; else suitCounts[m.suit] = (suitCounts[m.suit] || 0) + 1; }
      }
      const uniq = [...new Set(names)].sort();
      for(let i = 0; i < uniq.length; i++) for(let j = i+1; j < uniq.length; j++){
        const k = `${uniq[i]} + ${uniq[j]}`;
        pairCounts[k] = (pairCounts[k] || 0) + 1;
      }
    }
    const top = (obj, n=8) => Object.entries(obj).sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0])).slice(0,n)
      .map(([name,count]) => ({ name, count }));
    const expectedPerCard = draws / 78;
    return {
      readings:list.length, draws, reversed, majors, journaled,
      reversalRate: draws ? reversed / draws : 0,
      majorRate: draws ? majors / draws : 0,
      expectedPerCard,
      expectedMajorRate: 22/78,
      cards: top(cardCounts, 10).map(c => ({ ...c, share: draws ? c.count/draws : 0,
        vsExpected: expectedPerCard ? c.count / expectedPerCard : 0 })),
      suits: top(suitCounts, 4), spreads: top(spreadCounts, 8),
      outcomes: top(outcomeCounts, 6),
      pairs: top(pairCounts, 8).filter(p => p.count > 1),
      caveats: [
        list.length < 20 ? `Only ${list.length} reading${list.length===1?'':'s'}: at this size, chance alone makes cards repeat and suits lean. Treat everything below as a curiosity, not a pattern.` :
        list.length < 60 ? `${list.length} readings is still a small sample. A card at twice its expected count is common by chance here.` :
        `${list.length} readings: steadier, but still your questions, your decks, and your habits \u2014 not a controlled experiment.`,
        'Physical and hand-entered readings are counted with drawn ones, and you choose when to draw and about what. That alone bends the numbers.',
        'Expected counts assume every card equally likely every time (total cards drawn \u00f7 78). Reversals are drawn at 33 in 100 on this site; your physical deck does what it does.'
      ],
      method:'Counting only, on this device. No AI, no account, nothing sent anywhere.'
    };
  }

  // --- Unified search -----------------------------------------------------------
  const tokens = s => String(s||'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(Boolean);
  function searchEntries(query, entries, opts = {}){
    const q = tokens(query);
    if(!q.length) return [];
    return (entries || [])
      .filter(e => !(opts.journalLocked && e.kind === 'journal'))
      .map(e => {
        const title = String(e.title||'').toLowerCase();
        const body = String(e.body||'').toLowerCase();
        let score = 0;
        for(const t of q){
          if(title === t) score += 40;
          else if(title.includes(t)) score += 18;
          if(body.includes(t)) score += 4;
        }
        if(q.length > 1 && title.includes(q.join(' '))) score += 30;
        return { ...e, score };
      })
      .filter(e => e.score > 0)
      .sort((a,b)=>b.score-a.score || String(a.title).localeCompare(String(b.title)))
      .slice(0, opts.limit || 30);
  }
  // Grounded tutor: retrieval over the site's own library, source shown.
  // It quotes and points; it does not invent, and it is not AI.
  function tutorAnswer(question, entries){
    const hits = searchEntries(question, entries, { limit:3 });
    if(!hits.length) return { found:false, hits:[],
      text:'The site library has nothing that matches that yet. Try a card name, a term like "quintessence", or a spread name.' };
    return { found:true, hits,
      text:'From this site\u2019s own library, word for word where quoted. No AI was used.' };
  }

  // --- Share image model (privacy first) ----------------------------------------
  function shareModel(reading, opts = {}){
    const draws = (reading?.draws || []).map((d,i) => ({
      position: reading.positions?.[i] || `Card ${i+1}`,
      card: typeof d.card === 'string' ? d.card : d.card?.name || '',
      reversed: Boolean(d.reversed)
    }));
    return {
      brand:'The Decan Ledger',
      title: opts.title || reading?.spread?.title || 'Tarot reading',
      date: reading?.createdAt ? String(reading.createdAt).slice(0,10) : localDateKey(),
      publicId: reading?.publicId || '',
      draws,
      // Intention is excluded unless the visitor explicitly opts in.
      intention: opts.includeIntention === true ? String(reading?.intention || '').slice(0,300) : '',
      footer:'For personal reflection. Journal notes are never in this image.'
    };
  }

  // --- Spaced repetition (calm Leitner boxes) ------------------------------------
  const BOX_DAYS = [0, 1, 3, 7, 14, 30];
  function gradeCard(state, name, grade, today = new Date()){
    const cur = state?.[name] || { box:0, seen:0 };
    const box = grade === 'again' ? 0
      : grade === 'easy' ? Math.min(BOX_DAYS.length-1, cur.box + 2)
      : Math.min(BOX_DAYS.length-1, cur.box + 1);
    const due = new Date(today); due.setDate(due.getDate() + BOX_DAYS[box]);
    return { ...(state||{}), [name]: { box, seen:(cur.seen||0)+1, due:localDateKey(due) } };
  }
  function studyQueue(state, allCards, today = new Date(), newPerDay = 5){
    const key = localDateKey(today);
    const due = allCards.filter(n => state?.[n] && state[n].due <= key);
    const fresh = allCards.filter(n => !state?.[n]).slice(0, newPerDay);
    return { due, fresh, queue:[...due, ...fresh],
      note:'No streaks, no scores, no shame. Miss a week and the cards simply wait.' };
  }

  // --- Glossary and learning path (original, plain) -------------------------------
  const GLOSSARY = [
    ['Spread','The shape of a reading: named positions, each with a job, so a card means something specific where it lands.'],
    ['Position','One named place in a spread, like "Obstacle". The position asks the question; the card answers it.'],
    ['Major Arcana','The 22 big cards, Fool to World. Usually read as larger themes than the suited cards.'],
    ['Minor Arcana','The 56 suited cards: Wands, Cups, Swords, Pentacles. Daily life, in detail.'],
    ['Court cards','Page, Knight, Queen, King of each suit. People, roles, or a way of behaving.'],
    ['Reversed','A card drawn upside down. Often read as blocked, inward, delayed, or in excess \u2014 not simply "the opposite".'],
    ['Shadow / base card','The card under the deck. Read as what sits beneath the question.'],
    ['Clarifier','One extra card drawn to look closer at a single position. A lens, not a second verdict.'],
    ['Significator','A card chosen to stand for a person in a reading. Optional, and traditions differ.'],
    ['Elemental dignities','Whether the elements of positions linked in the spread\u2019s design strengthen or weaken each other: Fire with Air helps, Fire with Water fights, and so on. This site shows its table.'],
    ['Quintessence','A summary card found by adding the spread\u2019s numbers and reducing. Conventions differ; this site lets you pick and shows the sum.'],
    ['Decan','A 10-degree slice of the zodiac, 36 in all. In the Golden Dawn system each numbered card 2\u201310 holds one decan, which is where this site gets its name.'],
    ['Correspondence','A traditional link between a card and a sign, planet, element, or decan. A convention, not a fact of nature.'],
    ['Transit','Where a planet is in the sky now. A transit aspect compares that current place with a planet or angle in your birth chart.'],
    ['Natal chart','The sky at the moment and place of birth. Time matters most for the Rising sign and houses.'],
    ['Orb','How far an aspect is from exact, in degrees. Smaller orb, closer contact.'],
    ['Aspect','A measured angle between planets: conjunction, sextile, square, trine, opposition.'],
    ['Aett','One of the three families of eight Elder Futhark runes. The family names used here (Freyr\u2019s, Hagal\u2019s, Tyr\u2019s) are later labels, not names the runes were carved with.'],
    ['Universal day','A numerology tradition: the date\u2019s digits reduced to 1\u20139. A lens for the day, not a measurement.'],
    ['Intention','The question or situation you hold while drawing. Clearer in, clearer out \u2014 and in the reader your question is sent to the AI company when AI is tried, so leave out anything you would not send.']
  ].map(([term, definition]) => ({ term, definition }));
  const LEARNING_PATH = [
    ['One card, honestly','Draw a daily card for a few days. Write what you notice before reading the meaning. That order is the whole skill in miniature.'],
    ['The four suits','Wands want, Cups feel, Swords think and cut, Pentacles build and keep. Sort any spread by suit before reading it card by card.'],
    ['Numbers 1 to 10','Aces begin, fives rub, tens complete or overload. Read the number first, then let the suit say where.'],
    ['The Major Arcana as a road','Fool to World is a story of growing up in public. Walk it in order once; the cards stop being strangers.'],
    ['Positions do the work','The same Tower means different things in "Obstacle" and "Advice". Practise one spread until its positions are reflexes.'],
    ['Check yourself','Journal what you thought, what would count, and what happened. Your own record beats anyone\u2019s certainty, including this site\u2019s.']
  ].map(([title, body], i) => ({ id:`step-${i+1}`, title, body }));

  // --- Calendar (.ics) ------------------------------------------------------------
  const icsEscape = s => String(s||'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\n/g,'\\n');
  const icsStamp = d => new Date(d).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  function buildIcs(events, now = new Date()){
    const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//The Decan Ledger//Moon and Wheel//EN','CALSCALE:GREGORIAN'];
    for(const e of events){
      lines.push('BEGIN:VEVENT', `UID:${icsEscape(e.uid)}@thedecanledger`, `DTSTAMP:${icsStamp(now)}`);
      if(e.allDay){
        const d = new Date(e.date);
        const key = `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
        const end = new Date(d); end.setDate(end.getDate()+1);
        const endKey = `${end.getFullYear()}${String(end.getMonth()+1).padStart(2,'0')}${String(end.getDate()).padStart(2,'0')}`;
        lines.push(`DTSTART;VALUE=DATE:${key}`, `DTEND;VALUE=DATE:${endKey}`);
      } else {
        lines.push(`DTSTART:${icsStamp(e.date)}`, `DTEND:${icsStamp(new Date(new Date(e.date).getTime() + 3600000))}`);
      }
      lines.push(`SUMMARY:${icsEscape(e.title)}`, `DESCRIPTION:${icsEscape(e.description || '')}`, 'END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }
  // New/full Moons by bisection on Sun-Moon elongation when the caller can
  // supply real longitudes; mean lunation otherwise. Either way the event
  // text says which calculation made it and how far off it may be.
  const SYNODIC = 29.530588853;
  const KNOWN_NEW_MOON_JD = 2451550.25972; // 2000-01-06, about 18:14 UTC
  const jdToDate = jd => new Date((jd - 2440587.5) * 86400000);
  const dateToJd = d => d.getTime()/86400000 + 2440587.5;
  function moonEvents(start, months = 12, elongationAt){
    const out = [];
    const startJd = dateToJd(start);
    const firstCycle = Math.floor((startJd - KNOWN_NEW_MOON_JD) / SYNODIC);
    for(let k = firstCycle; k < firstCycle + months + 2; k++){
      for(const [kind, offset, target] of [['New Moon',0,0],['Full Moon',SYNODIC/2,180]]){
        let date = jdToDate(KNOWN_NEW_MOON_JD + k*SYNODIC + offset);
        let method = 'Mean lunation from a known new Moon; the real instant can differ by several hours.';
        if(typeof elongationAt === 'function'){
          // Bisect elongation-target (wrapped to -180..180) around the mean date.
          const diff = t => { let x = ((elongationAt(new Date(t)) - target) % 360 + 360) % 360; return x > 180 ? x - 360 : x; };
          let lo = date.getTime() - 2*86400000, hi = date.getTime() + 2*86400000;
          if(diff(lo) < 0 && diff(hi) > 0){
            for(let i = 0; i < 50; i++){ const mid = (lo+hi)/2; if(diff(mid) < 0) lo = mid; else hi = mid; }
            date = new Date((lo+hi)/2);
            method = 'Worked out on this device from the Sun and Moon longitudes in the site ephemeris; checked within a few minutes of published 2026 moments; allow about half an hour, not observatory grade.';
          }
        }
        if(date >= start && out.length < months*2)
          out.push({ kind, date, method, uid:`moon-${kind.toLowerCase().replace(' ','-')}-${date.toISOString().slice(0,10)}` });
      }
    }
    return out.sort((a,b)=>a.date-b.date).slice(0, months*2);
  }
  function wheelEvents(year, seasonInstants){
    const sky = seasonInstants ? seasonInstants(year) : null;
    const astro = 'Worked out from the Sun\u2019s apparent longitude on this device, accurate to roughly ten minutes.';
    const fixed = 'Fixed festival date, local day. Traditions vary; this is the common calendar date.';
    const rows = [
      ['Imbolc', new Date(year,1,1), true, fixed],
      ['Ostara \u00b7 March equinox', sky?.marchEquinox || new Date(Date.UTC(year,2,20,12)), !sky, sky ? astro : fixed],
      ['Beltane', new Date(year,4,1), true, fixed],
      ['Litha \u00b7 June solstice', sky?.juneSolstice || new Date(Date.UTC(year,5,21,12)), !sky, sky ? astro : fixed],
      ['Lughnasadh', new Date(year,7,1), true, fixed],
      ['Mabon \u00b7 September equinox', sky?.septemberEquinox || new Date(Date.UTC(year,8,22,12)), !sky, sky ? astro : fixed],
      ['Samhain', new Date(year,9,31), true, fixed],
      ['Yule \u00b7 December solstice', sky?.decemberSolstice || new Date(Date.UTC(year,11,21,12)), !sky, sky ? astro : fixed]
    ];
    return rows.map(([title,date,allDay,method]) => ({
      title, date, allDay, method,
      uid:`wheel-${year}-${title.toLowerCase().replace(/[^a-z]+/g,'-').replace(/^-|-$/g,'')}`,
      description:`The Decan Ledger. ${method}`
    }));
  }

  // --- Journal vault crypto -------------------------------------------------------
  // AES-GCM, key stretched with PBKDF2-SHA256. The passphrase never leaves
  // the device and cannot be recovered. A verifier string inside the
  // ciphertext makes a wrong passphrase fail cleanly (GCM would anyway).
  const VAULT_ITERATIONS = 210000;
  const b64 = bytes => { let s=''; for(let i=0;i<bytes.length;i+=8192) s += String.fromCharCode(...bytes.subarray(i,i+8192)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function deriveVaultKey(passphrase, salt, cryptoLike){
    const c = cryptoLike || globalThis.crypto;
    const base = await c.subtle.importKey('raw', new TextEncoder().encode(String(passphrase||'')), 'PBKDF2', false, ['deriveKey']);
    return c.subtle.deriveKey({ name:'PBKDF2', salt, iterations:VAULT_ITERATIONS, hash:'SHA-256' },
      base, { name:'AES-GCM', length:256 }, false, ['encrypt','decrypt']);
  }
  async function encryptVault(journalsById, key, salt, cryptoLike){
    const c = cryptoLike || globalThis.crypto;
    const iv = c.getRandomValues(new Uint8Array(12));
    const plain = JSON.stringify({ verifier:'the-decan-ledger-journal', journals:journalsById || {} });
    const data = await c.subtle.encrypt({ name:'AES-GCM', iv }, key, new TextEncoder().encode(plain));
    return { v:1, kind:'the-decan-ledger-journal-vault', kdf:'PBKDF2-SHA256', iterations:VAULT_ITERATIONS,
      salt:b64(salt), iv:b64(iv), data:b64(new Uint8Array(data)),
      // Reading IDs only, so pruning never eats a journaled reading while
      // locked. No words, no dates, no outcomes are in this list.
      ids:Object.keys(journalsById || {}) };
  }
  async function decryptVault(record, passphrase, cryptoLike){
    const c = cryptoLike || globalThis.crypto;
    if(!record || record.kind !== 'the-decan-ledger-journal-vault') throw new Error('No locked journal found.');
    const salt = unb64(record.salt);
    const key = await deriveVaultKey(passphrase, salt, c);
    let plain;
    try {
      plain = await c.subtle.decrypt({ name:'AES-GCM', iv:unb64(record.iv) }, key, unb64(record.data));
    } catch(e){ throw new Error('That passphrase does not open this journal.'); }
    const parsed = JSON.parse(new TextDecoder().decode(plain));
    if(parsed.verifier !== 'the-decan-ledger-journal') throw new Error('That passphrase does not open this journal.');
    return { journals:parsed.journals || {}, key, salt };
  }

  // --- Decans (the brand wheel, and anyone else who needs the maths) -------
  // Tropical zodiac, 0 degrees Aries = longitude 0. 36 decans of 10 degrees;
  // a boundary belongs to the decan it opens (10.0 is the second decan of
  // Aries, 360 wraps to 0). Card/ruler come from the caller's DECANS table
  // (veil-data.js, Golden Dawn-style) so there is one correspondence table
  // in the site, not a copy here that can drift.
  const DECAN_SIGNS = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra',
    'Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
  function decanForLongitude(longitude, decans){
    const lon = ((Number(longitude) % 360) + 360) % 360;
    if(!Number.isFinite(lon)) return null;
    const index = Math.min(35, Math.floor(lon / 10));
    const signIndex = Math.floor(index / 3), decan = index % 3 + 1;
    const row = Array.isArray(decans) ? decans[index] : null;
    // Only trust the row if it really is this decan; a shuffled table must
    // never put the wrong card under the Sun.
    const matches = row && row[1] === DECAN_SIGNS[signIndex] && row[2] === decan;
    return { index, longitude:lon, sign:DECAN_SIGNS[signIndex], signIndex, decan,
      ordinal:['first','second','third'][decan-1],
      startDegree:(decan-1)*10, endDegree:decan*10,
      startLongitude:index*10, endLongitude:index*10+10,
      degreeInSign:lon - signIndex*30,
      card:matches ? row[0] : '', ruler:matches ? row[3] : '' };
  }

  const TONES = ['plain','gentle','direct','lyrical'];
  const DEPTHS = ['standard','simpler','deeper'];

  globalThis.LedgerCore = {
    secureInt, shuffleSecure, drawReversed, randomnessSource, REVERSAL_PERCENT,
    fnv1a, localDateKey, dailyIndex, universalDay, personalDay, NUMBER_NOTES,
    RUNES:runeObjects(), MODERN_BLANK, drawRunes, classifySafety,
    refineQuestion, suggestSpread, mirrorStats, searchEntries, tutorAnswer,
    shareModel, gradeCard, studyQueue, BOX_DAYS, GLOSSARY, LEARNING_PATH,
    buildIcs, moonEvents, wheelEvents, deriveVaultKey, encryptVault, decryptVault,
    VAULT_ITERATIONS, TONES, DEPTHS, decanForLongitude, DECAN_SIGNS
  };
})();
