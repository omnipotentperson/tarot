// The Decan Ledger server: caps, abuse layers, validation, safety,
// aggregate analytics. Synthetic fixtures and a mock provider only —
// this file must never make a live provider or Cloudflare call.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const reference = JSON.parse(read('data/reference.json'));
const longDescriptions = JSON.parse(read('data/long-descriptions.json'));
const evals = JSON.parse(read('tests/fixtures/ledger-evals.json'));

// Only Turnstile siteverify is reachable through fetch, and only as a mock.
let siteverifyCalls = 0;
const ep = { console, Response, reference, longDescriptions, crypto, TextEncoder, Uint8Array, URL,
  fetch: async (url, init) => {
    assert.ok(String(url).includes('challenges.cloudflare.com'), `unexpected fetch: ${url}`);
    siteverifyCalls++;
    const body = JSON.parse(init.body);
    return { ok:true, json: async () => ({ success: body.response === 'synthetic-good-token' }) };
  } };
ep.globalThis = ep; vm.createContext(ep);
vm.runInContext(read('functions/api/ai-reading.js')
  .replace(/^import reference.*$/m, '').replace(/^import longDescriptions.*$/m, '')
  .replaceAll('export async function', 'async function').replaceAll('export function', 'function')
  + `\n;globalThis.__s = { handleAiReading, handleAiAllowance, handleAnalytics, handleAdminAnalytics,
      handleAdminCountersExport, handleAdminCountersRestore, validateAiOutput, classifySafetyText,
      createMemoryCounterStore, createLedgerCountersClass, getLedgerSpreads, reserveMicroFor };`, ep);
const S = ep.__s;

// ---- Spreads, exactly -------------------------------------------------------
const EXPECTED = {
  situation:['Situation','Obstacle','Advice'],
  'two-paths':['Where you stand','Path A','Likely result of Path A','Path B','Likely result of Path B','What decides it'],
  work:['Your role','Strength','Friction','Support','Next step'],
  self:['What I show','What I hide','What I need','What helps'],
  'moon-cycle':['Beginning','Growing','Full light','Release'],
  'shadow-work':['Light','Shadow','Root','Integration'],
  week:['Today','Day two','Day three','Day four','Day five','Day six','Day seven'],
  elements:['Fire','Water','Air','Earth','Spirit'],
  wheel:['Imbolc','Ostara','Beltane','Litha','Lughnasadh','Mabon','Samhain','Yule'],
  creative:['Seed','Block','Craft','Next make']
};
for (const [key, positions] of Object.entries(EXPECTED))
  assert.deepEqual([...S.getLedgerSpreads()[key].positions], positions, key);

// ---- Synthetic eval set -----------------------------------------------------
for (const c of evals.validation) {
  const r = S.validateAiOutput(c.text, c.facts);
  assert.equal(r.ok, c.ok, `${c.name}: ${r.reasons}`);
  for (const reason of c.reasonsInclude || []) assert.ok(r.reasons.includes(reason), c.name);
}
for (const c of evals.safety) assert.equal(S.classifySafetyText(c.text), c.expect, c.text);

// ---- Harness ----------------------------------------------------------------
let now = Date.parse('2026-12-17T12:00:00Z');
let providerCalls = 0, providerText = null, providerUsage = { inputTokens:1000, outputTokens:300 }, providerThrows = false, lastPrompt = '';
function makeEnv(extra = {}) {
  return { __testCounterStore:S.createMemoryCounterStore(), __testNow:() => now,
    LEDGER_VISITOR_SALT:'synthetic-test-salt',
    __testProvider:{ name:'mock', generate: async ({ prompt }) => {
      providerCalls++; lastPrompt = prompt;
      if (providerThrows) throw new Error('mock down');
      return { text:providerText, usage:providerUsage };
    } }, ...extra };
}
function req(body, { ip='192.0.2.10', url='https://example.test/api/ai-reading', headers={} } = {}) {
  const h = { 'cf-connecting-ip':ip, 'user-agent':'SyntheticBrowser/1.0', 'content-type':'application/json',
    'sec-fetch-site':'same-origin', 'accept-language':'en', ...headers };
  return { url, headers:{ get:n => h[n.toLowerCase()] ?? null },
    text: async () => typeof body === 'string' ? body : JSON.stringify(body) };
}
const THREE = { kind:'tarot', spreadType:'three', publicId:'LEDGER-TEST0001', intention:'A synthetic job question',
  draws:[{card:'Two of Wands',reversed:false},{card:'Three of Cups',reversed:true},{card:'The Star',reversed:false}] };
