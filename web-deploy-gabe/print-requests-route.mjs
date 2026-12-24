// Agent print requests in Gabe's app (20 Dec 2026, Claude, agent-print-tool side session; merged by orchestrator 3).
// Agents (Maya, GABS, ChatGPT…) put print requests in the shared KV namespace PRINT_REQUESTS through the separate
// sweatshop-print-agent Worker. This route lets the app list them and record a person's taps. It never prints: the real
// send goes from the phone straight to Gabe's printer door (door-send.mjs postJob), one POST per tap on Start print.
//   GET  /api/print-requests                      any signed-in person (Access): newest requests
//   POST /api/print-requests/<id>/tested           Gabe's emails only (CONTROL_EMAILS): the app's dry-run result
//   POST /api/print-requests/<id>/started          Gabe's emails only: after the door answered "sent" for one part
//   POST /api/print-requests/<id>/dismissed        Gabe's emails only
import {kvStore, markByPerson} from './print-requests-store.mjs';

const H = {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Content-Type': 'application/json'};
const reply = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: H});

export async function printRequestsRoute(request, env, {email}) {
  if (!email) return reply({signin: true}, 403);
  if (!env.PRINT_REQUESTS) return reply({ok: false, reason: 'Print requests are not set up on this site yet'}, 503);
  const store = kvStore(env.PRINT_REQUESTS, 'job:');
  const path = new URL(request.url).pathname.replace(/\/+$/, '');
  if (path === '/api/print-requests') {
    if (request.method !== 'GET') return reply({error: 'GET only'}, 405);
    return reply({ok: true, requests: await store.list(25)});
  }
  const m = path.match(/^\/api\/print-requests\/(pr-[a-z0-9]{10})\/(tested|started|dismissed)$/);
  if (!m) return reply({error: 'Not found'}, 404);
  if (request.method !== 'POST') return reply({error: 'POST only'}, 405);
  const control = String(env.CONTROL_EMAILS || '').toLowerCase().split(',').map(e => e.trim()).filter(Boolean);
  if (!control.includes(email.toLowerCase())) return reply({watchOnly: true, error: 'Watch only: Gabe controls the real printers'}, 403);
  const text = await request.text();
  if (text.length > 20000) return reply({error: 'Too large'}, 413);
  let body; try { body = text ? JSON.parse(text) : {}; } catch { return reply({error: 'Send JSON'}, 400); }
  const out = await markByPerson(store, m[1], {status: m[2], by: body.by, result: body.results, part: body.part, doorJobId: body.door_job_id, printer: body.printer, email});
  return reply(out, out.ok ? 200 : 409);
}
