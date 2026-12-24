// "Your OrcaSlicer settings" (Gabe's copy only; 20 Dec 2026, cloud-slicer side session).
// Orchestrator 3 relaying Anthony, 20 Dec 2026 (summary): a place in Gabe's app where Gabe signs in to his OrcaSlicer account
// once and stays signed in, so slicing uses his own settings; Gabe types his own sign-in and we never handle his password.
// He signs in on OrcaSlicer's own page (Orca Cloud "External App Pairing", read only). Until Orca Cloud issues SWEATSHOP's
// app id, the screen says so, and his settings come from his own sliced files, his exported bundle, or the sync helper.
// Talks only to /api/slicer/v1/settings on Gabe's own site; the practice site has no such address.
const BASE = '/api/slicer/v1/settings';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const when = iso => { try { return new Date(iso).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}); } catch { return ''; } };
const CSS = `
.gset{position:fixed;inset:0;z-index:60;background:#f2f3f4;color:#303a3c;display:flex;flex-direction:column;font:15px/1.4 system-ui,sans-serif}
.gset header{display:flex;align-items:center;gap:8px;padding:10px 14px;background:#fff;border-bottom:1px solid #cecece}
.gset header b{flex:1;font-size:17px}
.gset main{flex:1;overflow:auto;padding:12px 14px 24px}
.gset section{background:#fff;border:1px solid #cecece;border-radius:10px;padding:12px;margin:0 0 12px}
.gset h4{margin:0 0 6px;font-size:15px}
.gset p{margin:4px 0}
.gset .row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px}
.gset button{min-height:44px;padding:0 14px;border-radius:8px;border:1px solid #cecece;background:#fff;color:#303a3c;font:inherit}
.gset button.main{background:#009688;border-color:#009688;color:#fff;font-weight:600}
.gset .code{font:700 26px/1.2 ui-monospace,monospace;letter-spacing:3px;margin:6px 0}
.gset .ok{color:#00796b}.gset .warn{color:#b26a00}
.gset section.ok{border-color:#009688}.gset section.warn{border-color:#e0a030}
.gset table{width:100%;border-collapse:collapse;font-size:13px}
.gset td{padding:4px;border-top:1px solid #e3e3e3;vertical-align:top}
.gset small{color:#6b6b6b}`;

