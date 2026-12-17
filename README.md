# The Decan Ledger — tarot, astrology and a local grimoire

Staged build, 17 December 2026. Not deployed. An offline-capable progressive
web app for tarot, natal astrology and personal reflection: local-first, no
account, no ads, maths shown, and the 1909 card illustrations of Pamela
Colman Smith. `thedecanledger.com` is registered (expires 17 December 2027);
DNS, redirects and launch are gated — see `docs/operations.md`. Older sections
below may still use the previous working name and file names (`veil-*.js`),
which are code identifiers, not the public brand.

---

## Table of Contents
1. Architectural Overview
2. Directory Structure
3. Local Setup & Testing
4. Tarot Image Engine & Assets
5. Astrological Mathematics
6. PWA & Service Worker Lifecycle
7. Cloudflare Edge Routing
8. How to Add New Features
9. Troubleshooting & Recovery

---

## 1. Architectural Overview

* Frontend: Vanilla JavaScript (ES6+), semantic HTML5, and responsive CSS (EB Garamond and Cinzel typography).
* Local-First: Runs completely offline once loaded or installed on mobile devices.
* Client-Side Privacy: All readings, history, and preferences stay in browser localStorage.
* Hybrid Image Engine: Uses local assets from assets/cards/ mapped through data/card-images.json, with Wikimedia Commons hotlinks as an automatic runtime fallback.

---

## 2. Directory Structure

* .github/workflows/download-cards.yml: Automated runner that downloads missing cards and pushes to main.
* assets/cards/: Directory containing all 78 local card images plus card backs.
* assets/card-back.png: Default fallback card texture.
* assets/favicon.svg: Application icon and PWA maskable icon.
* data/card-images.json: Mapping file connecting card names to local file paths.
* data/reference.json: Esoteric database for candles, deities, herbs, and crystals.
* worker.js + wrangler.jsonc: Worker entry and config. Serves the static assets and routes /api/ai-reading. Without these, `wrangler deploy` refuses this layout (the 2026-12-14 build failed that way).
* functions/api/ai-reading.js: Structured reading handler imported by worker.js. The client sends card names and enumerated context; the prompt is built server-side from data/reference.json. It is not a message proxy.
* scripts/download-cards.sh: Downloader script with rate-limit avoidance and backoff.
* _headers: Security headers and Content Security Policy (CSP).
* app.js: Core UI wiring, card rendering, and event delegation.
* astrology.js: Mathematical engine for celestial transits and Placidus houses.
* index.html: Primary single-page application markup.
* manifest.json: Web application manifest for PWA installation.
* styles.css: Styling rules, color variables, and responsive layout.
* sw.js: Service worker precaching and offline fallback.

---

## 3. Local Setup & Testing

Run any lightweight static server in the repository root:

Using Python:
```bash
python3 -m http.server 8080
```

Using Node.js:
```bash
npx serve . -p 8080
```

Open your browser to http://localhost:8080.

---

## 4. Tarot Image Engine & Assets

Images are referenced in app.js via data/card-images.json. If a card is not listed in the JSON file, the application falls back to Wikimedia Commons.

### Running the Image Downloader Locally
```bash
chmod +x scripts/download-cards.sh
./scripts/download-cards.sh
```

### Running via GitHub Actions
1. Go to the Actions tab on your repository.
2. Select "Download Tarot Card Images and Commit".
3. Click "Run workflow" against the main branch.

---

## 5. Astrological Mathematics

The astrology.js script calculates positions without external paid APIs:
* Ephemeris Calculations: Planetary longitudes and aspects for the Sun, Moon, and 8 planets.
* Placidus House System: Calculates Ascendant and Midheaven based on birth city coordinates and time.
* Estimated Rising Times: Generates twelve 2-hour windows if birth time is unknown. Clicking any window sets the time to the window's midpoint and recalculates the wheel.

---

## 6. PWA & Service Worker Lifecycle

Caching is handled by sw.js:
* Install Phase: Caches core HTML, CSS, JavaScript, manifest, and data files.
* Activate Phase: Deletes any old cache version that does not match the current cache name.
* Cache Busting: To force all users to fetch new updates, increment CACHE in sw.js.

---

## 7. Cloudflare Edge Routing

