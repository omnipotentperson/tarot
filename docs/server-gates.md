# The Decan Ledger — server gates, contracts, and operations

Staged 2026-12-17. **Nothing in this document has been created, deployed,
or called live.** No Cloudflare resource, DNS record, secret, Turnstile
widget, WAF rule, or OpenAI call was made by this build. Tests use a mock
provider and synthetic fixtures only.

Known state, from Eric (Dec 17, 2026):

- `thedecanledger.com` is registered, expires **Dec 17, 2027**. DNS is
  gated: `wrangler.jsonc` contains no route or custom domain for it.
- A Cloudflare zone for the domain has been added and is **pending
  nameservers** (art / melody, as relayed 2026-12-17; confirm the exact
  hostnames in the dashboard before touching the registrar). Nothing in
  this build changed any DNS record or nameserver, and the zone being
  pending does not make the canonical/OG URLs live.
- The `OPENAI_API_KEY` secret binding was verified present on Worker
  `tarot` on Dec 17 **by name/type only**. It was not read, and live AI
  quality is still untested.
- Contact email is **pending**. None is invented in server code or config.

> `.assetsignore` now lists `docs` and `ASSET_LICENSES.md` (integration
> pass, 2026-12-17), so this document does not ship as a public asset.

## What the server does

One Worker (`worker.js`), one endpoint module
(`functions/api/ai-reading.js`, standalone so the existing vm test harness
can load it), one global Durable Object (`LedgerCounters`) for exact caps
and aggregate counters.

Deterministic facts only: cards, positions, patterns, sky, and chart
summaries are computed by the site and validated against the bundled deck
and enumerated vocabularies. The AI writes from those facts; it is never
asked to compute, and its output is checked before anyone sees it (below).
The only free text accepted is the visitor's intention/question and custom
spread labels, capped and framed as data. No birth date, time, or city is
accepted. **No question, reading, journal entry, raw IP, or fingerprint is
stored server-side.**

Brand: The Decan Ledger in all server copy. Old `VEIL-` reading IDs stay
valid forever; new `LEDGER-` IDs are accepted everywhere.

Spreads added server-side, exactly: `situation`, `two-paths`, `work`,
`self`, `moon-cycle`, `shadow-work`, `week`, `elements`, `wheel`,
`creative` (positions asserted verbatim in `tests/ledger-server.test.mjs`),
plus the existing seven and visitor-built custom spreads.

## Contracts

### `GET /api/ai-allowance`

```json
{ "limit": 10, "used": 3, "remaining": 7, "globalCapUsd": 0.25,
  "capped": false, "resetsAt": "2026-12-18T00:00:00.000Z" }
```

Days are **UTC** — chosen over America/Chicago for simplicity and no DST
edge; `resetsAt` is always the next UTC midnight, and the client should
show it in the visitor's local time. When AI is not configured the same
shape returns `remaining: 0, capped: true, disabled: true`.

### `POST /api/ai-reading`

Kinds: `tarot`, `chart`, `clarifier`, `followup`, `refinement`, `tutor`.
All of them count toward both caps, clarifiers and follow-ups included.
Optional on every kind: `tone` (`plain` default, `gentle`, `direct`,
`lyrical`) and `depth` (`standard` default, `simpler`, `deeper`; legacy
`deeper: true` still maps to deeper). Unknown values are a 400.

- `refinement`: `{kind, intention, spreadType?}` — one refined question
  plus why; never a reading, never names a card. The client keeps the
  original visible.
- `tutor`: `{kind, card, topic}` with topic one of `meaning`, `imagery`,
  `reversed`, `element`, `practice` — taught only from the bundled card
  library, source named. No open chat.
- Success: `200 {content:[{text}], allowance, usage?}`.
- Capped: `429 {error, code:"capped", allowance, fallback:true}`.
- Scripted pace: `429 {error, code:"bot-check", allowance,
  turnstileRequired:true, turnstileConfigured:bool, fallback:true}`.
  The client may then show Turnstile and retry with `turnstileToken`.
