// The Decan Ledger is a Worker with static assets (not Pages). Without this
// entry and wrangler.jsonc, `wrangler deploy` refuses the functions/ +
// root-static layout — that is exactly how the 2026-12-14 build failed,
// leaving the October deploy live and the AI endpoint undeployed.
//
// Staged only (2026-12-17): the Durable Object, secrets, Turnstile, WAF,
// and DNS in wrangler.jsonc / docs/server-gates.md are config and gates,
// not created resources.
import {
  handleAiReading, handleAiAllowance, handleAnalytics, handleAdminAnalytics,
  handleAdminCountersExport, handleAdminCountersRestore, createLedgerCountersClass
} from './functions/api/ai-reading.js';

// One global Durable Object holds exact AI caps and aggregate counters.
export const LedgerCounters = createLedgerCountersClass();

const ROUTES = {
  '/api/ai-reading': { POST: handleAiReading },
  '/api/ai-allowance': { GET: handleAiAllowance },
  '/api/analytics': { POST: handleAnalytics },
  '/api/admin/analytics': { GET: handleAdminAnalytics },
  '/api/admin/counters/export': { GET: handleAdminCountersExport },
  '/api/admin/counters/restore': { POST: handleAdminCountersRestore }
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const route = ROUTES[url.pathname];
    if (route) {
      const handler = route[request.method];
      if (!handler) return Response.json({ error: 'That request could not be read.' }, { status: 405 });
      return handler(request, env);
    }
    if (url.pathname.startsWith('/api/')) return Response.json({ error: 'Not found.' }, { status: 404 });
    return env.ASSETS.fetch(request);
  }
};