export async function openGabeSettings() {
  if (!document.getElementById('gset-css')) { const st = document.createElement('style'); st.id = 'gset-css'; st.textContent = CSS; document.head.append(st); }
  const el = document.createElement('div'); el.className = 'gset'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Your OrcaSlicer settings');
  el.innerHTML = '<header><b>Your OrcaSlicer settings</b><button type="button" data-done>Done</button></header><main><p>Loading…</p></main>';
  document.body.append(el);
  const main = el.querySelector('main');
  let polling = 0;
  el.querySelector('[data-done]').addEventListener('click', () => { clearTimeout(polling); el.remove(); });
  const call = async (path, opt = {}) => {
    const r = await fetch(BASE + path, {credentials: 'same-origin', ...opt});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || `Not available (${r.status}).`);
    return j;
  };

  function render(s, extra = '') {
    const o = s.orca || {}, pack = s.pack;
    const account = !o.ready
      ? `<p class="warn">${esc(o.whyNotReady)}</p><p><small>Until then your settings come from your own sliced files, a preset bundle you upload here, or the sync helper on your computer.</small></p>`
      : o.signedIn
        ? `<p class="ok">Signed in: ${esc(o.account || 'Orca Cloud account')}</p><p><small>Since ${esc(when(o.pairedAt))}${o.lastSync ? ` · last checked ${esc(when(o.lastSync))}` : ''}</small></p>
           ${o.lastError ? `<p class="warn">${esc(o.lastError)}</p>` : ''}
           <div class="row"><button type="button" class="main" data-sync>Get my latest settings</button><button type="button" data-signout>Sign out</button></div>`
        : `<p>Sign in once on OrcaSlicer's own page. This app gets read-only access to your saved presets and never sees your password.</p>
           <div class="row"><button type="button" class="main" data-pair>Sign in to OrcaSlicer</button></div>`;
    const types = pack ? Object.entries(pack.types).map(([k, t]) => `<tr><td><b>${esc(t.label || k)}</b>${t.use ? '' : ' <span class="warn">not used</span>'}<br><small>${esc((t.printers || []).join(', '))}</small></td>
      <td>${t.use ? `${esc(t.machine.name)}<br>${Object.entries(t.processes).map(([v, p]) => `${v === t.defaultProcess ? '<b>' : ''}${esc(p.name)}${v === t.defaultProcess ? '</b>' : ''}`).join('<br>')}<br>${esc(t.filaments?.[t.defaultFilament]?.name || '')}` : esc(t.why || '')}</td></tr>`).join('') : '';
    main.innerHTML = `${extra}
      <section><h4>OrcaSlicer account</h4>${account}</section>
      <section><h4>Settings used when you tap Slice</h4>${pack
        ? `<p>Version ${esc(pack.version)} · from ${esc(pack.source)} · ${esc(when(pack.since))}</p><table>${types}</table>`
        : '<p class="warn">No settings saved yet: slices use the shop rules (5% gyroid, 2 walls, 3 top / 3 bottom, textured PEI).</p>'}
        <div class="row"><button type="button" data-upload>Upload a preset bundle</button><input type="file" accept=".zip,.orca_printer,.orca_filament,.bbscfg,.bbsflmt,.json,.3mf" hidden></div>
        <p><small>OrcaSlicer: File › Export › Export Preset Bundle, then upload the file here.</small></p></section>
      ${s.history?.length > 1 ? `<section><h4>Earlier versions</h4>${s.history.slice(1, 6).map(h => `<div class="row"><span>${esc(h.version)} · ${esc(h.source)} · ${esc(when(h.at))}</span><button type="button" data-use="${esc(h.version)}">Use this one</button></div>`).join('')}</section>` : ''}`;
    main.querySelector('[data-pair]')?.addEventListener('click', pair);
    main.querySelector('[data-sync]')?.addEventListener('click', () => act(() => call('/orca/sync', {method: 'POST'}), 'Checked your OrcaSlicer account.'));
    main.querySelector('[data-signout]')?.addEventListener('click', () => act(() => call('/orca/signout', {method: 'POST'}), 'Signed out. Slices keep your last saved settings.'));
    main.querySelectorAll('[data-use]').forEach(b => b.addEventListener('click', () => act(() => call('/use', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({version: b.dataset.use})}), 'Switched back.')));
    const input = main.querySelector('input[type=file]');
    main.querySelector('[data-upload]').addEventListener('click', () => input.click());
    input.addEventListener('change', () => input.files[0] && act(async () => {
      const f = input.files[0];
      const body = /\.(zip|orca_printer|orca_filament|bbscfg|bbsflmt)$/i.test(f.name) ? f : await zipOne(f);
      return call('/import', {method: 'POST', headers: {'Content-Type': 'application/zip'}, body});
    }, 'Your settings were saved. The next slice uses them.'));
  }
  async function act(fn, done) {
    main.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try { await fn(); render(await call(''), `<section class="ok">${esc(done)}</section>`); }
    catch (e) { render(await call('').catch(() => ({})), `<section class="warn">⚠ ${esc(e.message)}</section>`); }
  }
  async function pair() {
    let p;
    try { p = await call('/orca/pair', {method: 'POST'}); } catch (e) { return render(await call(''), `<section class="warn">⚠ ${esc(e.message)}</section>`); }
    const link = p.verificationUriComplete || p.verificationUri;
    main.innerHTML = `<section><h4>Sign in to OrcaSlicer</h4><p>1. Open OrcaSlicer's sign-in page:</p>
      <div class="row"><a href="${esc(link)}" target="_blank" rel="noopener"><button type="button" class="main">Open OrcaSlicer sign-in</button></a></div>
      <p>2. Sign in there and approve <b>SWEATSHOP</b>. If it asks for a code, type:</p><div class="code">${esc(p.userCode)}</div>
      <p><small>This screen updates by itself when you are done (the code works for ${Math.round((p.expiresIn || 600) / 60)} minutes).</small></p></section>`;
    const tick = async () => {
      let r; try { r = await call('/orca/pair'); } catch { r = {status: 'pending'}; }
      if (r.status === 'pending') { polling = setTimeout(tick, Math.max(5, p.interval || 5) * 1000); return; }
      render(r.orca ? r : await call(''), r.status === 'done' ? '<section class="ok">Signed in. Your OrcaSlicer settings are saved for slicing.</section>'
        : `<section class="warn">⚠ ${r.status === 'denied' ? 'The sign-in was not approved.' : 'The sign-in timed out. Tap Sign in to OrcaSlicer to try again.'}</section>`);
    };
    polling = setTimeout(tick, Math.max(5, p.interval || 5) * 1000);
  }
  // one preset file (.json or .3mf) -> a zip with that one file (store only, no compression)
  async function zipOne(file) {
    const data = new Uint8Array(await file.arrayBuffer()), name = new TextEncoder().encode(file.name.replace(/[^\w.() -]/g, '_'));
    let c = ~0; for (const b of data) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } c = ~c >>> 0;
    const h = (sig, extra) => { const v = new DataView(new ArrayBuffer(extra)); v.setUint32(0, sig, true); return v; };
    const loc = h(0x04034b50, 30); loc.setUint16(4, 20, true); loc.setUint32(14, c, true); loc.setUint32(18, data.length, true); loc.setUint32(22, data.length, true); loc.setUint16(26, name.length, true);
    const cen = h(0x02014b50, 46); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint32(16, c, true); cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true); cen.setUint16(28, name.length, true);
    const end = h(0x06054b50, 22); end.setUint16(8, 1, true); end.setUint16(10, 1, true); end.setUint32(12, 46 + name.length, true); end.setUint32(16, 30 + name.length + data.length, true);
    return new Blob([loc, name, data, cen, name, end], {type: 'application/zip'});
  }
  try { render(await call('')); } catch (e) { main.innerHTML = `<section class="warn">⚠ ${esc(e.message)}</section>`; }
}