* Root URL: https://tarot.winstonswonders.com/ (Worker "tarot", deployed by Cloudflare Builds from main with `npx wrangler deploy`).
* Static assets: repo root, minus .assetsignore. Unknown paths serve 404.html via not_found_handling.
* AI endpoint: POST /api/ai-reading accepts structured card/chart data only and builds the OpenAI prompt server-side. OPENAI_MODEL is a plain var in wrangler.jsonc (gpt-6-luna); OPENAI_API_KEY must be set as a Cloudflare dashboard secret — without it the endpoint returns 503 and the site uses its integrated local reading.

---

## 8. How to Add New Features

### Adding a Navigation Item
In index.html, add a button inside the #mainNav container:
```html
<button class="nav-btn" type="button" data-section="journal">
  Journal
</button>
```

Add the matching section panel inside main:
```html
<section id="journal" class="section">
  <div class="card-panel">
    <h2 class="section-title">Personal Journal</h2>
    <div id="journalContent" class="reading-text"></div>
  </div>
</section>
```

Navigation tabs toggle automatically using the data-section attribute.

### Using Design Tokens
Use the CSS variables defined in styles.css:
* --bg: Deep background (#0d0a12)
* --card-bg: Card container background (#130d1e)
* --gold: Accent borders and active buttons (#c9a84c)
* --gold-light: Heading and highlight gold (#e8c97e)
* --text: Primary text color (#f5ede0)
* --muted: Secondary and date text

---

## 9. Troubleshooting & Recovery

* Android PWA shows ERR_FAILED on launch:
  Uninstall the app via Android Settings -> Apps -> The Veil -> Uninstall. Clear browser site data in Chrome, then reinstall.
* Only three cards display locally:
  Increment the cache version in sw.js and push to main. In Chrome, visit chrome://serviceworker-internals/, find the domain, tap Unregister, and reload.
* Custom 404 not loading:
  Check not_found_handling in wrangler.jsonc; there is no middleware file.

---

## Major local-first upgrade (staged 2026-12-16)

* `veil-data.js`: Golden Dawn-style correspondences (36 decans, Major and
  court spans) and original plain-language long descriptions for all 78 cards.
* `veil-core.js`: deterministic, tested technique (elemental dignities with
  board adjacency, quintessence with user-chosen conventions, shadow/base,
  significator, balance), contact map, timing with uncertainty, custom
  spreads, deck profiles, outcome journal logic, and the portable grimoire
  (JSON / Markdown / AES-GCM encrypted backup, validated imports).
* `veil-features.js` + `veil.css`: home with one-tap quick reading, physical
  deck entry and interviews, actual-sky windows, journal, form-first spread
  builder, grimoire export/import, text-first reading with listening, and
  display/ease settings (text size, contrast, motion off, optional
  first-impression pause). No account, ads, coins, streaks, or paywall.
* AI stays structured and bounded: custom spreads, deck profile enums, and
  actual in-span contacts are validated server-side; one clarifier and two
  menu follow-ups per reading; journal and deck notes are never sent.
* Tests: `node tests/major-upgrade.test.mjs` plus the existing two suites.

---

## Static reference pages, legal and operations (staged 2026-12-17)

* `node scripts/generate-seo.mjs` (no dependencies, no network) builds 124
  pages from the bundled data plus human-written templates in that file:
  78 card pages + index, 16 spreads + index, 7 technique pages + index,
  Moon/seasons/retrogrades/eclipses + 8 festivals + index, and privacy,
  terms, disclaimers, accessibility, help, credits and support-and-safety.
  Plus `sitemap.xml`, `robots.txt`, `seo.css` and generated `seo-draw.js`.
  `BASE_URL` and `SEO_YEAR` are configurable; defaults
  `https://thedecanledger.com` and 2027. Regenerate each December.
* Draws on those pages are local, cryptographic, accessible, and have no
  question field — nothing is sent anywhere. System fonts, no trackers,
  320px-first, CSP-clean (no inline executable script).
* Honesty limits are on the pages: mean Moon, season instants to roughly ten
  minutes, approximate retrograde stations from the site's own longitudes,
  conventional cross-quarter dates, and no eclipse dates until the geometry
  can be done and checked properly.
* `docs/operations.md` — configuration names, deploy gates, export/restore
  test, aggregate-only analytics design, performance budget, domain/redirect
  plan, rollback. `ASSET_LICENSES.md` — what is known and unknown; card
  binaries are absent from this staged copy, so no image optimisation is
  claimed.
* Tests: `node tests/ledger-seo.test.mjs`.
* Gates before launch: Eric's approval, public contact email, DNS and
  old-host redirect, card binaries and licence check, `.assetsignore` covering
  `docs/` and `ASSET_LICENSES.md`, caps proven before any live AI call.
