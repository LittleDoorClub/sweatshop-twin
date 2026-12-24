// Print requests in Cloudflare KV (20 Dec 2026, Claude, agent print tool). One namespace (binding PRINT_REQUESTS) is shared
// by the agent Worker (writes requests) and Gabe's Worker (lists them; marks them started or dismissed after a person's tap).
// Requests expire by themselves after 7 days.
// Standalone (no imports) so Gabe's Worker can carry a copy. 7 days = JOB_DAYS in tools.mjs.
const TTL = 7 * 86400;
const ID = /^pr-[a-z0-9]{10}$/;

// KV "list" can lag up to a minute, so the newest request ids are also kept in one index key (read-your-own-write).
export function kvStore(kv, prefix = 'job:') {
  const INDEX = prefix + 'index';
  return {
    async get(id) { if (!ID.test(String(id))) return null; return kv.get(prefix + id, 'json'); },
    async put(job) {
      if (!ID.test(job.job_id)) throw new Error('bad job id');
      await kv.put(prefix + job.job_id, JSON.stringify(job), {expirationTtl: TTL, metadata: {at: job.created_at, status: job.status, product: job.product, agent: job.asked_by?.agent}});
      const idx = (await kv.get(INDEX, 'json')) || [];
      if (!idx.some(x => x.id === job.job_id)) await kv.put(INDEX, JSON.stringify([{id: job.job_id, at: job.created_at}, ...idx].slice(0, 80)), {expirationTtl: TTL});
    },
    async list(limit = 30) {
      const idx = ((await kv.get(INDEX, 'json')) || []).slice(0, limit);
      return (await Promise.all(idx.map(x => kv.get(prefix + x.id, 'json')))).filter(Boolean);
    },
  };
}

// A person's tap in Gabe's app (never an agent): tested / started / dismissed. "started" is per part (each part has its own
// printer and bed); the request reads "started" once every part has been sent.
export async function markByPerson(store, id, {status, by, result, part, doorJobId, printer, email}, now = Date.now()) {
  const job = await store.get(id);
  if (!job) return {ok: false, reason: 'No such request'};
  if (job.status === 'dismissed' && status !== 'dismissed') return {ok: false, reason: 'This request was dismissed'};
  const at = new Date(now).toISOString();
  const who = String(by || 'someone at the shop').slice(0, 60) + (email ? ` <${String(email).slice(0, 80)}>` : '');
  const clip = r => ({part: String(r?.part ?? '').slice(0, 40), printer: String(r?.printer ?? '').slice(0, 40), ran: r?.ran === true,
    result: ['passed', 'refused', 'error', 'no_answer', 'needs_file', 'door_not_ready'].includes(r?.result) ? r.result : 'error', words: String(r?.words ?? '').slice(0, 400)});
  if (status === 'tested') {
    const rs = (Array.isArray(result) ? result : []).slice(0, 6).map(clip);
    job.dry_runs = [...job.dry_runs, {at, by: `${who} (app)`, results: rs}];
    job.history.push({at, what: 'dry run from the app', by: who});
    if (rs.length && rs.every(r => r.result === 'passed')) job.status = 'dry_run_passed';
    else if (rs.some(r => r.result === 'refused')) job.status = 'dry_run_refused';
  } else if (status === 'started') {
    const pt = job.parts.find(p => p.part === part);
    if (!pt) return {ok: false, reason: 'No such part'};
    Object.assign(pt, {started_at: at, started_by: who, door_job_id: String(doorJobId || '').slice(0, 60) || null, started_on: String(printer || pt.printer || '').slice(0, 40)});
    job.status = job.parts.every(p => p.started_at) ? 'started' : 'partly_started';
    job.history.push({at, what: `${pt.part_name} sent to ${pt.started_on} by a person in Gabe's app`, by: who});
  } else if (status === 'dismissed') {
    job.status = 'dismissed';
    job.history.push({at, what: 'dismissed in Gabe\'s app', by: who});
  } else return {ok: false, reason: 'status must be tested, started or dismissed'};
  await store.put(job);
  return {ok: true, job};
}
