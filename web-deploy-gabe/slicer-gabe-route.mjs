// Gabe's own cloud slicer (20 Dec 2026, cloud-slicer side session). Orchestrator 3 relaying Anthony, 20 Dec 2026 (summary):
// Gabe's app slices with Gabe's own OrcaSlicer settings; everyone else uses the practice app with no sign-in; Gabe's settings
// are never reachable from the public practice site.
// /api/slicer/v1/* on this site goes to the Worker "sweatshop-slicer-gabe" through the service binding SLICER_GABE. That
// Worker has no public address (workers_dev off, no route), so this is the only way in, and only after the same sign-in
// check as the rest of the site. It trusts the X-Gabe-User email only together with the shared secret SLICER_GATE.
// One more way in, for the settings-sync helper on the computer where Gabe runs OrcaSlicer: POST settings/import with the
// header X-Pack-Sync-Key (secret PACK_SYNC_KEY). Cloudflare Access still checks that request first (service token).
const json = (body, status, headers) => new Response(JSON.stringify(body), {status, headers: {...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store'}});
const same = (a, b) => {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

export async function slicerGabeRoute(request, env, {email, protection}) {
  const url = new URL(request.url);
  const helper = !email && url.pathname === '/api/slicer/v1/settings/import' && request.method === 'POST' &&
    same(request.headers.get('X-Pack-Sync-Key') || '', env.PACK_SYNC_KEY || '');
  if (!email && !helper) return json({error: 'unauthorized', message: 'Sign in first.', signin: true}, 403, protection);
  if (!env.SLICER_GABE || !env.SLICER_GATE) return json({error: 'engine_unavailable', message: "Gabe's slicer is not connected yet.", retryable: true}, 503, protection);
  const headers = new Headers();
  for (const k of ['Content-Type', 'Content-Length', 'Accept', 'X-Twin-Device', 'X-Pack-Version']) {
    const v = request.headers.get(k); if (v) headers.set(k, v);
  }
  headers.set('X-Gabe-User', helper ? 'settings-sync helper' : email);
  headers.set('X-Slicer-Gate', env.SLICER_GATE);
  let answer;
  try {
    answer = await env.SLICER_GABE.fetch(new Request('https://slicer-gabe' + url.pathname + url.search, {
      method: request.method, headers, body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body}));
  } catch {
    return json({error: 'engine_unavailable', message: "Gabe's slicer could not be reached.", retryable: true}, 502, protection);
  }
  const out = new Headers(protection);
  for (const k of ['Content-Type', 'Content-Disposition', 'Retry-After']) {
    const v = answer.headers.get(k); if (v) out.set(k, v);
  }
  out.set('Cache-Control', 'no-store');
  return new Response(answer.body, {status: answer.status, headers: out});
}