- Invalid AI output: `200 {fallback:true, code:"invalid-output",
  reasons:[categories], content:[], allowance}`. The invalid text is
  **never returned**; empty content is what existing clients already treat
  as "use the local reading".
- Provider down: `502 {code:"ai-unavailable", fallback:true, allowance}`
  and the visitor is not charged a use.
- Not configured: `503 {code:"ai-disabled", fallback:true}`.
- Safety: `200 {safety:true, code:"safety", category, content:[{text}],
  resources:[...]}` — human-written, no AI call, no counter, no storage.
  The client must show it as support copy, not save it as a reading.
  Wired 2026-12-17: `requestAIText` returns `''` with code `safety`, shows
  the local date-stamped resources, and no caller can save the text; a
  self-harm response shows no interpretation at all, abuse keeps the
  visitor's choice of the local reading. `data.fallback` shapes (invalid
  output, provider down, disabled, capped, bot-check) all land on the
  labelled local reading with the reason named.
- Bounded as before: one clarifier and two follow-ups per reading ID
  (`409`), now exact in the Durable Object and keyed by a hash of the ID.

### `POST /api/analytics`

Exactly two keys: an enumerated `event` and its one enumerated dimension.
Anything else — extra keys, free text, unknown values — is a 400.

| event | dimension |
|---|---|
| `page_view` | `page`: home, today, read, grimoire, learn, trust, help, privacy, terms, card, spread, moon, wheel, runes, chart, search, settings, other |
| `reading_started`, `reading_finished` | `spreadType`: a known spread key or `custom` |
| `local_fallback`, `cap_hit`, `error` | `code`: ai_unavailable, capped, bot_check, invalid_output, offline, data_error, render_error, unknown |

There is deliberately **no safety-page value**: that page cannot be
tracked, and attempts are rejected. Frontend wired 2026-12-17
(`ledger.js`): `page_view` by room/section (safety excluded),
`reading_started`/`reading_finished` by spread key (never for a
safety-classified question), `local_fallback` by reason code. Enumerated
client-side too, silent on failure or 503, nothing sent offline. Reference
(SEO) pages send no counters. AI calls, tokens, cost, cap hits, bot
checks, invalid outputs, and errors are counted server-side, never trusted
from the client. Bounds: 30 events/minute and 300/day per hashed visitor,
100,000/day global, 1 KB body. `202 {ok:true}` or `429`.

### Admin (all disabled until configured)

- `GET /api/admin/analytics` — up to 90 UTC days of aggregate counters:
  analytics, AI calls/success/invalid/errors/cap hits/bot checks, input and
  output tokens, cost and reserved USD. No visitor data exists to show.
- `GET /api/admin/counters/export` — same aggregates, as a backup.
- `POST /api/admin/counters/restore` — whitelisted on the way in
  (enumerated keys, clamped numbers); visitor and bounded state are
  deliberately not exportable or restorable, so a restore resets same-day
  visitor counts and clarifier claims. That is the privacy trade, stated
  plainly.

Auth, either or both: `Authorization: Bearer <LEDGER_ANALYTICS_TOKEN>`, or
Cloudflare Access — `LEDGER_TRUST_CLOUDFLARE_ACCESS=true` plus
`LEDGER_ADMIN_EMAILS` (comma-separated). The Access email header is only
trusted when `/api/admin/*` actually sits behind an Access policy; never
enable that flag without the policy, or anyone can send the header. No
identity is invented in config. Unconfigured: 503; wrong credentials: 401.

## Caps and money

- **10 AI calls per visitor per UTC day**, every kind counted.
- **$0.25 per UTC day global**, integer microdollars in the Durable Object.
- Worst case is **reserved before the call** (a token per prompt character
  plus system overhead, plus the full output cap) and **reconciled to the
  provider's reported usage** after; no usage reported means the full
  reservation stands. A completed call counts even if its output fails
  validation (the money was spent); a dead provider refunds the use.
