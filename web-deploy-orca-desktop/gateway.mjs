function orcaWorkspaceIdentity(env, email) {
  if (!email) return null;
  const identity = email.toLowerCase();
  if (identity === env.ORCA_PERSONAL_EMAIL?.trim().toLowerCase()) return 'anthony';
  const owners = (env.ORCA_WORKSPACE_EMAILS || '').toLowerCase().split(',').map(value => value.trim());
  return owners.includes(identity) ? 'gabe' : null;
}

function orcaDesktopBinding(env, workspace) {
  if (workspace === 'anthony') return env.ORCA_PERSONAL_DESKTOP;
  if (workspace === 'gabe') return env.ORCA_DESKTOP;
  return null;
}

// This Gateway authenticates every request, including the desktop socket upgrade.
export function orcaDesktopRoute(request, env, email, protection = {}) {
  const desktop = orcaDesktopBinding(env, orcaWorkspaceIdentity(env, email));
  if (!desktop) {
    return new Response('Not found', {status:404, headers:protection});
  }
  const url = new URL(request.url);
  const socket = request.headers.get('Upgrade')?.toLowerCase() === 'websocket';
  if (request.headers.get('Sec-Fetch-Site') === 'cross-site' ||
      ((socket || request.method === 'POST') && request.headers.get('Origin') !== url.origin)) {
    return new Response('Forbidden', {status:403, headers:protection});
  }
  const headers = new Headers();
  if (socket) {
    for (const key of ['Upgrade','Connection','Origin','Sec-WebSocket-Key','Sec-WebSocket-Version','Sec-WebSocket-Protocol']) {
      const value = request.headers.get(key);
      if (value) headers.set(key, value);
    }
  }
  return desktop.fetch(new Request(url, {method:request.method, headers}));
}

// An external URL remains a supported fallback. The hosted desktop uses the existing app sign-in.
export function orcaWorkspaceRoute(request, env, email, headers = {}) {
  const json = (data, status = 200) => Response.json(data, {status, headers:{...headers, 'Cache-Control':'private, no-store'}});
  if (request.method !== 'GET') return json({error:'GET only'}, 405);
  const identity = orcaWorkspaceIdentity(env, email);
  if (orcaDesktopBinding(env, identity)) return json({available:true, url:new URL('/orca-desktop/', request.url).href});
  if (identity !== 'gabe') return json({available:false}, 403);
  try {
    const workspace = new URL(env.ORCA_WORKSPACE_URL);
    if (workspace.protocol !== 'https:' || workspace.origin === new URL(request.url).origin ||
      workspace.username || workspace.password || workspace.search || workspace.hash) return json({available:false});
    return json({available:true, url:workspace.href});
  } catch { return json({available:false}); }
}
