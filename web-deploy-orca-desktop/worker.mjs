import {DurableObject, WorkerEntrypoint} from 'cloudflare:workers';
import desktop from './desktop.html';
import css from './desktop.css';
import CLIENT from './dist/client.txt';

const IDLE_MS = 120000;
const BACKUP_INTERVAL_MS = 30000;
const MAX_PROFILE_BYTES = 32 * 1024 * 1024;
const PROFILE_KEYS = new Map([
  ['gabe', 'native-orca-profile-v1.tar.gz'],
  ['anthony', 'anthony/native-orca-profile-v1.tar.gz'],
]);
const DENIED = () => new Response('Not found', {status:404});
const clientHeaders = {
  'Cache-Control':'private, no-store',
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' wss://sweatshop-gabe-b19.littledoorclub.workers.dev wss://sweatshop-twin.littledoorclub.workers.dev; frame-ancestors 'self'; base-uri 'none'",
  'Referrer-Policy':'no-referrer',
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'SAMEORIGIN',
};

export default {
  // No workers.dev endpoint, no preview URL. The authenticated Twin Workers are the gateways.
  fetch() { return DENIED(); },
};

export class GabeWorkspace extends WorkerEntrypoint {
  fetch(request) {
    return this.env.DESKTOP.getByName('gabe').fetch(request);
  }
}

export class AnthonyWorkspace extends WorkerEntrypoint {
  fetch(request) {
    return this.env.DESKTOP.getByName('anthony').fetch(request);
  }
}

export class OrcaDesktop extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.profileKey = PROFILE_KEYS.get(ctx.id.name);
    if (!this.profileKey) throw new Error('Unknown OrcaSlicer workspace');
    this.starting = null;
    this.saving = null;
    this.lastCheckpoint = 0;
    if (ctx.container?.running) {
      void ctx.blockConcurrencyWhile(() => ctx.container.setInactivityTimeout(IDLE_MS));
    }
  }

  async waitFor(port, path, attempts) {
    let lastFailure;
    for (let i = 0; i < attempts; i++) {
      try {
        const response = await port.fetch('http://desktop' + path, {signal:AbortSignal.timeout(1000)});
        await response.body?.cancel();
        if (response.ok) return;
        lastFailure = `HTTP ${response.status}`;
      } catch (error) {
        lastFailure = error instanceof Error ? error.message : 'connection failed';
      }
      await scheduler.wait(250);
    }
    throw new Error(`Desktop check ${path} failed: ${lastFailure}`);
  }

  async launch() {
    const container = this.ctx.container;
    const password = this.env.ORCA_KEYRING_PASSWORD;
    if (typeof password !== 'string' || password.length < 32) throw new Error('Workspace credential store is unavailable');
    // Cloudflare may need a moment to reallocate the VM after it goes idle.
    for (let attempt = 0; ; attempt++) {
      try {
        if (!container.running) {
          container.start({enableInternet:true, env:{
            ORCA_KEYRING_PASSWORD:password, XDG_RUNTIME_DIR:'/home/gabe/.config',
          }});
          await container.setInactivityTimeout(IDLE_MS);
        }
        break;
      } catch (error) {
        if (attempt === 19) throw error;
        await scheduler.wait(500);
      }
    }
    const internal = container.getTcpPort(8080);
    await this.waitFor(internal, '/health', 100);
    // A successful health check can be followed by a transient connection loss.
    // Initialize is idempotent, so a lost response can be retried safely.
    try {
      await this.waitFor(internal, '/ready', 4);
      return;
    } catch {
      // The HTTP server starts before the desktop session is initialized.
    }
    const profile = await this.env.PROFILE.get(this.profileKey);
    if (profile && profile.size > MAX_PROFILE_BYTES) throw new Error('Desktop profile exceeds its limit');
    const data = profile ? await profile.arrayBuffer() : undefined;
    for (let attempt = 0; ; attempt++) {
      let result;
      try {
        result = await internal.fetch('http://desktop/initialize', {
          method:'POST', body:data, signal:AbortSignal.timeout(6000),
        });
      } catch (error) {
        if (attempt === 4) throw error;
        await scheduler.wait(500);
        continue;
      }
      await result.body?.cancel();
      if (!result.ok) throw new Error(`Desktop initialization failed (HTTP ${result.status})`);
      break;
    }
    await this.waitFor(internal, '/ready', 140);
  }

  async checkpoint(force) {
    if (!force && Date.now() - this.lastCheckpoint < BACKUP_INTERVAL_MS) return;
    if (!this.ctx.container.running) throw new Error('Desktop is stopped');
    const response = await this.ctx.container.getTcpPort(8080).fetch('http://desktop/checkpoint', {
      signal:AbortSignal.timeout(7000),
    });
    const size = Number(response.headers.get('content-length'));
    if (!response.ok || size <= 0 || size > MAX_PROFILE_BYTES) {
      await response.body?.cancel();
      throw new Error(`Desktop checkpoint failed (HTTP ${response.status})`);
    }
    const profile = await response.arrayBuffer();
    if (profile.byteLength !== size) throw new Error('Incomplete desktop profile');
    await this.env.PROFILE.put(this.profileKey, profile, {httpMetadata:{contentType:'application/gzip'}});
    this.lastCheckpoint = Date.now();
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === '/orca-desktop/' && request.method === 'GET') {
      return new Response(desktop, {headers:{...clientHeaders, 'Content-Type':'text/html; charset=utf-8'}});
    }
    if (path === '/orca-desktop/desktop.css' && request.method === 'GET') {
      return new Response(css, {headers:{...clientHeaders, 'Content-Type':'text/css; charset=utf-8'}});
    }
    if (path === '/orca-desktop/client.mjs' && request.method === 'GET') {
      return new Response(CLIENT, {headers:{...clientHeaders, 'Content-Type':'text/javascript; charset=utf-8'}});
    }
    if (path === '/orca-desktop/checkpoint' && request.method === 'POST') {
      const force = url.searchParams.get('now') === '1';
      try {
        if (force && this.saving) await this.saving.catch(() => {});
        this.saving ??= this.checkpoint(force).finally(() => { this.saving = null; });
        await this.saving;
        return new Response(null, {status:204});
      } catch (error) {
        console.error('Orca desktop checkpoint:', error instanceof Error ? error.message : 'Unknown error');
        return new Response('Desktop save unavailable', {status:503, headers:clientHeaders});
      }
    }

    const socket = path === '/orca-desktop/socket' && request.headers.get('Upgrade')?.toLowerCase() === 'websocket';
    if (request.method !== 'GET' || !socket) return DENIED();
    try {
      this.starting ??= this.launch().finally(() => { this.starting = null; });
      await this.starting;
      url.protocol = 'http:';
      url.host = 'desktop';
      url.pathname = '/websockify';
      url.search = '';
      const forwarded = new Request(url, request);
      forwarded.headers.delete('host');
      return await this.ctx.container.getTcpPort(6080).fetch(forwarded);
    } catch (error) {
      console.error('Orca desktop connection:', error instanceof Error ? error.message : 'Unknown error');
      return new Response('Desktop unavailable', {status:503, headers:clientHeaders});
    }
  }
}
