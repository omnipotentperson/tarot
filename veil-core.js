// The Decan Ledger — deterministic core: technique, correspondences, timing,
// custom spreads, deck profiles, journal, and the portable grimoire.
// Pure functions over veil-data.js (plus Web Crypto for encrypted backup).
// No DOM, no network, no AI: everything here runs the same in the browser
// and in the Node test suite, and every rule it applies is returned with
// the result so the interface can show its work.
(function(){
  const D = globalThis.VeilData;
  const LIMITS = {
    readingsStored: 200, readingsWarn: 170, readingsImport: 500,
    decks: 50, spreads: 100, spreadPositions: 15, adjacencyPairs: 40,
    clarifiersPerReading: 1, followUpsPerReading: 2,
    importBytes: 2 * 1024 * 1024, aiContacts: 12
    // Free/paid note (nothing here is a paywall): if tiers ever exist, the
    // honest hooks are clarifiersPerReading / followUpsPerReading, the
    // server rate limit and output cap in functions/api/ai-reading.js, and
    // readingsStored. Local technique, journal, and export should stay free.
  };
  const BUILTIN_SPREADS = {
    single:['Your card for today'], fan:['Chosen Card'],
    three:['Past','Present','Future'],
    celtic:['The Present','The Challenge','The Foundation','The Past','Possible Outcome','Near Future','Your Attitude','External Influences','Hopes and Fears','Final Outcome'],
    horseshoe:['Past Influences','Present Situation','Hidden Influences','Obstacles','External Influences','Best Course','Most Likely Outcome'],
    relationship:['You','Your Partner','The Connection','Strengths','Challenges','Potential'],
    yesno:['The Situation','What Helps','What Hinders','Hidden Factor','Answer'],
    situation:['Situation', 'Obstacle', 'Advice'],
    'two-paths':['Where you stand', 'Path A', 'Likely result of Path A', 'Path B', 'Likely result of Path B', 'What decides it'],
    work:['Your role', 'Strength', 'Friction', 'Support', 'Next step'],
    self:['What I show', 'What I hide', 'What I need', 'What helps'],
    'moon-cycle':['Beginning', 'Growing', 'Full light', 'Release'],
    'shadow-work':['Light', 'Shadow', 'Root', 'Integration'],
    week:['Today', 'Day two', 'Day three', 'Day four', 'Day five', 'Day six', 'Day seven'],
    elements:['Fire', 'Water', 'Air', 'Earth', 'Spirit'],
    wheel:['Imbolc', 'Ostara', 'Beltane', 'Litha', 'Lughnasadh', 'Mabon', 'Samhain', 'Yule'],
    creative:['Seed', 'Block', 'Craft', 'Next make']
  };
  // Adjacency is spatial, taken from the actual board geometry in
  // styles.css (0-based position indexes). Celtic Cross: the centre touches
  // its cross and the four arms; the staff is a chain joined at External
  // Influences. Horseshoe is the arc. Relationship is the centre and its
  // neighbours. Yes/No is the row plus the Answer under Helps/Hinders.
  const BUILTIN_ADJACENCY = {
    single:[], fan:[], three:[[0,1],[1,2]],
    celtic:[[0,1],[0,2],[0,3],[0,4],[0,5],[5,7],[6,7],[7,8],[8,9]],
    horseshoe:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6]],
    relationship:[[0,2],[0,3],[1,2],[1,4],[2,3],[2,4],[2,5]],
    yesno:[[0,1],[1,2],[2,3],[1,4],[2,4]],
    // New spreads: chains, cycles (Moon/Wheel close the ring), Elements
    // through Spirit, Two Paths from the stander to what decides it.
    situation:[[0, 1], [1, 2]],
    'two-paths':[[0, 1], [0, 3], [1, 2], [3, 4], [2, 5], [4, 5]],
    work:[[0, 1], [0, 2], [1, 3], [2, 3], [3, 4]],
    self:[[0, 1], [1, 2], [2, 3], [0, 3]],
    'moon-cycle':[[0, 1], [1, 2], [2, 3], [3, 0]],
    'shadow-work':[[0, 1], [1, 2], [2, 3], [0, 3]],
    week:[[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]],
    elements:[[0, 4], [1, 4], [2, 4], [3, 4]],
    wheel:[[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0]],
    creative:[[0, 1], [1, 2], [2, 3]]
  };
  const INTERVIEW_QUESTIONS = [
    ['voice','What is this deck\u2019s voice?'],
    ['strength','What does it read best?'],
    ['limit','What will it not do well?'],
    ['work','How should I work with it?'],
    ['lesson','What is it here to teach me?']
  ];
  const FOLLOW_UPS = {
    'plain-language':'Say the heart of it plainly',
    'next-step':'What is the smallest next step?',
    'what-am-i-missing':'What am I likely missing?',
    'shadow':'What is the shadow side here?',
    'if-i-wait':'What changes if I wait?',
    'timing-carefully':'Talk about timing, carefully'
  };
  const RANKS = ['Ace','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Page','Knight','Queen','King'];
  const majorByName = Object.fromEntries(D.MAJORS.map(m => [m[0], m]));
  const decanByName = Object.fromEntries(D.DECANS.map(d => [d[0], d]));

  const clean = (v, n) => typeof v === 'string'
    ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim().slice(0,n) : '';
  const cardName = d => typeof d === 'string' ? d : (typeof d?.card === 'string' ? d.card : d?.card?.name || '');
  const cardId = name => String(name||'').toLowerCase().replace(/^the /,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const fix360 = v => Math.round((((v % 360) + 360) % 360) * 1e6) / 1e6;

  function meta(name){
    const m = majorByName[name];
    if(m) return { name, id:cardId(name), arcana:'Major', number:m[1], element:m[2],
      correspondence:{ type:m[3], value:m[4], later:m[5] || '' }, suit:'major', rank:'' };
    const match = String(name||'').match(/^(Ace|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Page|Knight|Queen|King) of (Wands|Cups|Swords|Pentacles)$/);
    if(!match) return null;
    const rank = match[1], suit = match[2].toLowerCase();
    return { name, id:cardId(name), arcana:'Minor', suit, rank,
      number: RANKS.indexOf(rank) + 1, court: RANKS.indexOf(rank) >= 10,
      element: D.SUIT_ELEMENT[suit] };
  }
  const ALL_CARDS = [...D.MAJORS.map(m=>m[0]),
    ...['Wands','Cups','Swords','Pentacles'].flatMap(s => RANKS.map(r => `${r} of ${s}`))];

  // --- Elemental dignities -------------------------------------------------
  // golden-dawn (a modern Golden Dawn-derived adaptation, with this
  // site's own scores; Fire-Earth and Air-Water neutral is the modern
  // working, not a quotation): same element strengthens most; Fire+Air and Water+Earth
  // are friendly; Fire+Water and Air+Earth weaken each other; the rest are
  // neutral. simple-opposites: same strengthens, classic opposites weaken,
  // everything else neutral. Scores are shown, never hidden.
  function dignity(a, b, scheme='golden-dawn'){
    if(a === b) return { relation:'same element', score:2, rule:`${a} with ${b}: the same element strengthens both cards (+2).` };
    const pair = [a,b].sort().join('+');
    const hostile = ['Fire+Water','Air+Earth'];
    if(hostile.includes(pair)) return { relation:'hostile', score:-2, rule:`${a} with ${b}: these elements weaken each other (\u22122).` };
    if(scheme !== 'simple-opposites' && ['Air+Fire','Earth+Water'].includes(pair))
      return { relation:'friendly', score:1, rule:`${a} with ${b}: friendly elements support each other (+1).` };
    return { relation:'neutral', score:0, rule:`${a} with ${b}: neutral in this scheme (0).` };
  }

  function adjacencyFor(reading){
    if(reading?.spreadType === 'custom' && Array.isArray(reading.spread?.adjacency))
      return reading.spread.adjacency.filter(p => Array.isArray(p) && p.length === 2);
    return BUILTIN_ADJACENCY[reading?.spreadType] || [];
  }

  // Quintessence conventions, all user-selected:
  //  courtValues: exclude | eleven (Page 11 … King 14) | low (Page 1 … King 4)
  //  foolValue: 0 | 22        majorValues: number | exclude
  //  reversedMode: ignore (a reversed card counts the same) | subtract
  //    (a reversed card's value is taken away instead of added)
  //  reduction: digits (add digits until 0–21) | modulo (subtract 22s
  //    until 0–21) | stop22 (subtract or add 22s until 0–22, and a total
  //    that lands on 22 stops there and is read as The Fool)
  // Defaults, stated on the technique page: reversals are ignored and
  // the digits are added — the most widely used working.
  function quintessence(draws, opts={}){
    const o = { courtValues:'exclude', foolValue:0, majorValues:'number', reduction:'digits', reversedMode:'ignore', ...opts };
    const parts = [];
    for(const d of draws){
      const m = meta(cardName(d)); if(!m) continue;
      let v = null, why = '';
      if(m.arcana === 'Major'){
        if(o.majorValues === 'exclude'){ why = 'Major excluded by your setting'; }
        else { v = m.name === 'The Fool' ? Number(o.foolValue) || 0 : m.number; why = `Major ${m.number}${m.name==='The Fool' ? `, Fool counted as ${v}` : ''}`; }
      } else if(m.court){
        if(o.courtValues === 'eleven'){ v = m.number; why = `court as ${v}`; }
        else if(o.courtValues === 'low'){ v = m.number - 10; why = `court as ${v}`; }
        else why = 'court excluded by your setting';
      } else { v = m.number; why = `pip ${v}`; }
      if(v !== null && o.reversedMode === 'subtract' && d && typeof d === 'object' && d.reversed){
        v = -v; why += ', reversed so subtracted';
      }
      parts.push({ card:m.name, value:v, why });
    }
    const counted = parts.filter(p => p.value !== null);
    if(!counted.length) return { parts, sum:0, steps:['Nothing to count under these settings.'], card:null, options:o };
    const sum = counted.reduce((s,p)=>s+p.value,0);
    const steps = [`${counted.map(p=>p.value).join(' + ').replace(/\+ -/g,'\u2212 ')} = ${sum}`];
    let n = sum;
    if(o.reduction === 'stop22'){
      while(n > 22){ n -= 22; steps.push(`subtract 22 \u2192 ${n}`); }
      while(n < 0){ n += 22; steps.push(`add 22 \u2192 ${n}`); }
      if(n === 22) steps.push('22 stops here: read as The Fool.');
    } else if(o.reduction === 'modulo'){
      while(n > 21){ n -= 22; steps.push(`subtract 22 \u2192 ${n}`); }
      while(n < 0){ n += 22; steps.push(`add 22 \u2192 ${n}`); }
    } else {
      if(n < 0){ while(n < 0){ n += 22; steps.push(`add 22 \u2192 ${n}`); } }
      while(n > 21){ const ds = String(n).split('').map(Number); n = ds.reduce((s,x)=>s+x,0);
        steps.push(`${ds.join(' + ')} = ${n}`); }
    }
    const card = n === 22 && o.reduction === 'stop22' ? 'The Fool'
      : D.MAJORS.find(m => m[1] === n)?.[0] || null;
    steps.push(card ? `${n} is ${card}.` : `${n} has no Major.`);
    return { parts, sum, number:n, steps, card, options:o };
  }

  function balance(draws){
    const ms = draws.map(d => meta(cardName(d))).filter(Boolean);
    const count = vals => vals.filter(Boolean).reduce((o,v)=>(o[v]=(o[v]||0)+1,o),{});
    const pips = ms.filter(m => m.arcana === 'Minor' && !m.court);
    return {
      total: ms.length,
      majors: ms.filter(m=>m.arcana==='Major').length,
      courts: ms.filter(m=>m.court).length,
      reversed: draws.filter(d=>d?.reversed).length,
      suits: count(ms.filter(m=>m.suit!=='major').map(m=>m.suit)),
      elements: count(ms.map(m=>m.element)),
      missingSuits: Object.keys(D.SUIT_ELEMENT).filter(s => !ms.some(m=>m.suit===s)),
      numbers: count(pips.map(m=>String(m.number))),
      repeatedNumbers: Object.entries(count(pips.map(m=>String(m.number)))).filter(([,n])=>n>1).map(([n,c])=>({number:Number(n),count:c})),
      odd: pips.filter(m=>m.number%2).length, even: pips.filter(m=>!(m.number%2)).length,
      pipSum: pips.reduce((s,m)=>s+m.number,0)
    };
  }

  // One call for the whole "show your work" layer.
  function technique(reading, opts={}){
    const draws = reading.draws || [];
    const positions = reading.positions || draws.map((d,i)=>`Card ${i+1}`);
    const scheme = opts.dignityScheme === 'simple-opposites' ? 'simple-opposites' : 'golden-dawn';
    const pairs = adjacencyFor(reading)
      .filter(([i,j]) => draws[i] && draws[j])
      .map(([i,j]) => {
        const a = meta(cardName(draws[i])), b = meta(cardName(draws[j]));
        return { i, j, positions:[positions[i],positions[j]], cards:[a?.name,b?.name],
          elements:[a?.element,b?.element], ...dignity(a?.element, b?.element, scheme) };
      });
    const net = draws.map((d,i) => pairs.filter(p=>p.i===i||p.j===i).reduce((s,p)=>s+p.score,0));
    const sig = opts.significator || reading.significator || '';
    const sigMeta = sig ? meta(sig) : null;
    const shadow = reading.shadow?.card ? reading.shadow : null;
    return {
      scheme, pairs, net,
      quintessence: quintessence(draws, opts),
      balance: balance(draws),
      shadow: shadow ? { ...shadow, meta: meta(shadow.card),
        note:'The card at the base of the deck — what sits underneath the question, often unspoken.' }
        : { card:null, note:'No base card was captured for this reading, so none is invented. New draws record the bottom card; physical readings can enter it.' },
      significator: sigMeta ? { card:sig, meta:sigMeta,
        inSpread: draws.findIndex(d => cardName(d) === sig),
        note: draws.some(d => cardName(d) === sig)
          ? 'Your significator was actually drawn. Some readers take that as the reading pointing straight at you; it is a convention, not a rule.'
          : `Held in mind, not drawn. Its element is ${sigMeta.element}; compare it with the balance below.` } : null
    };
  }

  // --- Correspondences and the contact map --------------------------------
  function spanSegments(start, end){ // forward span -> non-wrapping segments
    start = fix360(start); end = fix360(end);
    return start < end ? [[start,end]] : [[start,360],[0,end]];
  }
  function correspondence(name){
    const m = meta(name); if(!m) return null;
    if(m.arcana === 'Major'){
      const c = m.correspondence;
      if(c.type === 'sign'){ const s = D.SIGNS.indexOf(c.value) * 30;
        return { kind:'sign', label:c.value, spans:[[s,s+30]], ruler:'', broad:false }; }
      if(c.type === 'planet') return { kind:'planet', label:c.value, spans:[], ruler:c.value, broad:false };
      return { kind:'element', label:`${c.value}${c.later ? ` (later linked to ${c.later})` : ''}`,
        spans:[], ruler:['Uranus','Neptune'].includes(c.later) ? c.later : '', broad:true };
    }
    const dec = decanByName[name];
    if(dec){ const s = D.SIGNS.indexOf(dec[1]) * 30 + (dec[2]-1) * 10;
      return { kind:'decan', label:`${dec[3]} in ${dec[1]} ${['I','II','III'][dec[2]-1]} (${(dec[2]-1)*10}\u2013${dec[2]*10}\u00b0 ${dec[1]})`,
        spans:[[s,s+10]], ruler:dec[3], sign:dec[1], decan:dec[2], broad:false }; }
    if(D.COURT_SPANS[name]){ const [s,e] = D.COURT_SPANS[name];
      return { kind:'court', label:`${degLabel(s)} \u2013 ${degLabel(e)}`, spans:spanSegments(s,e), ruler:'', broad:false }; }
    const signs = D.QUADRANTS[m.suit];
    return { kind:'quadrant', label:`${m.element} quadrant (${signs.join(', ')})`,
      spans:signs.map(sg => { const s = D.SIGNS.indexOf(sg)*30; return [s,s+30]; }), ruler:'', broad:true };
  }
  function degLabel(lon){
    lon = fix360(lon);
    return `${Math.round((lon % 30) * 10) / 10}\u00b0 ${D.SIGNS[Math.floor(lon/30)]}`;
  }
  const inSpans = (lon, spans) => spans.some(([s,e]) => fix360(lon) >= s && fix360(lon) < e);

  // Actual contacts only: a planet whose longitude falls inside the card's
  // span, or the card's own ruler placed by degree. Broad cards (Aces,
  // Pages, elemental Majors) are described but never claimed as contacts.
  function contactMap(draws, positions=[], natal=[], transits=[]){
    return draws.map((d,i) => {
      const name = cardName(d), corr = correspondence(name);
      const row = { index:i, position:positions[i] || `Card ${i+1}`, card:name,
        reversed:Boolean(d?.reversed), correspondence:corr, natal:[], transits:[], ruler:null };
      if(!corr) return row;
      if(!corr.broad && corr.spans.length){
        const hits = list => list.filter(p => Number.isFinite(p.lon) && inSpans(p.lon, corr.spans))
          .map(p => ({ body:p.name, lon:fix360(p.lon), sign:D.SIGNS[Math.floor(fix360(p.lon)/30)],
            degree:Math.round((fix360(p.lon)%30)*10)/10 }));
        row.natal = hits(natal); row.transits = hits(transits);
      }
      if(corr.ruler){
        const find = list => { const p = list.find(x=>x.name===corr.ruler);
          return p && Number.isFinite(p.lon) ? { body:p.name, lon:fix360(p.lon),
            sign:D.SIGNS[Math.floor(fix360(p.lon)/30)], degree:Math.round((fix360(p.lon)%30)*10)/10 } : null; };
        row.ruler = { planet:corr.ruler, natal:find(natal), transit:find(transits) };
      }
      return row;
    });
  }
  // The only contact shape AI ever sees: enums and degrees, capped.
  function aiContacts(rows, includeNatal=true){
    const out = [];
    for(const r of rows){
      if(includeNatal) for(const c of r.natal) out.push({ card:r.card, kind:'natal', body:c.body, sign:c.sign, degree:c.degree });
      for(const c of r.transits) out.push({ card:r.card, kind:'transit', body:c.body, sign:c.sign, degree:c.degree });
    }
    return out.slice(0, LIMITS.aiContacts);
  }

  // --- Traditional timing, with the uncertainty left in --------------------
  // Convention stated in the output: Wands days, Swords weeks, Cups months,
  // Pentacles seasons (some readers use years for Pentacles — that alone
  // shows why no exact date is offered). Methods are compared by rough
  // scale and disagreement is reported, not averaged away.
  const SUIT_SPEED = { wands:{unit:'days',days:1,range:[1,14]}, swords:{unit:'weeks',days:7,range:[7,56]},
    cups:{unit:'months',days:30,range:[30,180]}, pentacles:{unit:'seasons',days:91,range:[91,730]} };
  const bucket = days => days == null ? 'unknown' : days <= 14 ? 'days' : days <= 70 ? 'weeks' : days <= 180 ? 'months' : 'seasons';
  function timing(reading, sky={}){
    const draws = reading.draws || [], positions = reading.positions || [];
    let oi = positions.findIndex(p => /final outcome|most likely|^answer$/i.test(p||''));
    if(oi < 0) oi = positions.map((p,i)=>i).reverse().find(i => /outcome|answer|potential|future/i.test(positions[i]||'')) ?? -1;
    if(oi < 0) oi = draws.length - 1;
    const out = meta(cardName(draws[oi]));
    const b = balance(draws);
    const methods = [];
    const suitRows = Object.entries(b.suits).sort((x,y)=>y[1]-x[1]);
    const topSuit = suitRows.length && (suitRows.length === 1 || suitRows[0][1] > suitRows[1][1]) ? suitRows[0] : null;
    if(topSuit && b.majors <= draws.length/2){
      const s = SUIT_SPEED[topSuit[0]];
      methods.push({ method:'Suit speed', scale:s.unit,
        text:`${topSuit[1]} of ${draws.length} cards are ${topSuit[0]}. In this site's convention (Wands days, Swords weeks, Cups months, Pentacles seasons — other readers give Pentacles years, and the ranges are this site's, not a rule of the tradition) that points to ${s.unit}, not a date.` });
    } else methods.push({ method:'Suit speed', scale:'unknown',
      text: b.majors > draws.length/2 ? 'Mostly Major Arcana, which carry no suit speed. This method stays silent.' : 'The suits are tied, so there is no dominant suit to read speed from.' });
    if(out && out.arcana === 'Minor' && !out.court){
      const s = SUIT_SPEED[out.suit];
      methods.push({ method:'Number of the outcome card', scale:bucket(out.number * s.days),
        text:`${out.name} in ${positions[oi] || 'the last position'}: ${out.number} \u00d7 ${s.unit.slice(0,-1)}-scale is roughly ${out.number} ${s.unit}. Readers disagree on the unit table, so treat the scale as the message.` });
    } else methods.push({ method:'Number of the outcome card', scale:'unknown',
      text:`${out?.name || 'The outcome card'} is ${out?.court ? 'a court card — people and roles, not a count' : 'a Major — a chapter, not a count'}. No number timing.` });
    const corr = out ? correspondence(out.name) : null;
    if(corr && !corr.broad && corr.spans.length && Number.isFinite(sky.sunLon)){
      const sun = fix360(sky.sunLon);
      if(inSpans(sun, corr.spans)) methods.push({ method:'Astrological window', scale:'days',
        text:`The Sun (${degLabel(sun)}) is inside ${out.name}\u2019s span (${corr.label}) right now. If this method means anything, the window is open, not coming.` });
      else {
        const dist = Math.min(...corr.spans.map(([s]) => fix360(s - sun)));
        const weeks = dist / 0.9856 / 7;
        methods.push({ method:'Astrological window', scale:bucket(dist/0.9856),
          text:`${out.name} holds ${corr.label}. The Sun reaches that span in roughly ${Math.max(1,Math.floor(weeks))}\u2013${Math.ceil(weeks)+1} weeks (Sun moves about a degree a day). A season to watch, not an appointment.` });
      }
    } else methods.push({ method:'Astrological window', scale:'unknown',
      text: corr?.broad ? `${out?.name} holds a broad span (${corr.label}), too wide to time anything.` : 'No usable zodiac span for the outcome card.' });
    if(Number.isFinite(sky.moonAge)){
      const age = sky.moonAge, waxing = age < 14.77;
      methods.push({ method:'Moon phase', scale:'unknown', // a rhythm, not a scale to agree or disagree with
        text:`The Moon is about ${age.toFixed(0)} days old (${sky.moonPhase || (waxing?'waxing':'waning')}). Folk practice starts things while it waxes and finishes or releases while it wanes — a rhythm of a week or two, not a deadline.` });
    }
    const scales = [...new Set(methods.map(m=>m.scale).filter(s=>s!=='unknown'))];
    return { outcomeIndex:oi, outcome:out?.name || '', methods, scales,
      agreement: scales.length <= 1 ? 'The methods that can speak do not contradict each other, which is mild support for the scale — still not a date.'
        : `The methods disagree (${scales.join(' vs ')}). That disagreement is the honest answer: the cards are clearer about what than about when.`,
      caveat:'Traditional timing is folklore with arithmetic on top. No exact dates are given here, on purpose.' };
  }

  // --- Sky windows ----------------------------------------------------------
  function moonWindow(age, now=new Date()){
    const synodic = 29.530588853;
    const toFull = ((synodic/2 - age) % synodic + synodic) % synodic;
    const toNew = ((synodic - age) % synodic + synodic) % synodic;
    return { age, waxing: age < synodic/2,
      nextFull: new Date(now.getTime() + toFull*86400000),
      nextNew: new Date(now.getTime() + toNew*86400000),
      note:'Moon dates are estimates worked out from the mean lunar cycle, good to about half a day.' };
  }

  // --- Card entry -----------------------------------------------------------
  function matchCards(query, names=ALL_CARDS, excluded=[]){
    const q = clean(query, 60).toLowerCase().replace(/\s+/g,' ');
    if(!q) return [];
    const num = { '1':'ace','2':'two','3':'three','4':'four','5':'five','6':'six','7':'seven','8':'eight','9':'nine','10':'ten',
      a:'ace', p:'page', n:'knight', kn:'knight', q:'queen', k:'king' };
    const suit = { w:'wands', c:'cups', s:'swords', p:'pentacles', pent:'pentacles', coins:'pentacles', disks:'pentacles' };
    let want = q;
    const short = q.match(/^(\d{1,2}|a|p|kn|n|q|k)\s*(?:of\s*)?(w|c|s|p|pent|coins|disks|wands|cups|swords|pentacles)$/);
    if(short && num[short[1]]) want = `${num[short[1]]} of ${suit[short[2]] || short[2]}`;
    const tokens = want.split(' ').filter(t => t !== 'of' && t !== 'the');
    return names.filter(n => !excluded.includes(n))
      .map(n => { const low = n.toLowerCase();
        const score = low === want ? 100 : low.startsWith(want) ? 80
          : tokens.every(t => low.includes(t)) ? 60 : low.includes(want) ? 40 : 0;
        return { n, score }; })
      .filter(x => x.score).sort((a,b)=>b.score-a.score || a.n.localeCompare(b.n))
      .slice(0,8).map(x=>x.n);
  }
  const resolveCard = (query, names=ALL_CARDS) => {
    const exact = names.find(n => n.toLowerCase() === clean(query,60).toLowerCase());
    if(exact) return exact;
    const hits = matchCards(query, names);
    return hits.length === 1 ? hits[0] : ''; // ambiguous entry is an error to fix, never a guess
  };
  function remainingDeck(draws, extra=[]){
    const used = new Set([...draws.map(cardName), ...extra.filter(Boolean)]);
    return ALL_CARDS.filter(n => !used.has(n));
  }
  function secureRng(){ // crypto.getRandomValues; Math.random only if Web Crypto is absent
    if(globalThis.crypto?.getRandomValues){ const b=new Uint32Array(1); globalThis.crypto.getRandomValues(b); return b[0]/0x100000000; }
    return Math.random();
  }
  function pickClarifier(draws, extra=[], rng=secureRng){
    const left = remainingDeck(draws, extra);
    if(!left.length) return null;
    return { card:left[Math.floor(rng()*left.length)], reversed:rng() < 0.33 };
  }

  // --- Custom spreads -------------------------------------------------------
  function validateSpread(raw){
    const errors = [];
    if(!raw || typeof raw !== 'object') return { ok:false, errors:['Not a spread.'] };
    const title = clean(raw.title, 80);
    if(!title) errors.push('Give the spread a name.');
    const positions = (Array.isArray(raw.positions) ? raw.positions : []).map(p => clean(p, 80));
    if(!positions.length) errors.push('Add at least one position.');
    if(positions.length > LIMITS.spreadPositions) errors.push(`At most ${LIMITS.spreadPositions} positions.`);
    if(positions.some(p=>!p)) errors.push('Every position needs a label.');
    const seen = new Set(), adjacency = [];
    for(const p of (Array.isArray(raw.adjacency) ? raw.adjacency : [])){
      if(!Array.isArray(p) || p.length !== 2) { errors.push('Positions that touch must be named as two position numbers.'); continue; }
      const [i,j] = p.map(Number);
      if(!Number.isInteger(i) || !Number.isInteger(j) || i===j || i<0 || j<0 || i>=positions.length || j>=positions.length){
        errors.push('A touching pair is outside the spread.'); continue; }
      const key = [Math.min(i,j),Math.max(i,j)].join('-');
      if(!seen.has(key)){ seen.add(key); adjacency.push([Math.min(i,j),Math.max(i,j)]); }
    }
    if(adjacency.length > LIMITS.adjacencyPairs) errors.push(`At most ${LIMITS.adjacencyPairs} touching pairs.`);
    const columns = Math.min(5, Math.max(1, Math.trunc(Number(raw.columns)) || Math.min(4, positions.length || 1)));
    const id = /^[A-Za-z0-9_-]{1,64}$/.test(raw.id||'') ? raw.id : '';
    return errors.length ? { ok:false, errors:[...new Set(errors)] }
      : { ok:true, value:{ id, title, description:clean(raw.description,240), positions, adjacency, columns } };
  }
  const b64url = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const unb64url = s => decodeURIComponent(escape(atob(String(s).replace(/-/g,'+').replace(/_/g,'/'))));
  function spreadToUrlParam(spread){
    const { id, ...rest } = spread;
    return b64url(JSON.stringify({ v:1, ...rest }));
  }
  function spreadFromUrlParam(param){
    try { const raw = JSON.parse(unb64url(param)); return raw?.v === 1 ? validateSpread(raw) : { ok:false, errors:['That spread link is in a form this site does not know.'] }; }
    catch { return { ok:false, errors:['That spread link could not be read.'] }; }
  }
  function parseAdjacency(text, count){
    const pairs = [], errors = [];
    for(const part of clean(text, 400).split(/[,\n;]+/).map(s=>s.trim()).filter(Boolean)){
      const m = part.match(/^(\d{1,2})\s*[-–—:]\s*(\d{1,2})$/);
      if(!m){ errors.push(`"${part}" is not a pair like 1-2.`); continue; }
      pairs.push([Number(m[1])-1, Number(m[2])-1]);
    }
    return { pairs, errors };
  }

  // --- Deck profiles --------------------------------------------------------
  function validateDeck(raw){
    if(!raw || typeof raw !== 'object') return { ok:false, errors:['Not a deck profile.'] };
    const name = clean(raw.name, 80);
    if(!name) return { ok:false, errors:['Give the deck a name.'] };
    const imageMap = {};
    if(raw.imageMap && typeof raw.imageMap === 'object')
      for(const [k,v] of Object.entries(raw.imageMap).slice(0,78))
        if(/^[a-z0-9-]{1,40}$/.test(k) && typeof v === 'string' && /^assets\/[A-Za-z0-9._\/-]+$/.test(v) && !v.includes('..'))
          imageMap[k] = v;
    const interview = (Array.isArray(raw.interview) ? raw.interview : [])
      .filter(x => INTERVIEW_QUESTIONS.some(([k])=>k===x?.question) && ALL_CARDS.includes(x?.card))
      .slice(0,5).map(x => ({ question:x.question, card:x.card, reversed:x.reversed === true }));
    const aspect = Number(raw.aspect);
    return { ok:true, value:{
      id: /^[A-Za-z0-9_-]{1,64}$/.test(raw.id||'') ? raw.id : '',
      name, kind:['physical','original','digital'].includes(raw.kind) ? raw.kind : 'physical',
      notes:clean(raw.notes,500),
      significator: ALL_CARDS.includes(raw.significator) ? raw.significator : '',
      interview, interviewAt: clean(raw.interviewAt,40),
      // Original-deck-ready: stable card IDs (see cardId) mapped to bundled
      // asset paths, plus the deck's own proportions. No art ships yet.
      imageMap, cardBack: /^assets\/[A-Za-z0-9._\/-]+$/.test(raw.cardBack||'') && !String(raw.cardBack).includes('..') ? raw.cardBack : '',
      aspect: Number.isFinite(aspect) && aspect >= .3 && aspect <= 1.2 ? Math.round(aspect*1000)/1000 : .6
    } };
  }

  // --- Journal --------------------------------------------------------------
  const OUTCOMES = ['too-soon','played-out','partly','did-not','unclear'];
  function normalizeJournal(raw){
    if(!raw || typeof raw !== 'object') return null;
    const j = {
      firstImpression:clean(raw.firstImpression,1500),
      firstImpressionBeforeAi: raw.firstImpressionBeforeAi === true,
      firstImpressionAt:clean(raw.firstImpressionAt,40),
      countsAs:clean(raw.countsAs,800),
      revisitDate:/^\d{4}-\d{2}-\d{2}$/.test(raw.revisitDate||'') ? raw.revisitDate : '',
      happened:clean(raw.happened,2000),
      outcome:OUTCOMES.includes(raw.outcome) ? raw.outcome : '',
      updatedAt:clean(raw.updatedAt,40)
    };
    return Object.values(j).some(v => v !== '' && v !== false) ? j : null;
  }
  const STOP = new Set('the a an and or of to in on for with is it i my me we you should will would can do does what how when'.split(' '));
  const tokens = s => new Set(clean(s,500).toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(t=>t && !STOP.has(t)));
  function sameQuestion(readings, reading){
    const mine = tokens(reading?.intention);
    if(!mine.size) return [];
    return readings.filter(r => r !== reading && r.id !== reading.id).map(r => {
      const theirs = tokens(r.intention);
      if(!theirs.size) return null;
      const shared = [...mine].filter(t=>theirs.has(t)).length;
      const score = shared / Math.min(mine.size, theirs.size);
      return score >= .5 ? { reading:r, score:Math.round(score*100)/100 } : null;
    }).filter(Boolean).sort((a,b)=>b.score-a.score).slice(0,6);
  }
  const journalDue = (readings, today=new Date().toISOString().slice(0,10)) =>
    readings.filter(r => r.journal?.revisitDate && r.journal.revisitDate <= today && !r.journal.happened);

  // --- Portable grimoire ----------------------------------------------------
  function serializeReading(r){
    return {
      id:r.id, publicId:r.publicId, createdAt:r.createdAt, spreadType:r.spreadType,
      spread: r.spreadType === 'custom' ? r.spread : null,
      positions:r.positions, draws:(r.draws||[]).map(d=>({card:cardName(d), reversed:Boolean(d.reversed)})),
      intention:r.intention || '', aiText:r.aiText || '', source:r.source || 'drawn',
      deckId:r.deckId || '', significator:r.significator || '',
      shadow:r.shadow?.card ? {card:r.shadow.card, reversed:Boolean(r.shadow.reversed)} : null,
      clarifier:r.clarifier || null, followUps:r.followUps || [],
      journal:r.journal || null, chartSummary:r.chartSummary || null,
      linkedIds: r.relationshipContext
        ? [r.relationshipContext.first, r.relationshipContext.second].filter(Boolean).map(x=>x.publicId || x.id) : (r.linkedIds || [])
    };
  }
  function exportGrimoire(state){
    return { format:'the-decan-ledger-grimoire', version:1, exportedAt:new Date().toISOString(),
      readings:(state.readings||[]).map(serializeReading),
      decks:state.decks||[], spreads:state.spreads||[],
      favorites:state.favorites||{cards:{},reference:{}}, settings:state.settings||{} };
  }
  function validateReading(raw){
    if(!raw || typeof raw !== 'object') return null;
    let spread = null, positions;
    if(raw.spreadType === 'custom'){
      const v = validateSpread(raw.spread || {});
      if(!v.ok) return null;
      spread = v.value; positions = spread.positions;
    } else if(BUILTIN_SPREADS[raw.spreadType]) positions = BUILTIN_SPREADS[raw.spreadType];
    else return null;
    if(!Array.isArray(raw.draws) || raw.draws.length !== positions.length) return null;
    const seen = new Set(), draws = [];
    for(const d of raw.draws){
      const name = typeof d?.card === 'string' ? d.card : d?.card?.name;
      if(!ALL_CARDS.includes(name) || seen.has(name)) return null;
      seen.add(name); draws.push({ card:name, reversed:d.reversed === true });
    }
    const extra = x => x && ALL_CARDS.includes(x.card) && !seen.has(x.card)
      ? { card:x.card, reversed:x.reversed === true } : null;
    const clar = raw.clarifier && extra(raw.clarifier) && Number.isInteger(raw.clarifier.positionIndex)
      && raw.clarifier.positionIndex >= 0 && raw.clarifier.positionIndex < positions.length
      ? { ...extra(raw.clarifier), positionIndex:raw.clarifier.positionIndex,
          text:clean(raw.clarifier.text,3000), ai:raw.clarifier.ai === true } : null;
    const chart = raw.chartSummary && D.SIGNS.includes(raw.chartSummary.sun) && D.SIGNS.includes(raw.chartSummary.moon)
      ? { sun:raw.chartSummary.sun, moon:raw.chartSummary.moon,
          rising:D.SIGNS.includes(raw.chartSummary.rising) ? raw.chartSummary.rising : null, aspects:[] } : null;
    return {
      id:/^[A-Za-z0-9_-]{1,80}$/.test(raw.id||'') ? raw.id : '',
      publicId:/^(VEIL|LEDGER)-[A-Z0-9-]{4,24}$/.test(raw.publicId||'') ? raw.publicId : '',
      createdAt: Number.isFinite(Date.parse(raw.createdAt)) ? new Date(raw.createdAt).toISOString() : new Date().toISOString(),
      spreadType:raw.spreadType, spread, positions, draws,
      intention:clean(raw.intention,500), aiText:clean(raw.aiText,8000),
      source:['drawn','physical','fan','shared','window'].includes(raw.source) ? raw.source : 'drawn',
      deckId:/^[A-Za-z0-9_-]{0,64}$/.test(raw.deckId||'') ? raw.deckId : '',
      significator:ALL_CARDS.includes(raw.significator) ? raw.significator : '',
      shadow:extra(raw.shadow), clarifier:clar,
      followUps:(Array.isArray(raw.followUps)?raw.followUps:[])
        .filter(f => FOLLOW_UPS[f?.type]).slice(0,LIMITS.followUpsPerReading)
        .map(f => ({ type:f.type, text:clean(f.text,3000), ai:f.ai === true })),
      journal:normalizeJournal(raw.journal), chartSummary:chart,
      linkedIds:(Array.isArray(raw.linkedIds)?raw.linkedIds:[]).map(x=>clean(x,40)).filter(Boolean).slice(0,2)
    };
  }
  function sanitizeSettings(raw={}){
    const one = (v,list,d) => list.includes(v) ? v : d;
    return {
      textSize:one(raw.textSize,['normal','large','larger'],'normal'),
      contrast:one(raw.contrast,['standard','high'],'standard'),
      motion:one(raw.motion,['full','reduced','off'],'full'),
      aiEnabled: raw.aiEnabled !== false,
      firstImpressionPause: raw.firstImpressionPause !== false,
      textFirst: raw.textFirst === true,
      dignityScheme:one(raw.dignityScheme,['golden-dawn','simple-opposites'],'golden-dawn'),
      courtValues:one(raw.courtValues,['exclude','eleven','low'],'exclude'),
      majorValues:one(raw.majorValues,['number','exclude'],'number'),
      foolValue: raw.foolValue === 22 ? 22 : 0,
      reversedMode:one(raw.reversedMode,['ignore','subtract'],'ignore'),
      reduction:one(raw.reduction,['digits','modulo','stop22'],'digits'),
      significator: ALL_CARDS.includes(raw.significator) ? raw.significator : ''
    };
  }
  // Imports are rebuilt field by field from enums and capped plain text:
  // no HTML, image URLs, or meanings in a file are ever trusted, so an
  // import cannot inject markup. Invalid items are skipped and counted.
  function validateGrimoire(raw){
    if(!raw || !['the-decan-ledger-grimoire','the-veil-grimoire'].includes(raw.format) || raw.version !== 1) // old name accepted forever
      return { ok:false, errors:['This is not a Decan Ledger grimoire file.'] };
    const skipped = { readings:0, decks:0, spreads:0 };
    const readings = (Array.isArray(raw.readings)?raw.readings:[]).slice(0,LIMITS.readingsImport)
      .map(r => { const v = validateReading(r); if(!v) skipped.readings++; return v; }).filter(Boolean);
    const decks = (Array.isArray(raw.decks)?raw.decks:[]).slice(0,LIMITS.decks)
      .map(d => { const v = validateDeck(d); if(!v.ok) skipped.decks++; return v.ok ? v.value : null; }).filter(Boolean);
    const spreads = (Array.isArray(raw.spreads)?raw.spreads:[]).slice(0,LIMITS.spreads)
      .map(s => { const v = validateSpread(s); if(!v.ok) skipped.spreads++; return v.ok ? v.value : null; }).filter(Boolean);
    const favCards = {};
    for(const k of Object.keys(raw.favorites?.cards || {})) if(ALL_CARDS.includes(k)) favCards[k] = { id:k, kind:'cards' };
    const favRef = {};
    for(const k of Object.keys(raw.favorites?.reference || {}).slice(0,300))
      if(/^(candles|crystals|herbs|oils|deities):[^\u0000-\u001f]{1,80}$/.test(k)) favRef[k] = { id:k, kind:'reference' };
    return { ok:true, skipped, value:{ readings, decks, spreads,
      favorites:{cards:favCards, reference:favRef}, settings:sanitizeSettings(raw.settings || {}) } };
  }
  function grimoireConflicts(current, incoming){
    const ids = list => new Set(list.map(x=>x.id).filter(Boolean));
    const pub = new Set(current.readings.map(r=>r.publicId).filter(Boolean));
    return {
      readings: incoming.readings.filter(r => (r.id && ids(current.readings).has(r.id)) || (r.publicId && pub.has(r.publicId))).length,
      decks: incoming.decks.filter(d => d.id && ids(current.decks).has(d.id)).length,
      spreads: incoming.spreads.filter(s => s.id && ids(current.spreads).has(s.id)).length
    };
  }
  // strategy: keep-mine | use-imported | keep-both (imported copies get new ids)
  function mergeGrimoire(current, incoming, strategy='keep-mine', newId=()=>'id-'+Math.random().toString(36).slice(2,10)){
    const mergeList = (mine, theirs, keyOf) => {
      const out = [...mine], index = new Map(out.map((x,i)=>[keyOf(x),i]).filter(([k])=>k));
      for(const item of theirs){
        const key = keyOf(item);
        if(key && index.has(key)){
          if(strategy === 'use-imported') out[index.get(key)] = item;
          else if(strategy === 'keep-both') out.push({ ...item, id:newId(), publicId:item.publicId ? '' : item.publicId });
          // keep-mine: skip
        } else { if(key) index.set(key, out.length); out.push(item.id ? item : { ...item, id:newId() }); }
      }
      return out;
    };
    return {
      readings: mergeList(current.readings, incoming.readings, r => r.id || r.publicId)
        .sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))),
      decks: mergeList(current.decks, incoming.decks, d => d.id).slice(0,LIMITS.decks),
      spreads: mergeList(current.spreads, incoming.spreads, s => s.id).slice(0,LIMITS.spreads),
      favorites: { cards:{...incoming.favorites.cards, ...current.favorites.cards},
                   reference:{...incoming.favorites.reference, ...current.favorites.reference} }
    };
  }
  function grimoireMarkdown(state){
    const lines = ['# The Decan Ledger — my grimoire', '', `Exported ${new Date().toISOString().slice(0,10)}. Plain text, yours to keep.`, ''];
    for(const r of (state.readings||[]).map(serializeReading)){
      lines.push(`## ${r.spread?.title || r.spreadType} — ${String(r.createdAt).slice(0,10)}`, '');
      if(r.publicId) lines.push(`Reading ID: ${r.publicId}`);
      if(r.intention) lines.push(`Question: ${r.intention}`);
      lines.push('');
      r.draws.forEach((d,i)=>lines.push(`${i+1}. **${r.positions?.[i] || `Card ${i+1}`}** — ${d.card}${d.reversed?' (reversed)':''}`));
      if(r.shadow) lines.push(`- Base card: ${r.shadow.card}${r.shadow.reversed?' (reversed)':''}`);
      if(r.clarifier) lines.push(`- Clarifier for position ${r.clarifier.positionIndex+1}: ${r.clarifier.card}${r.clarifier.reversed?' (reversed)':''}`);
      lines.push('');
      if(r.aiText) lines.push(r.aiText, '');
      const j = r.journal;
      if(j){ lines.push('### Journal');
        if(j.firstImpression) lines.push(`- First impression${j.firstImpressionBeforeAi?' (written before the reading)':''}: ${j.firstImpression}`);
        if(j.countsAs) lines.push(`- What would count as it playing out: ${j.countsAs}`);
        if(j.revisitDate) lines.push(`- Revisit: ${j.revisitDate}`);
        if(j.happened) lines.push(`- What happened: ${j.happened}`);
        if(j.outcome) lines.push(`- Outcome: ${j.outcome}`);
        lines.push(''); }
    }
    if(state.decks?.length){ lines.push('## Decks','');
      for(const d of state.decks) lines.push(`- **${d.name}** (${d.kind})${d.significator?` · significator ${d.significator}`:''}${d.notes?` — ${d.notes}`:''}`);
      lines.push(''); }
    if(state.spreads?.length){ lines.push('## My spreads','');
      for(const s of state.spreads) lines.push(`- **${s.title}**: ${s.positions.join(' · ')}`);
      lines.push(''); }
    return lines.join('\n');
  }

  // --- Encrypted backup (Web Crypto) ---------------------------------------
  // PBKDF2-SHA256, 210,000 iterations, random 16-byte salt; AES-GCM-256,
  // random 12-byte IV. The passphrase never leaves the device and cannot be
  // recovered — the interface says so before anyone relies on it.
  const bytesToB64 = bytes => { let s=''; for(let i=0;i<bytes.length;i+=8192)
    s += String.fromCharCode(...bytes.subarray(i,i+8192)); return btoa(s); };
  const b64ToBytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function deriveKey(passphrase, salt){
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name:'PBKDF2', salt, iterations:210000, hash:'SHA-256' },
      base, { name:'AES-GCM', length:256 }, false, ['encrypt','decrypt']);
  }
  async function encryptText(text, passphrase){
    if(!passphrase || passphrase.length < 8) throw new Error('Use a passphrase of at least 8 characters.');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(passphrase, salt);
    const data = await crypto.subtle.encrypt({ name:'AES-GCM', iv }, key, new TextEncoder().encode(text));
    return JSON.stringify({ format:'the-decan-ledger-grimoire-encrypted', version:1,
      kdf:'PBKDF2-SHA256', iterations:210000, cipher:'AES-GCM-256',
      salt:bytesToB64(salt), iv:bytesToB64(iv), data:bytesToB64(new Uint8Array(data)) });
  }
  async function decryptText(fileText, passphrase){
    const raw = JSON.parse(fileText);
    if(!['the-decan-ledger-grimoire-encrypted','the-veil-grimoire-encrypted'].includes(raw?.format) || raw.version !== 1) throw new Error('Not a locked grimoire backup.');
    const key = await deriveKey(passphrase || '', b64ToBytes(raw.salt));
    try {
      const plain = await crypto.subtle.decrypt({ name:'AES-GCM', iv:b64ToBytes(raw.iv) }, key, b64ToBytes(raw.data));
      return new TextDecoder().decode(plain);
    } catch { throw new Error('That passphrase did not open the backup.'); }
  }

  globalThis.VeilCore = { LIMITS, BUILTIN_SPREADS, BUILTIN_ADJACENCY, INTERVIEW_QUESTIONS, FOLLOW_UPS,
    ALL_CARDS, OUTCOMES, clean, cardId, cardName, meta, dignity, adjacencyFor, quintessence, balance,
    technique, correspondence, contactMap, aiContacts, degLabel, timing, moonWindow, matchCards,
    resolveCard, remainingDeck, pickClarifier, validateSpread, spreadToUrlParam, spreadFromUrlParam,
    parseAdjacency, validateDeck, normalizeJournal, sameQuestion, journalDue, serializeReading,
    exportGrimoire, validateReading, validateGrimoire, grimoireConflicts, mergeGrimoire,
    grimoireMarkdown, sanitizeSettings, encryptText, decryptText };
})();
