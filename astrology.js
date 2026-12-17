(function(){
  const DEG = Math.PI / 180;
  const RAD = 180 / Math.PI;
  const PLANETS = ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune'];
  const SIGNS = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
  const SIGN_SYMBOLS = ['♈','♉','♊','♋','♌','♍','♎','♏','♐','♑','♒','♓'];
  const ELEMENT_BY_SIGN = {Aries:'Fire',Taurus:'Earth',Gemini:'Air',Cancer:'Water',Leo:'Fire',Virgo:'Earth',Libra:'Air',Scorpio:'Water',Sagittarius:'Fire',Capricorn:'Earth',Aquarius:'Air',Pisces:'Water'};

  function fixAngle(v){ v%=360; return v<0 ? v+360 : v; }
  function sin(v){ return Math.sin(v*DEG); }
  function cos(v){ return Math.cos(v*DEG); }
  function atan2(y,x){ return Math.atan2(y,x)*RAD; }
  function asin(v){ return Math.asin(v)*RAD; }

  function daysSinceJ2000(date){ return (date.getTime()/86400000) - 10956; } // d = days since 2000 Jan 0.0 (the epoch these orbital elements use)
  function julianDay(date){ return date.getTime()/86400000 + 2440587.5; }
  function kepler(M,e){
    let E = M + e*RAD*sin(M)*(1 + e*cos(M));
    for(let i=0;i<8;i++){
      const delta = (E - e*RAD*sin(E) - M) / (1 - e*cos(E));
      E -= delta;
      if(Math.abs(delta) < 1e-5) break;
    }
    return E;
  }
  function planetElements(name,d){
    const e = {
      Mercury:{N:48.3313 + 3.24587e-5*d, i:7.0047 + 5.00e-8*d, w:29.1241 + 1.01444e-5*d, a:0.387098, e:0.205635 + 5.59e-10*d, M:168.6562 + 4.0923344368*d},
      Venus:{N:76.6799 + 2.46590e-5*d, i:3.3946 + 2.75e-8*d, w:54.8910 + 1.38374e-5*d, a:0.723330, e:0.006773 - 1.302e-9*d, M:48.0052 + 1.6021302244*d},
      Earth:{N:0, i:0, w:282.9404 + 4.70935e-5*d, a:1.000000, e:0.016709 - 1.151e-9*d, M:356.0470 + 0.9856002585*d},
      Mars:{N:49.5574 + 2.11081e-5*d, i:1.8497 - 1.78e-8*d, w:286.5016 + 2.92961e-5*d, a:1.523688, e:0.093405 + 2.516e-9*d, M:18.6021 + 0.5240207766*d},
      Jupiter:{N:100.4542 + 2.76854e-5*d, i:1.3030 - 1.557e-7*d, w:273.8777 + 1.64505e-5*d, a:5.20256, e:0.048498 + 4.469e-9*d, M:19.8950 + 0.0830853001*d},
      Saturn:{N:113.6634 + 2.38980e-5*d, i:2.4886 - 1.081e-7*d, w:339.3939 + 2.97661e-5*d, a:9.55475, e:0.055546 - 9.499e-9*d, M:316.9670 + 0.0334442282*d},
      Uranus:{N:74.0005 + 1.3978e-5*d, i:0.7733 + 1.9e-8*d, w:96.6612 + 3.0565e-5*d, a:19.18171 - 1.55e-8*d, e:0.047318 + 7.45e-9*d, M:142.5905 + 0.011725806*d},
      Neptune:{N:131.7806 + 3.0173e-5*d, i:1.7700 - 2.55e-7*d, w:272.8461 - 6.027e-6*d, a:30.05826 + 3.313e-8*d, e:0.008606 + 2.15e-9*d, M:260.2471 + 0.005995147*d},
      Moon:{N:125.1228 - 0.0529538083*d, i:5.1454, w:318.0634 + 0.1643573223*d, a:60.2666, e:0.054900, M:115.3654 + 13.0649929509*d}
    };
    return e[name];
  }
  function heliocentric(name,d){
    const p = planetElements(name,d);
    const E = kepler(fixAngle(p.M), p.e);
    const xv = p.a * (cos(E) - p.e);
    const yv = p.a * (Math.sqrt(1 - p.e*p.e) * sin(E));
    const v = atan2(yv, xv);
    const r = Math.sqrt(xv*xv + yv*yv);
    const xh = r * (cos(p.N)*cos(v+p.w) - sin(p.N)*sin(v+p.w)*cos(p.i));
    const yh = r * (sin(p.N)*cos(v+p.w) + cos(p.N)*sin(v+p.w)*cos(p.i));
    const zh = r * (sin(v+p.w)*sin(p.i));
    return {x:xh,y:yh,z:zh,r};
  }
  function sunPosition(d){
    const earth = heliocentric('Earth', d);
    const lon = fixAngle(atan2(earth.y, earth.x)); // Earth's w includes the 180° flip; no extra rotation
    return {lon, symbol:'☉'};
  }
  function moonPosition(d){
    const p = planetElements('Moon', d);
    const E = kepler(fixAngle(p.M), p.e);
    const xv = p.a * (cos(E) - p.e);
    const yv = p.a * (Math.sqrt(1 - p.e*p.e) * sin(E));
    const v = atan2(yv, xv);
    const r = Math.sqrt(xv*xv + yv*yv);
    let lon = fixAngle(atan2(
      r * (sin(p.N)*cos(v+p.w) + cos(p.N)*sin(v+p.w)*cos(p.i)),
      r * (cos(p.N)*cos(v+p.w) - sin(p.N)*sin(v+p.w)*cos(p.i))
    ));
    // Schlyter's perturbation arguments: Ms/Mm are mean ANOMALIES, not
    // longitudes. Ls = Ms + ws, Lm = Mm + wm + Nm, D = Lm - Ls, F = Lm - Nm.
    // (The 'Earth' elements above are the Sun's geocentric elements.)
    const sun = planetElements('Earth', d);
    const Ms = fixAngle(sun.M);
    const Mm = fixAngle(p.M);
    const Ls = fixAngle(Ms + sun.w);
    const Lm = fixAngle(Mm + p.w + p.N);
    const D = fixAngle(Lm - Ls);
    const F = fixAngle(Lm - p.N);
    lon += -1.274 * sin(fixAngle(Mm - 2*D))
         + 0.658 * sin(2*D)
         - 0.186 * sin(Ms)
         - 0.059 * sin(fixAngle(2*Mm - 2*D))
         - 0.057 * sin(fixAngle(Mm - 2*D + Ms))
         + 0.053 * sin(fixAngle(Mm + 2*D))
         + 0.046 * sin(fixAngle(2*D - Ms))
         + 0.041 * sin(fixAngle(Mm - Ms))
         - 0.035 * sin(D)
         - 0.031 * sin(fixAngle(Mm + Ms))
         - 0.015 * sin(fixAngle(2*F - 2*D))
         + 0.011 * sin(fixAngle(Mm - 4*D));
    return {lon:fixAngle(lon), symbol:'☽'};
  }
  function planetLongitude(name,d){
    if(name==='Sun') return sunPosition(d).lon;
    if(name==='Moon') return moonPosition(d).lon;
    const earth = heliocentric('Earth', d);
    const p = heliocentric(name, d);
    const xg = p.x + earth.x; // earth vector points sunward in this convention
    const yg = p.y + earth.y;
    return fixAngle(atan2(yg, xg));
  }
  // --- The real ephemeris --------------------------------------------------
  // Planet places come from Astronomy Engine (Don Cross, MIT; the
  // vendored astronomy-engine.min.js, a truncated VSOP87 series),
  // checked against JPL Horizons-class values: worst longitude error
  // about a third of an arcminute for any body across 1900–2050. The
  // simplified Schlyter sums above remain only as a fallback for
  // contexts where the vendored file did not load (their Jupiter and
  // Saturn can be out by up to about half a degree in far years, which
  // is exactly what this replaces).
  const AE = (typeof globalThis !== 'undefined' && globalThis.Astronomy) || null;
  function aeLongitude(name, date){
    if(!AE) return null;
    try {
      if(name === 'Sun') return fixAngle(AE.SunPosition(date).elon);
      if(name === 'Moon') return fixAngle(AE.EclipticGeoMoon(date).lon);
      const body = AE.Body && AE.Body[name];
      if(!body) return null;
      return fixAngle(AE.Ecliptic(AE.GeoVector(body, date, true)).elon);
    } catch(e){ return null; }
  }
  function signOf(lon){
    const index = Math.floor(fixAngle(lon)/30);
    return {name:SIGNS[index], symbol:SIGN_SYMBOLS[index], degree:fixAngle(lon)%30, index};
  }
  function localSidereal(dateUTC, lon){
    const jd = dateUTC.getTime()/86400000 + 2440587.5;
    const T = (jd - 2451545.0)/36525;
    let GMST = 280.46061837 + 360.98564736629*(jd-2451545) + 0.000387933*T*T - T*T*T/38710000;
    return fixAngle(GMST + lon);
  }
  function ascendant(dateUTC, lat, lon){
    const eps = 23.4393 - 3.563E-7 * daysSinceJ2000(dateUTC);
    const LST = localSidereal(dateUTC, lon);
    const y = cos(LST);
    const x = -(sin(LST)*cos(eps) + Math.tan(lat*DEG)*sin(eps));
    return fixAngle(atan2(y, x));
  }
  function mc(dateUTC, lon){
    const eps = 23.4393 - 3.563E-7 * daysSinceJ2000(dateUTC);
    const LST = localSidereal(dateUTC, lon);
    return fixAngle(atan2(sin(LST), cos(LST)*cos(eps))); // full-quadrant MC
  }
  async function geocodeCity(query){
    if(!query || !query.trim()) return null;
    try {
      const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=' + encodeURIComponent(query.trim());
      const res = await fetch(url, {headers:{'Accept':'application/json'}});
      const data = await res.json();
      if(!data || !data[0]) return null;
      return {
        lat: Number(data[0].lat),
        lon: Number(data[0].lon),
        displayName: data[0].display_name,
        // How many places share this name, so the chart can say when
        // the first match might be the wrong Springfield.
        matchCount: Array.isArray(data) ? data.length : 1
      };
    } catch(e){ return null; }
  }
  async function timezoneNameFor(lat, lon){
    // Real IANA timezone for the coordinates (handles political boundaries & DST).
    try {
      const res = await fetch(`https://timeapi.io/api/timezone/coordinate?latitude=${lat}&longitude=${lon}`);
      const data = await res.json();
      if(data && data.timeZone) return data.timeZone;
    } catch(e){}
    return null;
  }
  const __dtfCache = {};
  function zoneOffsetMinutes(iana, dateUTC){
    // UTC offset (minutes) of an IANA zone at a specific instant — DST-aware.
    let dtf = __dtfCache[iana];
    if(!dtf){
      dtf = new Intl.DateTimeFormat('en-US', { timeZone: iana, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false });
      __dtfCache[iana] = dtf;
    }
    const parts = {};
    dtf.formatToParts(dateUTC).forEach(p => { parts[p.type] = p.value; });
    const asUTC = Date.UTC(+parts.year, +parts.month - 1, +parts.day, (+parts.hour) % 24, +parts.minute, +parts.second);
    return Math.round((asUTC - dateUTC.getTime()) / 60000);
  }
  function zonedLocalToUTC(dateStr, timeStr, iana){
    // Convert a wall-clock time in an IANA zone to a UTC Date (iterated for DST transitions).
    const [y,m,d] = dateStr.split('-').map(Number);
    const [hh,mm] = (timeStr || '12:00').split(':').map(Number);
    let guess = Date.UTC(y, m-1, d, hh, mm || 0, 0);
    for(let i=0;i<3;i++){
      const off = zoneOffsetMinutes(iana, new Date(guess));
      guess = Date.UTC(y, m-1, d, hh, mm || 0, 0) - off*60000;
    }
    return new Date(guess);
  }
  // Daylight-saving honesty: some wall-clock times never happen (the
  // spring gap) and some happen twice (the autumn fold). Detect both and
  // say so, instead of quietly casting whichever instant the conversion
  // lands on. Returns '' for an ordinary time.
  function dstNoteFor(dateStr, timeStr, iana){
    if(!iana || !timeStr) return '';
    try {
      const utc = zonedLocalToUTC(dateStr, timeStr, iana);
      const parts = {};
      new Intl.DateTimeFormat('en-US', { timeZone:iana, hour12:false, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit' })
        .formatToParts(utc).forEach(p => { parts[p.type] = p.value; });
      const [y,m,d] = dateStr.split('-').map(Number);
      const [hh,mm] = timeStr.split(':').map(Number);
      const sameWall = +parts.year === y && +parts.month === m && +parts.day === d
        && (+parts.hour % 24) === hh && +parts.minute === (mm || 0);
      if(!sameWall)
        return 'That clock time never happened on that date \u2014 the clocks sprang forward over it. The chart is cast for the moment the conversion lands on, just after the gap; if the birth was recorded some other way, the Rising sign near a boundary could differ.';
      const wallUTC = Date.UTC(y, m-1, d, hh, mm || 0);
      const offA = zoneOffsetMinutes(iana, new Date(utc.getTime() - 90*60000));
      const offB = zoneOffsetMinutes(iana, new Date(utc.getTime() + 90*60000));
      if(offA !== offB){
        const other = wallUTC - (offA === zoneOffsetMinutes(iana, utc) ? offB : offA) * 60000;
        if(other !== utc.getTime())
          return 'That clock time happened twice on that date \u2014 the clocks fell back over it. The chart uses the first of the two; if the birth was in the second, the Rising sign near a boundary could differ.';
      }
    } catch(e){ /* a note is a courtesy, never a reason to fail a chart */ }
    return '';
  }
  function viewerTimezone(){
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; }
    catch(e){ return null; }
  }
  function getPlanetSet(dateUTC){
    const d = daysSinceJ2000(dateUTC);
    const symbols = {Sun:'☉',Moon:'☽',Mercury:'☿',Venus:'♀',Mars:'♂',Jupiter:'♃',Saturn:'♄',Uranus:'♅',Neptune:'♆'};
    return PLANETS.map(name => {
      const ae = aeLongitude(name, dateUTC);
      const lon = ae != null ? ae : planetLongitude(name,d);
      const sign = signOf(lon);
      return {name, lon, sign: sign.name, signSymbol: sign.symbol, degree: sign.degree, symbol: symbols[name]};
    });
  }
  function moonPhase(date){
    // The phase angle is the real elongation — the Moon's actual
    // longitude minus the Sun's, at the moment asked about (no snapping
    // to noon). The age in days is still counted on the mean cycle, so
    // it is labelled approximate wherever it is shown. Each named phase
    // covers a 45-degree stretch, about 3.7 days.
    const synodicMonth = 29.530588853;
    const knownNewMoonJD = 2451550.25972;
    const age = ((julianDay(date) - knownNewMoonJD) % synodicMonth + synodicMonth) % synodicMonth;
    const d = daysSinceJ2000(date);
    const moonLon = aeLongitude('Moon', date), sunLon = aeLongitude('Sun', date);
    const diff = fixAngle((moonLon != null ? moonLon : moonPosition(d).lon) - (sunLon != null ? sunLon : sunPosition(d).lon));
    const phases = [
      {name:'New Moon', symbol:'🌑'},
      {name:'Waxing Crescent', symbol:'🌒'},
      {name:'First Quarter', symbol:'🌓'},
      {name:'Waxing Gibbous', symbol:'🌔'},
      {name:'Full Moon', symbol:'🌕'},
      {name:'Waning Gibbous', symbol:'🌖'},
      {name:'Last Quarter', symbol:'🌗'},
      {name:'Waning Crescent', symbol:'🌘'}
    ];
    const idx = Math.round(diff / 45) % 8;
    return {...phases[idx], angle: diff, age,
      illumination: Math.round((1 - Math.cos(diff * DEG)) / 2 * 100),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local time'};
  }
  function dominantElement(planets){
    const counts = {Fire:0,Earth:0,Air:0,Water:0};
    planets.forEach(p => counts[ELEMENT_BY_SIGN[p.sign]]++);
    return Object.entries(counts).sort((a,b)=>b[1]-a[1])[0][0];
  }
  function buildInterpretation(natal, ascLon){
    const sun = natal.find(p=>p.name==='Sun');
    const moon = natal.find(p=>p.name==='Moon');
    const rising = signOf(ascLon).name;
    const element = dominantElement(natal);
    return `<p><strong>Sun in ${sun.sign}</strong> shows your core style: ${descriptor(sun.sign)}.</p>
    <p><strong>Moon in ${moon.sign}</strong> colors your emotional rhythm with ${descriptor(moon.sign, true)}.</p>
    <p><strong>Rising in ${rising}</strong> shapes how other people meet you first: ${risingDescriptor(rising)}.</p>
    <p>Your chart leans toward <strong>${element}</strong> energy, which usually means ${elementMeaning(element)}.</p>`;
  }
  function descriptor(sign, emotional){
    const map = {
      Aries:'direct, brave, and motivated by movement', Taurus:'steady, sensual, and devoted to what lasts', Gemini:'curious, adaptable, and mentally alive', Cancer:'protective, intuitive, and feeling-led', Leo:'expressive, warm, and radiant', Virgo:'observant, skillful, and improvement-minded', Libra:'relational, aesthetic, and balance-seeking', Scorpio:'intense, perceptive, and transformative', Sagittarius:'visionary, candid, and freedom-seeking', Capricorn:'disciplined, strategic, and durable', Aquarius:'independent, inventive, and future-facing', Pisces:'imaginative, empathic, and fluid'
    };
    return emotional ? map[sign].replace('and', 'while also being') : map[sign];
  }
  function risingDescriptor(sign){ return descriptor(sign).replace('your core style',''); }
  function elementMeaning(el){ return ({Fire:'initiative, passion, and visible momentum',Earth:'practicality, embodiment, and consistency',Air:'ideas, conversation, and pattern-making',Water:'intuition, sensitivity, and emotional depth'})[el]; }
  function todayEnergy(transits){
    const moon = transits.find(p=>p.name==='Moon');
    const mars = transits.find(p=>p.name==='Mars');
    const phase = moonPhase(new Date());
    return {
      title:`${phase.name} with Mars in ${mars.sign}`,
      text:`Today's mood is shaped by a ${phase.name.toLowerCase()} pulse and a Mars emphasis in ${mars.sign}. Lead with ${ELEMENT_BY_SIGN[mars.sign].toLowerCase()}-style action: ${elementMeaning(ELEMENT_BY_SIGN[mars.sign]).toLowerCase()}.`,
      phase
    };
  }
  function angularSeparation(a,b){
    const diff = Math.abs(fixAngle(a - b));
    return Math.min(diff, 360 - diff);
  }
  function transitAspects(natal, transits){
    const aspectDefs = [
      {name:'Conjunction', angle:0, orb:7, tone:'fusion and emphasis'},
      {name:'Sextile', angle:60, orb:4, tone:'cooperation and opportunity'},
      {name:'Square', angle:90, orb:6, tone:'friction that asks for action'},
      {name:'Trine', angle:120, orb:6, tone:'ease, flow, and natural support'},
      {name:'Opposition', angle:180, orb:7, tone:'polarity, mirroring, and integration'}
    ];
    const hits = [];
    transits.forEach(transit => {
      natal.forEach(birth => {
        aspectDefs.forEach(def => {
          const sep = angularSeparation(transit.lon, birth.lon);
          const orb = Math.abs(sep - def.angle);
          if(orb <= def.orb){
            hits.push({ transit: transit.name, natal: birth.name, aspect: def.name, orb, tone: def.tone, separation: sep });
          }
        });
      });
    });
    return hits.sort((a,b) => a.orb - b.orb).slice(0, 10);
  }
  function aspectSummary(natal, transits){
    const aspects = transitAspects(natal, transits);
    if(!aspects.length) return 'Transits today emphasize gradual adjustment more than dramatic disruption.';
    const strongest = aspects[0];
    return `The strongest current aspect is transiting ${strongest.transit} ${strongest.aspect.toLowerCase()} natal ${strongest.natal}, a pattern of ${strongest.tone} with a ${strongest.orb.toFixed(1)}° orb.`;
  }
  function themeGold(){
    try {
      const v = getComputedStyle(document.body).getPropertyValue('--gold').trim();
      return v || '#c9a84c';
    } catch(e){ return '#c9a84c'; }
  }
  function wheelSvg(natal, transits, ascLon, mcLon){
    const gold = themeGold();
    const size = 420, c = size/2, rOuter = 190, rInner = 120;
    const zodiac = Array.from({length:12}).map((_,i)=>{
      const angle = -90 + i*30;
      const x = c + Math.cos((angle+15)*DEG) * 155;
      const y = c + Math.sin((angle+15)*DEG) * 155;
      return `<g><line x1="${c}" y1="${c}" x2="${c + Math.cos(angle*DEG)*rOuter}" y2="${c + Math.sin(angle*DEG)*rOuter}" stroke="${gold}" stroke-opacity="0.16" stroke-width="1"/><text x="${x}" y="${y}" fill="${gold}" fill-opacity="0.9" font-size="22" text-anchor="middle" dominant-baseline="middle">${SIGN_SYMBOLS[i]}</text></g>`;
    }).join('');
    // Equal houses, plainly: twelve 30-degree houses counted from the
    // Rising sign, numbered in the wheel. The Midheaven is plotted where
    // it actually falls, which in equal houses is usually not the tenth
    // house cusp, and the chart note says so.
    const houses = Array.from({length:12}).map((_,i)=>{
      const angle = ascLon + i*30 - 90;
      const mid = angle + 15;
      return `<line x1="${c}" y1="${c}" x2="${c + Math.cos(angle*DEG)*rInner}" y2="${c + Math.sin(angle*DEG)*rInner}" stroke="rgba(245,237,224,0.11)" stroke-width="1"/><text x="${c + Math.cos(mid*DEG)*106}" y="${c + Math.sin(mid*DEG)*106}" fill="rgba(245,237,224,0.45)" font-size="10" text-anchor="middle" dominant-baseline="middle">${i+1}</text>`;
    }).join('');
    const angleMark = (lon, label) => { if(lon == null) return '';
      const a = fixAngle(lon) - 90;
      return `<line x1="${c + Math.cos(a*DEG)*58}" y1="${c + Math.sin(a*DEG)*58}" x2="${c + Math.cos(a*DEG)*rOuter}" y2="${c + Math.sin(a*DEG)*rOuter}" stroke="${gold}" stroke-opacity="0.65" stroke-width="1.5"/><text x="${c + Math.cos(a*DEG)*176}" y="${c + Math.sin(a*DEG)*176}" fill="${gold}" font-size="11" font-weight="bold" text-anchor="middle" dominant-baseline="middle">${label}</text>`; };
    function plot(set, radius, color){
      return set.map(p=>{
        const angle = fixAngle(p.lon) - 90;
        const x = c + Math.cos(angle*DEG)*radius;
        const y = c + Math.sin(angle*DEG)*radius;
        return `<g><circle cx="${x}" cy="${y}" r="11" fill="${color}" opacity="0.95"/><text x="${x}" y="${y+1}" text-anchor="middle" dominant-baseline="middle" font-size="12" fill="#0d0a12">${p.symbol}</text></g>`;
      }).join('');
    }
    return `<svg viewBox="0 0 ${size} ${size}" aria-label="Birth chart wheel"><circle cx="${c}" cy="${c}" r="${rOuter}" fill="#130d1e" stroke="${gold}" stroke-opacity="0.35" stroke-width="2"/><circle cx="${c}" cy="${c}" r="${rInner}" fill="none" stroke="${gold}" stroke-opacity="0.2" stroke-width="1.5"/>${zodiac}${houses}${angleMark(ascLon,'ASC')}${angleMark(mcLon,'MC')}${plot(transits, 112, 'rgba(78,190,200,0.95)')}${plot(natal, 72, gold)}<text x="${c}" y="${c-7}" text-anchor="middle" fill="rgba(245,237,224,0.7)" font-size="12">ASC ${signOf(ascLon).symbol}${mcLon == null ? '' : ` · MC ${signOf(mcLon).symbol}`}</text><text x="${c}" y="${c+10}" text-anchor="middle" fill="rgba(245,237,224,0.5)" font-size="10">equal houses</text></svg>`;
  }
  function windowLabel(h){
    const fmt = (x) => { const hh = ((x%24)+24)%24; const ap = hh < 12 ? 'AM' : 'PM'; const h12 = hh % 12 === 0 ? 12 : hh % 12; return `${h12} ${ap}`; };
    return `${fmt(h)} – ${fmt(h+2)}`;
  }
  // Fail closed. Rising, Midheaven, and houses need a real place and its
  // time zone; a failed lookup must never quietly become the middle of
  // the ocean, and an entered birth time must never be swapped for noon.
  async function resolvePlace(city){
    if(!city || !city.trim()) return { location:null, iana:null };
    const location = await geocodeCity(city);
    if(!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lon))
      throw new Error('That birth place could not be found, so no chart was cast. Check the spelling, add the state or country, and try again.');
    const iana = await timezoneNameFor(location.lat, location.lon);
    if(!iana)
      throw new Error('The time zone for that birth place could not be found, so no chart was cast rather than guess at your birth time. Please try again in a little while.');
    return { location, iana };
  }
  async function risingByTime({dateStr, city}){
    // For unknown birth times: the Rising sign at the middle of each
    // two-hour window across the birth date. The sign can change inside
    // a window, and the page says so. No place, no windows.
    if(!dateStr) throw new Error('Please enter a birth date.');
    const { location, iana } = await resolvePlace(city);
    if(!location) return { location:null, iana:null, rows:[] };
    const rows = [];
    for(let h=0; h<24; h+=2){
      const mid = `${String(h+1).padStart(2,'0')}:00`;
      const sign = signOf(ascendant(zonedLocalToUTC(dateStr, mid, iana), location.lat, location.lon));
      rows.push({ window: windowLabel(h), sign: sign.name, symbol: sign.symbol });
    }
    return { location, iana, rows };
  }
  async function generateChart({dateStr,timeStr,city}){
    if(!dateStr) throw new Error('Please enter a birth date.');
    const hasTime = Boolean(timeStr && timeStr.trim());
    if(hasTime && !(city && city.trim()))
      throw new Error('Please enter a birth city as well. Rising, Midheaven, and houses depend on the place, so they are not guessed without one.');
    const { location, iana } = await resolvePlace(city);
    // With a time: that time, in that place, or the errors above. Without
    // one: noon where you were born (noon Greenwich Mean Time if no place
    // was given), labelled as a stand-in, with no Rising or houses.
    const birthUTC = iana
      ? zonedLocalToUTC(dateStr, hasTime ? timeStr : '12:00', iana)
      : new Date(Date.UTC(+dateStr.slice(0,4), +dateStr.slice(5,7)-1, +dateStr.slice(8,10), 12, 0, 0));
    const natal = getPlanetSet(birthUTC);
    const transits = getPlanetSet(new Date());
    const aspects = transitAspects(natal, transits);
    const ascLon = hasTime ? ascendant(birthUTC, location.lat, location.lon) : null;
    const mcLon = hasTime ? mc(birthUTC, location.lon) : null;
    return {
      location,
      iana,
      hasTime,
      birthUTC,
      natal,
      transits,
      aspects,
      ascLon,
      mcLon,
      wheelSvg: hasTime ? wheelSvg(natal, transits, ascLon, mcLon) : null,
      interpretation: hasTime ? buildInterpretation(natal, ascLon) : null,
      today: todayEnergy(transits),
      transitSummary: aspectSummary(natal, transits)
    };
  }

  // --- Astronomical season reference -------------------------------------
  // Apparent solar longitude after Meeus (Astronomical Algorithms, low
  // precision solar coordinates, ~0.01 deg). Equinoxes/solstices are the
  // instants the apparent longitude crosses 0/90/180/270 deg, found by
  // bisection. No network, no table to expire. Checked against published
  // 2026 UTC instants (Mar 20 14:46, Jun 21 08:24, Sep 23 00:05,
  // Dec 21 20:50): all four computed values land within about 10 minutes,
  // which is well inside what a seasonal theme or reference note needs.
  // Sensible range: the series is a modern-epoch approximation, so callers
  // get a fixed-date fallback outside 1900-2100.
  function apparentSolarLongitude(date){
    const jd = date.getTime()/86400000 + 2440587.5;
    const T = (jd - 2451545.0)/36525;
    const L0 = fixAngle(280.46646 + T*(36000.76983 + 0.0003032*T));
    const M = 357.52911 + T*(35999.05029 - 0.0001537*T);
    const C = (1.914602 - T*(0.004817 + 0.000014*T))*sin(M)
            + (0.019993 - 0.000101*T)*sin(2*M) + 0.000289*sin(3*M);
    const omega = 125.04 - 1934.136*T;
    return fixAngle(L0 + C - 0.00569 - 0.00478*sin(omega));
  }
  function solarCrossing(year, target, month, day){
    let lo = Date.UTC(year, month, day-5), hi = Date.UTC(year, month, day+5);
    const diff = t => { const d = fixAngle(apparentSolarLongitude(new Date(t)) - target); return d > 180 ? d-360 : d; };
    for(let i=0;i<60;i++){ const mid=(lo+hi)/2; if(diff(mid) < 0) lo=mid; else hi=mid; }
    return new Date((lo+hi)/2);
  }
  const __seasonCache = {};
  function seasonInstants(year){
    year = Math.trunc(year);
    if(__seasonCache[year]) return __seasonCache[year];
    let out;
    if(year >= 1900 && year <= 2100 && AE && AE.Seasons){
      try {
        const s = AE.Seasons(year);
        out = { marchEquinox: s.mar_equinox.date, juneSolstice: s.jun_solstice.date, septemberEquinox: s.sep_equinox.date, decemberSolstice: s.dec_solstice.date, computed: true };
        __seasonCache[year] = out;
        return out;
      } catch(e){ /* fall through to the bisection */ }
    }
    if(year >= 1900 && year <= 2100){
      out = {
        marchEquinox: solarCrossing(year, 0, 2, 20),
        juneSolstice: solarCrossing(year, 90, 5, 21),
        septemberEquinox: solarCrossing(year, 180, 8, 22),
        decemberSolstice: solarCrossing(year, 270, 11, 21),
        computed: true
      };
    } else {
      out = { marchEquinox:new Date(Date.UTC(year,2,20,12)), juneSolstice:new Date(Date.UTC(year,5,21,12)),
              septemberEquinox:new Date(Date.UTC(year,8,22,12)), decemberSolstice:new Date(Date.UTC(year,11,21,12)), computed:false };
    }
    __seasonCache[year] = out;
    return out;
  }
  // The Sun sign for an actual birth date, from the Sun's real place at
  // midday on that date in that year — not a fixed calendar table, so
  // cusp birthdays come out the way a chart would cast them. Without a
  // birth time the changeover hour can still matter within about a day
  // of a sign change, and the horoscope copy says so.
  function zodiacFromBirthdate(dateStr){
    const [y,m,d] = String(dateStr || '').split('-').map(Number);
    if(!y || !m || !d) return zodiacFromDate(String(dateStr || '').slice(5));
    const sun = getPlanetSet(new Date(Date.UTC(y, m-1, d, 12, 0, 0))).find(p => p.name === 'Sun');
    return sun.sign;
  }
  function zodiacFromDate(mmdd){
    const [m,d] = mmdd.split('-').map(Number);
    const ranges = [
      ['Capricorn',[1,1],[1,19]],['Aquarius',[1,20],[2,18]],['Pisces',[2,19],[3,20]],['Aries',[3,21],[4,19]],['Taurus',[4,20],[5,20]],['Gemini',[5,21],[6,20]],['Cancer',[6,21],[7,22]],['Leo',[7,23],[8,22]],['Virgo',[8,23],[9,22]],['Libra',[9,23],[10,22]],['Scorpio',[10,23],[11,21]],['Sagittarius',[11,22],[12,21]],['Capricorn',[12,22],[12,31]]
    ];
    return ranges.find(([,s,e]) => (m>s[0] || (m===s[0] && d>=s[1])) && (m<e[0] || (m===e[0] && d<=e[1])))[0];
  }
  window.AstrologyEngine = { generateChart, risingByTime, zodiacFromDate, zodiacFromBirthdate, moonPhase, signOf, PLANETS, SIGNS, todayEnergy, getPlanetSet, transitAspects, angularSeparation, julianDay, apparentSolarLongitude, seasonInstants, wheelSvg, dstNoteFor };
})();