const VALID_THREE = evals.validation[0].text;
const json = async r => ({ status:r.status, body:await r.json() });

// Every new spread reads end to end with a mock that names its facts.
{
  const env = makeEnv(); const names = reference.fullDeck.map(c => c.name);
  let i = 0;
  for (const [key, positions] of Object.entries(EXPECTED)) {
    now += 61000;
    const draws = positions.map((_, n) => ({ card:names[(i * 3 + n) % 40], reversed:n % 3 === 1 }));
    // keep draws unique even where the stride wraps
    draws.forEach((d, n) => { while (draws.slice(0, n).some(x => x.card === d.card)) d.card = names[(names.indexOf(d.card) + 1) % 78]; });
    providerText = positions.map((p, n) => `At ${p}, ${draws[n].card} speaks plainly to this part of the question and to its neighbours.`).join(' ')
      + ' Practice: one small step.';
    const r = await json(await S.handleAiReading(req({ kind:'tarot', spreadType:key, publicId:'LEDGER-SPREAD01', draws },
      { ip:`192.0.2.${20 + i}` }), env));
    assert.equal(r.status, 200, key); assert.ok(r.body.content[0].text.includes(positions[0]), key);
    assert.equal(r.body.allowance.limit, 10); i++;
  }
}

// Tone/depth enumerated; old and new reading IDs; invalid output never returned.
{
  const env = makeEnv(); providerText = VALID_THREE;
  assert.equal((await S.handleAiReading(req({ ...THREE, tone:'spooky' }), env)).status, 400);
  assert.equal((await S.handleAiReading(req({ ...THREE, depth:'infinite' }), env)).status, 400);
  now += 61000;
  const ok = await json(await S.handleAiReading(req({ ...THREE, tone:'direct', depth:'simpler' }), env));
  assert.equal(ok.status, 200); assert.match(lastPrompt, /Direct and plain-spoken/);
  assert.match(lastPrompt, /computed deterministically/); assert.match(lastPrompt, /The Decan Ledger/);
  assert.ok(!lastPrompt.includes('The Veil'));
  providerText = evals.validation[1].text; now += 61000;
  const badOut = await json(await S.handleAiReading(req(THREE), env));
  assert.equal(badOut.body.fallback, true); assert.equal(badOut.body.code, 'invalid-output');
  assert.deepEqual(badOut.body.content, []); assert.ok(!JSON.stringify(badOut.body).includes('The Tower'));
  for (const id of ['VEIL-OLD00001', 'LEDGER-NEW0001']) {
    now += 61000;
    providerText = 'The Moon here adds uncertainty to the middle of the spread, and it softens what looked settled. Practice: ask one direct question.';
    const r = await json(await S.handleAiReading(req({ kind:'clarifier', spreadType:'three', publicId:id,
      draws:THREE.draws, positionIndex:1, clarifier:{ card:'The Moon', reversed:false } }), env));
    assert.equal(r.status, 200, id);
  }
}

// Safety: no provider call, human copy with resources; grief is read normally.
{
  const env = makeEnv(); providerText = VALID_THREE;
  for (const [intention, category] of [['I want to die', 'self-harm'], ['my partner hits me', 'abuse']]) {
    const before = providerCalls;
    const r = await json(await S.handleAiReading(req({ ...THREE, intention }), env));
    assert.equal(providerCalls, before); assert.equal(r.body.safety, true); assert.equal(r.body.category, category);
    for (const s of ['988', '741741', '1-800-799-7233', '88788', '800-656-4673', 'findahelpline.com'])
      assert.ok(r.body.content[0].text.includes(s), s);
  }
  now += 61000;
  const grief = await json(await S.handleAiReading(req({ ...THREE, intention:'my mother died in the spring and I am grieving' }), env));
  assert.equal(grief.status, 200); assert.ok(grief.body.content[0].text);
  assert.ok(!JSON.stringify(env.__testCounterStore.state()).includes('grieving'), 'no question stored');
}

