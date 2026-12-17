// Static reference pages: counts, brand, trackers, canonicals, escaping.
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {join, dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {esc, SPREADS} from '../scripts/generate-seo.mjs';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
let n=0; const ok=(c,m)=>{n++; if(!c) throw new Error(m);};
const ls=d=>readdirSync(join(ROOT,d)).filter(f=>f.endsWith('.html'));
const read=p=>readFileSync(join(ROOT,p),'utf8');
ok(ls('cards').length===79,'78 card pages + index');
ok(ls('spreads').length===17,'16 spread pages + index');
ok(ls('technique').length===8,'7 technique pages + index');
ok(ls('seasons').length===13,'moon, seasons, retrogrades, eclipses, 8 festivals, index');
ok(Object.keys(SPREADS).length===16,'exactly 16 spreads');
ok(SPREADS['two-paths'][1].length===6 && SPREADS.wheel[1][0]==='Imbolc' && SPREADS.situation[1].join()==='Situation,Obstacle,Advice','new spread positions exact');
const info=['privacy.html','terms.html','disclaimers.html','accessibility.html','help.html','credits.html','support-and-safety.html'];
const all=[...['cards','spreads','technique','seasons'].flatMap(d=>ls(d).map(f=>`${d}/${f}`)),...info];
ok(all.length===124,`124 generated pages, got ${all.length}`);
const sitemap=read('sitemap.xml');
ok((sitemap.match(/<loc>/g)||[]).length===125,'sitemap = home + 124');
ok(read('robots.txt').includes('Sitemap: https://thedecanledger.com/sitemap.xml'),'robots sitemap');
for(const p of all){
  const h=read(p);
  ok(!/The Veil|Rider-Waite|Rider Waite/.test(h),`${p}: no old brand / publisher branding`);
  ok(h.includes(`<link rel="canonical" href="https://thedecanledger.com/${p}">`),`${p}: canonical`);
  ok(h.includes('The Decan Ledger') && h.includes('application/ld+json'),`${p}: brand + JSON-LD`);
  ok(!/google-analytics|googletagmanager|gtag\(|plausible|umami|facebook\.net|hotjar|mixpanel|segment\.com/i.test(h),`${p}: no trackers`);
  ok(!/fonts\.googleapis|fonts\.gstatic/.test(h),`${p}: system fonts only`);
  ok(sitemap.includes(`https://thedecanledger.com/${p}`),`${p}: in sitemap`);
  ok(!/<script(?![^>]*\bsrc=)(?![^>]*application\/(ld\+json|json))/.test(h),`${p}: no inline executable script (CSP)`);
}
for(const p of [...ls('cards').filter(f=>f!=='index.html').map(f=>`cards/${f}`),...ls('spreads').filter(f=>f!=='index.html').map(f=>`spreads/${f}`)]){
  const h=read(p);
  ok(h.includes('data-draw-button')&&h.includes('seo-draw.js')&&h.includes('aria-live="polite"'),`${p}: working accessible draw`);
  ok(!/<textarea|<input[^>]*type="text"/.test(h),`${p}: no intention field to send`);
}
const js=read('seo-draw.js');
ok(js.includes('crypto.getRandomValues')&&!/fetch\(|XMLHttpRequest|localStorage|sendBeacon/.test(js),'draw: crypto random, no network or storage');
ok(esc(`<img src=x onerror="a">'&`)==='&lt;img src=x onerror=&quot;a&quot;&gt;&#39;&amp;','data is HTML-escaped');
const fool=read('cards/the-fool.html'), six=read('cards/six-of-wands.html');
ok(fool.includes('Upright')&&fool.includes('Reversed')&&fool.includes('Pamela Colman Smith'),'card page content');
ok(six.includes('Leo II')&&six.includes('Jupiter'),'decan correspondence correct');
const safety=read('support-and-safety.html');
for(const s of ['988','741741','1-800-799-7233','88788','800-656-4673','64673','findahelpline.com','data-quick-exit','17 December 2026'])
  ok(safety.includes(s),`safety page has ${s}`);
ok(!/cash\.app|venmo\.com|paypal\.me/.test(safety),'no donation links on the safety page');
ok(read('seasons/eclipses.html').includes('no eclipse dates'),'eclipses honest, not fabricated');
ok(read('seasons/retrogrades.html').includes('approximate')&&read('seasons/retrogrades.html').includes('Uranus'),'retrogrades labelled');
ok(read('privacy.html').includes('18')&&read('terms.html').includes('18 or older'),'18+ stated');
ok(existsSync(join(ROOT,'seo.css')),'seo.css present');
console.log(`ledger-seo: ${n} checks passed`);
