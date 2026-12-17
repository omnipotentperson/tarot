# Asset licences and unknowns — 17 December 2026

Honest audit of what is in this staged copy. Unknown means unknown.

## Card images — binaries absent here
- `assets/` in this staged copy contains **only `favicon.svg`**. There is no
  `assets/cards/`, and no `assets/card-back.png`. Integration pass
  (17 Dec 2026): the card back is optional in the service worker precache
  (a 404 there no longer kills offline install) and `og:image` is the
  code-drawn wheel favicon until a real 1200x630 brand card exists. The
  brand marks themselves are code-drawn SVG in `brand.js` — no raster, no
  third-party art.
- Therefore: **no WebP conversion, no resize, no compression was done or is
  claimed.** Card pages reference the mapped JPEG path and remove the figure
  on load error, so they degrade cleanly until binaries arrive.
- `data/card-images.json` maps 78 card names to `assets/cards/*.jpg`.
- Actual source, from the download scripts (not assumed):
  `scripts/download-cards.sh` fetches Wikimedia Commons
  `Special:FilePath/Pictorial Key to the Tarot …jpg?width=360`;
  `scripts/download-cards.js` does the same at `width=720` with different
  local filenames. The shell script's names match `card-images.json`, so it
  is the one that produced the map. The JS script would overwrite the map
  with numbered names if run — a footgun, noted, not fixed here (download
  scripts were not to be broken or rewritten in this batch).
- The illustrations are Pamela Colman Smith's, first published 1909
  (London), for Arthur Edward Waite's deck/book. This site credits Smith by
  name and avoids publisher deck branding in generated pages. Older app code
  and comments still contain that branding — frontend's files, flagged.
- **[gate / unknown]** Per-file Commons licence tags, scan source, restoration
  and colouring history were not audited file by file. Commons copies of
  1909 cards include later scans and clean-ups; a faithful reproduction of a
  public-domain image is generally treated as public domain in the US, but
  status is jurisdiction-dependent (Smith died in 1951, so life+70
  jurisdictions ran to the end of 2021; some places differ). Verify the
  Commons file pages before any commercial use.
- **[unknown]** Card back(s): origin unrecorded, file absent here. Modern
  backs are not Smith's 1909 work and must not be described as such. Do not
  ship a back whose source is unknown.
- When binaries arrive: keep originals, derive WebP at the displayed size
  (card pages show ≤280 CSS px; 360w source is already small), keep JPEG
  fallback, and record exact byte savings measured, not estimated.

## Other assets
- `assets/favicon.svg` — simple gold star on dark ground, in-repo, presumed
  the maker's own; no licence header. **[unknown]** authorship not recorded.
- Fonts (app only): Cinzel, Cinzel Decorative, EB Garamond via Google Fonts,
  SIL Open Font License 1.1. Reference pages use system fonts, no requests.
- No stock photos, icon fonts or third-party JS/CSS libraries found in the
  staged copy. Emoji in app spread config render from the visitor's system.

## Words and data
- `data/reference.json` card meanings/descriptions and `veil-data.js` long
  descriptions state they are original plain-language writing. Candles,
  crystals, herbs, oils and deities reference lists: **[unknown]** provenance
  not recorded in the file; check before presenting as original or selling.
- Correspondences: Golden Dawn-style tradition, named as a convention.
- Generated pages: bundled data plus human-written templates in
  `scripts/generate-seo.mjs`. No mass AI content, no copied book text.
- Astronomy: low-precision series after Meeus, implemented in-repo; formulas
  and facts, no copied tables. `astrology.js` orbital elements resemble the
  widely published Schlyter-style elements — **[unknown]** exact source not
  credited in the file; add a credit line when that file is next owned.

## Code
- No `LICENSE` file in the staged copy, so no open-source licence is granted
  by default. **[gate]** Eric decides if the repo gets one.
- Safety resources are facts and links to the organisations' own sites,
  re-verified 17 December 2026; no hotline text is reproduced beyond short
  functional warnings.