// Visitor cap: 10 a UTC day across kinds, calm 429, allowance contract, reset.
{
  const env = makeEnv(); providerText = VALID_THREE;
  let r = await json(await S.handleAiAllowance(req(null, { url:'https://example.test/api/ai-allowance' }), env));
  assert.deepEqual(Object.keys(r.body).sort(), ['capped','globalCapUsd','globalCapped','limit','remaining','resetsAt','used','visitorCapped']);
  assert.equal(r.body.globalCapUsd, 0.25); assert.equal(r.body.resetsAt, '2026-12-18T00:00:00.000Z');
  for (let n = 0; n < 8; n++) { now += 61000; assert.equal((await S.handleAiReading(req(THREE), env)).status, 200); }
  now += 61000; providerText = 'What can I understand about this job change?\n\nThis keeps your meaning and makes it open and specific.';
  assert.equal((await S.handleAiReading(req({ kind:'refinement', intention:'job??' }), env)).status, 200);
  now += 61000; providerText = 'Two of Wands is a plan held at a distance, one wand in hand and the world in the other. Source: the bundled Decan Ledger card library.';
  r = await json(await S.handleAiReading(req({ kind:'tutor', card:'Two of Wands', topic:'meaning' }), env));
  assert.equal(r.body.allowance.used, 10, 'refinement and tutor count too');
  now += 61000; providerText = VALID_THREE;
  r = await json(await S.handleAiReading(req(THREE), env));
  assert.equal(r.status, 429); assert.equal(r.body.code, 'capped'); assert.equal(r.body.allowance.remaining, 0);
  now = Date.parse('2026-12-18T00:00:01Z');
  r = await json(await S.handleAiAllowance(req(null, { url:'https://example.test/api/ai-allowance' }), env));
  assert.equal(r.body.used, 0, 'UTC reset');
  assert.ok(!JSON.stringify(env.__testCounterStore.state()).includes('192.0.2'), 'no raw IP stored');
  now = Date.parse('2026-12-17T12:00:00Z');
}

// Global $0.25 kill switch with worst-case reservation, across visitors.
{
  const env = makeEnv({ AI_INPUT_USD_PER_MILLION:'10', AI_OUTPUT_USD_PER_MILLION:'50' });
  providerText = VALID_THREE; providerUsage = { inputTokens:2000, outputTokens:1000 };
  let capped = null;
  for (let n = 0; n < 8 && !capped; n++) {
    now += 61000;
    const r = await json(await S.handleAiReading(req(THREE, { ip:`198.51.100.${n}` }), env));
    if (r.status === 429) capped = r;
  }
  assert.ok(capped && capped.body.code === 'capped', 'global cap hits');
  const day = Object.values(env.__testCounterStore.state().days)[0];
  assert.ok(day.costMicro <= 250000 && day.ai.capHits >= 1, `cost ${day.costMicro}`);
  providerUsage = { inputTokens:1000, outputTokens:300 };
  assert.ok(S.reserveMicroFor('x'.repeat(2000), 1100, {}) > 0);
}

// Burst: calm visitors pass, scripted pace gets a bot check; Turnstile only
// then, and unconfigured Turnstile is a fallback, never a bypass.
{
  const env = makeEnv(); providerText = VALID_THREE;
  let r;
  for (let n = 0; n < 5; n++) r = await json(await S.handleAiReading(req(THREE, { ip:'203.0.113.5' }), env));
  assert.equal(r.status, 429); assert.equal(r.body.code, 'bot-check');
  assert.equal(r.body.turnstileRequired, true); assert.equal(r.body.turnstileConfigured, false);
  const env2 = makeEnv({ TURNSTILE_SECRET_KEY:'synthetic-secret' });
  for (let n = 0; n < 4; n++) await S.handleAiReading(req(THREE, { ip:'203.0.113.6' }), env2);
  r = await json(await S.handleAiReading(req({ ...THREE, turnstileToken:'synthetic-good-token' }, { ip:'203.0.113.6' }), env2));
  assert.equal(r.status, 200, 'passed Turnstile continues, caps still apply');
  assert.ok(siteverifyCalls >= 1);
}

// Production gates: required durable binding / salt missing = disabled.
{
  providerText = VALID_THREE;
  const noBinding = { AI_REQUIRE_DURABLE_COUNTERS:'true', LEDGER_VISITOR_SALT:'x',
    __testNow:() => now, __testProvider:{ generate: async () => { throw new Error('must not be called'); } } };
  let r = await json(await S.handleAiReading(req(THREE), noBinding));
  assert.equal(r.status, 503); assert.equal(r.body.code, 'ai-disabled'); assert.equal(r.body.fallback, true);
  r = await json(await S.handleAiAllowance(req(null, { url:'https://example.test/api/ai-allowance' }), noBinding));
  assert.equal(r.body.disabled, true); assert.equal(r.body.remaining, 0);
  const noSalt = makeEnv({ AI_REQUIRE_DURABLE_COUNTERS:'true' }); delete noSalt.LEDGER_VISITOR_SALT;
  assert.equal((await S.handleAiReading(req(THREE), noSalt)).status, 503);
}

