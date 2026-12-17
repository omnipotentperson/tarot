# Operations — The Decan Ledger (staged, 17 December 2026)

Nothing in this document has been deployed. Every **[gate]** needs Eric's
explicit go-ahead; preparation is not permission.

## Configuration (names only, never values)
- Worker `tarot`, static assets from repo root, `wrangler.jsonc`.
- `OPENAI_API_KEY` — secret binding verified present 17 Dec 2026 (name/type
  only). No live call has been made from this staged build. Live AI quality,
  one Celtic Cross test and a visual check remain after the caps/deploy gates.
- `OPENAI_MODEL` — plain var. Caps agreed: 10 AI readings/day/visitor,
  $0.25/day global kill switch, visible allowance, local reading always after.
- **[gate]** Turnstile site/secret keys (bot check only on scripted
  behaviour), Durable Object / D1 counter namespace creation, WAF/burst rules.
  Nothing created in Cloudflare from here. Binding names and contracts are
  in `docs/server-gates.md`.
- Generator: `BASE_URL` (default `https://thedecanledger.com`), `SEO_YEAR`
  (default 2027). `node scripts/generate-seo.mjs` — no deps, no network.
  Regenerate each December so Moon/retrograde tables roll forward.

## Domain and redirect plan
- `thedecanledger.com` registered, expires **17 December 2027**; registrar not
  stated in chat, Domain Guard not active. Bundle TLDs not to be renewed
  there; `.com` to transfer to Cloudflare well before expiry (start early —
  a registrar can require renewal first inside the last ~15 days).
- Cloudflare zone added, **pending nameservers** (art / melody, as relayed
  17 Dec 2026; exact hostnames to confirm in the dashboard). No DNS record
  or nameserver was changed by this build.
- **[gate]** DNS: point apex + `www` at the Worker only on Eric's go-ahead.
  Canonicals/sitemap already say `https://thedecanledger.com`, so do not
  publish these pages on the old host before DNS moves, or canonicals will
  point at a host that does not serve them.
- **[gate]** `tarot.winstonswonders.com` → 301 to the same path on
  `thedecanledger.com`, kept at least a year. Path-for-path, not to the home
  page, so shared reading links keep working. Check the PWA/service worker on
  the old origin first: installed users keep old-origin local storage, so the
  old host should show an export-your-grimoire note before any hard redirect.
- **[gate]** Public contact email: pending Eric's email setup choice. No
  address is published anywhere in this build and none was invented. Privacy,
  terms, help and accessibility pages need it before launch; a legal entity
  name likewise is not stated and was not invented.
- Support links, bottom of page only, never inside a reading and not on the
  safety page: Cash App, Venmo, PayPal (in `scripts/generate-seo.mjs`).

## Deploy checklist (all gates, in order)
1. Eric approves the staged batch and the name in public.
2. Contact email decided and added to privacy/terms/help/accessibility.
3. Card binaries present and audited (`ASSET_LICENSES.md`); `.assetsignore`
   covers `docs/`, `ASSET_LICENSES.md`, tests and scripts (fixed 17 Dec
   2026). Card binaries are optional in the service worker precache, so a
   missing card back cannot kill offline install; `og:image` is the wheel
   favicon until a real 1200x630 brand card is made — **[gate]**.
4. Full test suite green, including `tests/ledger-seo.test.mjs`.
5. Caps live and proven (visitor, global dollar, burst) *before* the first
   live AI call; provider-side budget backstop set by Eric.
6. DNS + TLS on the new domain; canonicals, sitemap, robots, OG verified on
   the real host; service worker cache version bumped once for the batch.
7. One Celtic Cross live AI test, then visual check at 320px and desktop.
8. Old-host export note, then path-for-path 301. Search Console only if Eric
   wants it — **[gate]**, no promotion in this batch.

## Export / restore test procedure
On a throwaway browser profile, never Eric's real journal:
1. Create readings, a journal entry, a custom spread, a deck profile.
2. Export JSON, Markdown and encrypted backup. Record counts.
3. Clear site data; confirm the journal is empty.
4. Import JSON; counts and one reading's cards/positions/intention match.
5. Clear again; import encrypted with the right passphrase (works), then a
   wrong one (clean refusal, no partial write).
6. Import a truncated and an oversized file; both refused, existing data
   untouched. Note date, browser, counts in the release note.

## Aggregate analytics and digest (counters built staged; digest design only)
- No third-party tracker, no cookies, no per-person profile, nothing from the
  safety page, no questions/intentions/journal ever.
- Counters only, server-side, daily buckets: page group (home/cards/spreads/
  technique/seasons), local readings by spread key, AI requests, AI refusals
  by reason (visitor cap/global cap/bot/provider), estimated AI cost, errors
  by route. Small counts suppressed in any view.
- Private dashboard behind Eric's own login (Cloudflare Access or local),
  reading the counters; weekly digest delivered in Muse, not email
  marketing: totals, week-on-week, AI spend against the $0.25/day cap, top
  reference pages, errors.
- Alerts: global cap hit two days running, provider error rate over 10% of AI
  requests, 5xx spike, certificate/domain expiry at 60/30/7 days (domain
  expires 17 Dec 2027), safety-resource re-verification due quarterly.
- Staged 17 Dec 2026: enumerated counters in the Durable Object plus the
  frontend events (see `docs/server-gates.md`); nothing deployed, and the
  endpoint answers 503 until configured. **[gate]** Configuring it live,
  the dashboard login, and any digest delivery.

## Performance budget and Android test plan
- Reference pages: HTML ≤ 15 KB, shared `seo.css` ~2.5 KB, `seo-draw.js`
  ~12 KB, system fonts, zero third-party requests. One lazy card image per
  card page once binaries exist.
- App budget to measure, not assume: first load JS+CSS, `data/reference.json`,
  and card images per spread; no image should block first reading.
- Test on a mid-range Android (or throttled equivalent, stated as such):
  cold load on slow 4G, time to first card drawn, Celtic Cross render,
  offline reload after install, 320px layout, 200% text, reduced motion,
  TalkBack pass on one card page and one spread. Record device, network and
  numbers; a lab number is not a device number.

## Rollback
- Static/Worker: redeploy the previous known-good commit; bump the service
  worker cache only if the bad version cached itself, and say so.
- AI trouble: remove/disable the key binding or set the global cap to zero —
  the local reading is the fallback by design. Never debug spend live.
- DNS/redirect: revert the record/rule; keep the old host serving until the
  new one is proven. Local user data is never touched by a rollback.
