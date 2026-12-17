// The Veil is a Worker with static assets (not Pages). Without this entry
// and wrangler.jsonc, `wrangler deploy` refuses the functions/ + root-static
// layout — that is exactly how the 2026-12-14 build failed, leaving the
// October deploy live and the AI endpoint undeployed.
import { handleAiReading } from './functions/api/ai-reading.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/ai-reading') {
      if (request.method !== 'POST') return Response.json({ error: 'Method not allowed.' }, { status: 405 });
      return handleAiReading(request, env);
    }
    if (url.pathname.startsWith('/api/')) return Response.json({ error: 'Not found.' }, { status: 404 });
    return env.ASSETS.fetch(request);
  }
};