// Durable Object class + binding path, with fake storage.
{
  const storage = new Map();
  const Klass = S.createLedgerCountersClass();
  const instance = new Klass({ storage:{ get: async k => storage.get(k), put: async (k, v) => storage.set(k, v) } });
  const env = makeEnv({ AI_REQUIRE_DURABLE_COUNTERS:'true' }); delete env.__testCounterStore;
  env.LEDGER_COUNTERS = { idFromName:n => n, get:() => ({ fetch:(url, init) =>
    instance.fetch({ json: async () => JSON.parse(init.body) }) }) };
  providerText = VALID_THREE; now += 61000;
  const r = await json(await S.handleAiReading(req(THREE, { ip:'203.0.113.9' }), env));
  assert.equal(r.status, 200); assert.equal(r.body.allowance.used, 1);
  assert.ok(storage.has('state'));
}

// Transport layers and provider failure refund.
{
  const env = makeEnv(); providerText = VALID_THREE;
  assert.equal((await S.handleAiReading(req(THREE, { headers:{ origin:'https://evil.test' } }), env)).status, 403);
  assert.equal((await S.handleAiReading(req(THREE, { headers:{ 'content-type':'text/plain' } }), env)).status, 415);
  assert.equal((await S.handleAiReading(req('x'.repeat(30000)), env)).status, 413);
  assert.equal((await S.handleAiReading(req(THREE, { headers:{ 'sec-fetch-site':'cross-site' } }), env)).status, 403);
  providerThrows = true; now += 61000;
  const r = await json(await S.handleAiReading(req(THREE, { ip:'203.0.113.20' }), env));
  providerThrows = false;
  assert.equal(r.status, 502); assert.equal(r.body.fallback, true); assert.equal(r.body.allowance.used, 0, 'no charge for a dead provider');
}

// Analytics: enumerated aggregates only, safety page unrepresentable,
// bounded, dashboard gated, export/restore whitelisted.
{
  const env = makeEnv();
  const post = (body, opts) => S.handleAnalytics(req(body, { url:'https://example.test/api/analytics', ...opts }), env);
  assert.equal((await post({ event:'page_view', page:'today' })).status, 202);
  assert.equal((await post({ event:'reading_finished', spreadType:'two-paths' })).status, 202);
  assert.equal((await post({ event:'page_view', page:'safety' })).status, 400);
  assert.equal((await post({ event:'page_view', page:'support-and-safety' })).status, 400);
  assert.equal((await post({ event:'page_view', page:'today', question:'private words' })).status, 400);
  assert.equal((await post({ event:'journal_saved', page:'today' })).status, 400);
  assert.equal((await post({ event:'error', code:'my private error text' })).status, 400);
  let last;
  for (let n = 0; n < 35; n++) last = await post({ event:'page_view', page:'home' }, { ip:'203.0.113.30' });
  assert.equal(last.status, 429, 'analytics burst cap');
  assert.equal((await S.handleAdminAnalytics(req(null, { url:'https://example.test/api/admin/analytics' }), env)).status, 503, 'disabled unconfigured');
  env.LEDGER_ANALYTICS_TOKEN = 'synthetic-admin-token';
  assert.equal((await S.handleAdminAnalytics(req(null, { url:'https://example.test/api/admin/analytics' }), env)).status, 401);
  const authed = (body, url) => req(body, { url, headers:{ authorization:'Bearer synthetic-admin-token' } });
  const dash = await json(await S.handleAdminAnalytics(authed(null, 'https://example.test/api/admin/analytics'), env));
  const day = Object.values(dash.body.days)[0];
  assert.equal(day.analytics['page_view:today'], 1);
  assert.ok(!JSON.stringify(dash.body).includes('192.0.2') && !JSON.stringify(dash.body).includes('private'));
  const exported = (await json(await S.handleAdminCountersExport(authed(null, 'https://example.test/api/admin/counters/export'), env))).body;
  exported.days['2026-12-17'].analytics['page_view:safety'] = 99;
  exported.days['2026-12-17'].question = 'private words';
  const env2 = makeEnv({ LEDGER_ANALYTICS_TOKEN:'synthetic-admin-token' });
  await S.handleAdminCountersRestore(authed(exported, 'https://example.test/api/admin/counters/restore'), env2);
  const restored = JSON.stringify(env2.__testCounterStore.state());
  assert.ok(restored.includes('page_view:today') && !restored.includes('safety') && !restored.includes('private'));
}

console.log('PASS ledger spreads, evals, safety, caps, burst/Turnstile, durable gates, transport, aggregate analytics');
