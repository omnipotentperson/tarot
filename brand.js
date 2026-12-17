// The Decan Ledger — brand marks, drawn in code as SVG (no raster logo).
// Primary: the 36-decan wheel rising from an open ledger, after the concept
// Eric picked. The lit decan is not decoration: it is the Sun's actual
// decan right now, from AstrologyEngine.apparentSolarLongitude (Meeus low
// precision, ~0.01 degree) through LedgerCore.decanForLongitude, with the
// card from veil-data.js DECANS. 0 degrees Aries is at the top and longitude
// runs clockwise, the same convention as the birth-chart wheel in
// astrology.js, so the two wheels on this site agree.
// Secondary motifs, kept small and quiet: an observatory seal in the footer
// and a thistle through a zodiac ring in Learn. Palette: ink black,
// parchment, antique brass, oxblood ledger rule, muted teal. The brass is
// fixed across seasonal themes on purpose — the mark stays the mark while
// the season colours the rest of the page. The gentle glow stops for
// prefers-reduced-motion and for the motion reduced/off settings (there is
// no separate "delight" setting in this build; motion off is that switch).
(function(){
  'use strict';
  const n = x => Math.round(x * 100) / 100;
  const polar = (cx, cy, r, lon) => {
    const a = (lon - 90) * Math.PI / 180;
    return [n(cx + r * Math.cos(a)), n(cy + r * Math.sin(a))];
  };
  const line = (cx, cy, r1, r2, lon, cls) => {
    const [x1,y1] = polar(cx,cy,r1,lon), [x2,y2] = polar(cx,cy,r2,lon);
    return `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  };
  function wedge(cx, cy, r1, r2, from, to, cls){
    const [ax,ay] = polar(cx,cy,r2,from), [bx,by] = polar(cx,cy,r2,to);
    const [cx2,cy2] = polar(cx,cy,r1,to), [dx,dy] = polar(cx,cy,r1,from);
    return `<path class="${cls}" d="M${ax} ${ay} A${r2} ${r2} 0 0 1 ${bx} ${by} L${cx2} ${cy2} A${r1} ${r1} 0 0 0 ${dx} ${dy} Z"/>`;
  }
  const range = (count, step) => Array.from({length:count}, (_,i) => i * step);

  function wheelSvg(d){
    const cx = 130, cy = 92;
    const label = d
      ? `The Decan Ledger mark: a wheel of the 36 decans rising from an open ledger. The lit segment is the Sun's decan now, the ${d.ordinal} decan of ${d.sign}.`
      : 'The Decan Ledger mark: a wheel of the 36 decans rising from an open ledger.';
    const sun = d ? polar(cx, cy, 67, d.longitude) : null;
    return `<svg class="brand-wheel" viewBox="0 0 260 205" role="img" aria-label="${label}" focusable="false">
      <title>${label}</title>
      ${d ? wedge(cx,cy,16,58,d.startLongitude,d.endLongitude,'brand-decan-sector')
          + wedge(cx,cy,58,76,d.startLongitude,d.endLongitude,'brand-decan-current') : ''}
      <circle class="brand-ring" cx="${cx}" cy="${cy}" r="84"/>
      <circle class="brand-ring-faint" cx="${cx}" cy="${cy}" r="76"/>
      <circle class="brand-ring" cx="${cx}" cy="${cy}" r="58"/>
      <circle class="brand-ring-faint" cx="${cx}" cy="${cy}" r="36"/>
      <circle class="brand-ring-faint" cx="${cx}" cy="${cy}" r="16"/>
      ${range(36,10).map(lon => line(cx,cy,16,58,lon,'brand-spoke')).join('')}
      ${range(36,10).map(lon => line(cx,cy,58,76,lon, lon % 30 ? 'brand-decan-tick' : 'brand-sign-tick')).join('')}
      ${range(12,30).map(lon => line(cx,cy,76,84,lon,'brand-sign-tick')).join('')}
      ${range(12,30).map(lon => { const [x,y] = polar(cx,cy,80,lon+15);
        return `<path class="brand-diamond" d="M${x} ${n(y-2.6)} L${n(x+2.6)} ${y} L${x} ${n(y+2.6)} L${n(x-2.6)} ${y} Z"/>`; }).join('')}
      <circle class="brand-hub" cx="${cx}" cy="${cy}" r="3.2"/>
      ${sun ? `<circle class="brand-sun-halo" cx="${sun[0]}" cy="${sun[1]}" r="8"/>
      <circle class="brand-sun" cx="${sun[0]}" cy="${sun[1]}" r="3.6"/>` : ''}
      <g class="brand-ledger">
        <path class="brand-book-cover" d="M34 163 C70 151 104 155 130 171 C156 155 190 151 226 163 L226 189 C190 179 156 182 130 196 C104 182 70 179 34 189 Z"/>
        <path class="brand-book-page" d="M44 164 C76 154 105 157 130 171 C155 157 184 154 216 164 L216 185 C184 177 155 179 130 191 C105 179 76 177 44 185 Z"/>
        <path class="brand-book-spine" d="M130 171 L130 191"/>
        <path class="brand-book-lines" d="M54 168 C80 161 102 162 121 171 M54 175 C80 168 102 169 121 178 M139 171 C158 162 180 161 206 168 M139 178 C158 169 180 168 206 175"/>
        <path class="brand-ledger-rule" d="M50 182 C78 176 103 177 124 185 M136 185 C157 177 182 176 210 182"/>
      </g>
    </svg>`;
  }

  // Observatory seal: sun rays and crescent over an open book, in a ring.
  function sealSvg(){
    const cx = 60, cy = 52;
    return `<svg class="brand-seal" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <defs><mask id="ledgerSealMoon"><rect width="120" height="120" fill="#fff"/>
        <circle cx="68" cy="47" r="12.5" fill="#000"/></mask></defs>
      <circle class="brand-ring" cx="60" cy="60" r="56"/>
      <circle class="brand-ring-faint" cx="60" cy="60" r="49"/>
      ${range(12,30).map(lon => line(60,60,49,56,lon,'brand-decan-tick')).join('')}
      ${range(24,15).map((lon,i) => line(cx,cy,17, i % 2 ? 23 : 28, lon,'brand-ray')).join('')}
      <circle class="brand-moon" cx="${cx}" cy="${cy}" r="13" mask="url(#ledgerSealMoon)"/>
      <path class="brand-book-page" d="M24 88 C38 82 50 83 60 90 C70 83 82 82 96 88 L96 100 C82 95 70 96 60 102 C50 96 38 95 24 100 Z"/>
      <path class="brand-book-spine" d="M60 90 L60 102"/>
      <path class="brand-ledger-rule" d="M30 94 C42 90 51 91 57 95 M63 95 C69 91 78 90 90 94"/>
    </svg>`;
  }

  // Thistle through a zodiac ring: teal leaves, oxblood-and-brass head.
  function thistleSvg(){
    const cx = 70, cy = 78;
    const leaf = (d, cls) => `<path class="${cls}" d="${d}"/>`;
    return `<svg class="brand-thistle" viewBox="0 0 140 160" aria-hidden="true" focusable="false">
      <circle class="brand-ring-faint" cx="${cx}" cy="${cy}" r="62"/>
      <circle class="brand-ring-faint" cx="${cx}" cy="${cy}" r="55"/>
      ${range(12,30).map(lon => line(cx,cy,55,62,lon,'brand-decan-tick')).join('')}
      <path class="brand-stem" d="M70 52 C69 84 71 116 70 146"/>
      ${leaf('M70 96 C52 92 38 78 34 58 C46 64 50 58 48 46 C60 58 68 74 70 96 Z','brand-leaf')}
      ${leaf('M70 96 C88 92 102 78 106 58 C94 64 90 58 92 46 C80 58 72 74 70 96 Z','brand-leaf')}
      ${leaf('M70 126 C56 124 44 114 40 100 C52 104 56 100 55 90 C65 100 69 112 70 126 Z','brand-leaf-dark')}
      ${leaf('M70 126 C84 124 96 114 100 100 C88 104 84 100 85 90 C75 100 71 112 70 126 Z','brand-leaf-dark')}
      <path class="brand-leaf-veins" d="M70 94 C58 82 48 68 44 54 M70 94 C82 82 92 68 96 54 M70 124 C60 116 52 106 49 97 M70 124 C80 116 88 106 91 97"/>
      <path class="brand-thistle-bulb" d="M58 34 C58 48 63 56 70 58 C77 56 82 48 82 34 C76 38 64 38 58 34 Z"/>
      <path class="brand-thistle-spines" d="${[-42,-30,-18,-6,6,18,30,42].map(a => {
        const [x,y] = polar(70,36,24,a); return `M70 36 L${x} ${y}`; }).join(' ')}"/>
      <path class="brand-roots" d="M70 146 C62 150 54 152 46 152 M70 146 C66 152 62 155 57 157 M70 146 L70 158 M70 146 C74 152 78 155 83 157 M70 146 C78 150 86 152 94 152"/>
    </svg>`;
  }

  function motionStill(){
    try {
      const s = JSON.parse(localStorage.getItem('veil.library') || '{}').settings || {};
      return s.motion === 'off' || s.motion === 'reduced';
    } catch(e){ return false; }
  }
  function currentDecan(date = new Date()){
    try {
      return globalThis.LedgerCore.decanForLongitude(
        globalThis.AstrologyEngine.apparentSolarLongitude(date), globalThis.VeilData?.DECANS);
    } catch(e){ return null; }
  }
  function render(){
    const d = currentDecan();
    const logo = document.querySelector('#brandLogo');
    if(logo){
      logo.innerHTML = wheelSvg(d);
      logo.classList.toggle('brand-still', motionStill());
    }
    const lineEl = document.querySelector('#currentDecan');
    if(lineEl && d){
      lineEl.textContent = `The Sun is in the ${d.ordinal} decan of ${d.sign} · `
        + `${d.startDegree}°–${d.endDegree}° ${d.sign}, at ${d.degreeInSign.toFixed(1)}°`
        + (d.card ? ` · ${d.card}${d.ruler ? `, ruled by ${d.ruler}` : ''}` : '');
    }
    const seal = document.querySelector('#brandSeal');
    if(seal && !seal.innerHTML) seal.innerHTML = sealSvg();
    return d;
  }
  render();
  // The Sun crosses a decan about every ten days; an hourly redraw is
  // plenty for a page left open, and costs nothing.
  setInterval(render, 3600000);
  globalThis.LedgerBrand = { wheelSvg, sealSvg, thistleSvg, currentDecan, render };
})();