- Rates are env vars, USD per million tokens: `AI_INPUT_USD_PER_MILLION`
  and `AI_OUTPUT_USD_PER_MILLION`. Staged defaults $0.20/$1.00 are a
  **conservative accounting buffer at 2× the $0.10/$0.50 Luna rates checked
  2026-12-16**, not a pricing claim. Verify current provider pricing before
  deploy; if real prices ever exceed the buffer, the cap can be passed by
  the difference on calls already made.
- Visitor signal: daily-rotating HMAC-SHA-256 of IP + user agent, salted by
  `LEDGER_VISITOR_SALT`. No raw IP, no cross-day identifier; hashed signals
  are deleted when their UTC day passes. A shared household browser profile
  shares the 10; that is the honest limit of a no-account cap.
- Production safety: `AI_REQUIRE_DURABLE_COUNTERS=true` is staged in
  `wrangler.jsonc`. With it, a missing Durable Object binding **or** a
  missing visitor salt means AI disabled with local fallback — never
  uncapped, never per-isolate. The in-memory store exists only for tests
  and local harnesses that do not set the flag, plus explicit test
  injection (`__testCounterStore`, `__testProvider`, `__testNow`), which
  Workers env cannot hold in production.

## Abuse layers

1. **WAF (gate, not created)** — recommended Cloudflare rules when the zone
   exists: rate-limit `POST /api/ai-reading` per IP (e.g. 30/minute, block
   10 minutes), rate-limit `/api/analytics` (e.g. 120/minute), challenge
   non-browser user agents on `/api/*`, and put `/api/admin/*` behind
   Cloudflare Access. Keep thresholds above the in-Worker ones so the calm
   in-Worker copy is what a person sees first.
2. **Structured endpoint** — no message proxy; bundled deck, enumerated
   context, capped free text, prompt built server-side, 12,000-char prompt
   ceiling, server-side output caps.
3. **Transport** — JSON content type, body size (24 KB AI, 1 KB analytics,
   1 MB admin restore), same-origin `Origin` (plus optional
   `LEDGER_ALLOWED_ORIGINS`), cross-site `Sec-Fetch-Site` rejected.
4. **Durable Object burst counters** (chosen over the Workers rate-limit
   binding: exact, one system, no extra config surface) — more than 4 AI
   requests/minute, or 3/minute with no browser signals, requires
   Turnstile; failing or lacking it starts a 2-minute cooldown; more than
   12/minute is refused outright. Calm visitors never see a challenge.
5. **Turnstile (gate)** — only on the scripted behaviour above. Needs a
   widget and `TURNSTILE_SECRET_KEY` from Eric; the site key goes to the
   frontend then, not before. Unconfigured Turnstile means capped local
   fallback, never a bypass. Verification sends no IP.
6. **Exact caps** (above) and **local fallback** for every failure shape.
7. **Provider budget backstop (gate)** — set a hard spend limit/alert in
   the provider account itself, below the credit balance, so a bug here
   cannot spend past it.

## AI output validation

Checked against the deterministic facts of that request; any failure is a
clean local fallback, never edited-and-shown text:

- No known card name that was not drawn/supplied (drawn, shadow, clarifier,
  linked, significator/interview, contacts). Ambiguous majors — Death,
  Strength, Justice, Temperance, Judgement, The Sun, The Moon, The Star,
  The World — are ordinary words and astrology language, so they only
  count as an invented card with a card cue (reversed/upright/card).
  That heuristic can miss a bare "Death means…" and is stated, not hidden.
- Every drawn card named on a tarot reading; the clarifier named on a
  clarifier; at least one drawn card on a follow-up; the one card on a
  tutor answer; no card at all on a chart or refinement.
- Positions where feasible: at least half the position labels referred to
  on a multi-card reading. Requiring every Celtic Cross label verbatim
  would throw away good integrated readings.
- No invented exact dates (the reading date itself is allowed), no
  medical/legal/financial certainty or directives, no fixed-fate certainty
  phrases, sane length.

Expect some false fallbacks on the first live test; tune from the
`reasons` categories and the invalid counter, not by logging text.

## Safety

Server-side as well as client-side. Self-harm/suicide intent or abuse in
any free-text field returns the human-written response with resources and
makes **no AI call**; ordinary grief, the Death card, and a death in the
family are read normally (all in the eval fixtures). Resources, verified
2026-12-16 in the decision log and to be re-verified/date-stamped by the
frontend safety page: US 911; 988 call/text; Crisis Text Line HOME to
741741; National Domestic Violence Hotline 1-800-799-7233 / START to 88788;
RAINN 800-656-4673; findahelpline.com internationally. Detection is a
conservative phrase list, not a classifier: it will miss oblique wording,
and the always-available safety page is the real backstop.

## Provider-shaped hole

`createProvider(env)` returns one shape —
`generate({system, prompt, outputCap}) -> {text, usage|null}` — with an
OpenAI implementation (`AI_PROVIDER=openai`, `OPENAI_MODEL`, default
`gpt-6-luna`, low reasoning, no temperature). A second provider is one
more branch plus its rates in the env vars; caps, validation, and safety do
not change. Test one fallback provider before it is ever needed.

## Operations

- Aggregate logging only: with `LEDGER_AGGREGATE_LOGS=true`, one console
  line per AI call — kind, ok, tokens, cost. No visitor, question, or text.
- Counters keep 90 UTC days of aggregates; hashed visitor signals one day;
  bounded clarifier/follow-up claims 30 days, capped at 10,000.
- One global Durable Object is right at this scale and is the known ceiling:
  every AI call and analytics event serialises through it. If traffic ever
  makes that felt, shard analytics by day first; do not shard the money cap.
- **Digest design (not built):** a scheduled Worker cron (or a local job on
  Eric's own machine, which avoids another cloud surface) reads
  `GET /api/admin/analytics` with the admin token, diffs yesterday, and
  writes a short private digest — readings finished, top spreads, AI calls
  and cost against the $0.25 cap, cap hits, invalid rate, errors. No email
  or push service is chosen, the contact email is pending, and a cron
  trigger is a deploy-time gate. The dashboard endpoint is the fingertips
  version until Eric picks a delivery route.
- Backup: periodic `GET /api/admin/counters/export` to a private file;
  restore is the POST above. Aggregates only, by design.

## Gates before any deploy (Eric's calls, in order)

1. ~~Add `docs` to `.assetsignore`~~ — done 2026-12-17, with `ASSET_LICENSES.md`.
2. Verify current provider pricing; set `AI_INPUT_USD_PER_MILLION` /
   `AI_OUTPUT_USD_PER_MILLION`; set the provider-account budget backstop.
3. Create secrets by name (never in chat or config): `LEDGER_VISITOR_SALT`
   (required — AI stays disabled without it), `LEDGER_ANALYTICS_TOKEN`
   (for the dashboard), `TURNSTILE_SECRET_KEY` (with the widget).
   `OPENAI_API_KEY` already present by name/type, Dec 17.
4. Accept the Durable Object migration (`ledger-counters-v1`,
   `new_sqlite_classes: ["LedgerCounters"]`) — the first deploy including
   it creates the class.
5. Turnstile widget + site key to the frontend; WAF rules; Cloudflare
   Access policy for `/api/admin/*` if Access auth is wanted (then
   `LEDGER_TRUST_CLOUDFLARE_ACCESS` + `LEDGER_ADMIN_EMAILS`).
6. DNS/routes for `thedecanledger.com` (registered, expires Dec 17, 2027)
   and the pending contact email — separate decisions, neither assumed.
7. One live Celtic Cross test after caps are in, watching the invalid
   counter and cost, then a visual check. Live AI quality is untested
   until then.

## Tests

`node tests/ledger-server.test.mjs` — exact spreads, synthetic eval set
(`tests/fixtures/ledger-evals.json`: valid/invalid cards, positions, dates,
certainty, chart, sensitive cases, grief), mock-provider end-to-end for
every new spread, visitor and global caps, burst/Turnstile, durable gates,
Durable Object class and binding path with fake storage, transport layers,
analytics bounds and admin auth/export/restore. Fetch in the harness
asserts on anything but mocked Turnstile siteverify.
