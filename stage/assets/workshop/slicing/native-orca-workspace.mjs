// The remote host owns the desktop session and the official Orca sign-in.
// The Twin fetches only its owner-protected address, never credentials.
let activeDialog = null;

export async function openNativeOrca({openSlicer} = {}) {
  if (activeDialog) return;
  const dialog = document.createElement('dialog');
  activeDialog = dialog;
  dialog.className = 'native-orca';
  dialog.setAttribute('aria-label', 'OrcaSlicer desktop');
  dialog.innerHTML = '<header><strong>OrcaSlicer</strong><button type="button" data-twin-slicer hidden>Twin slicer</button><button type="button" aria-label="Close OrcaSlicer">×</button></header><main><p role="status">Opening your private desktop…</p></main>';
  const body = dialog.querySelector('main'), status = body.querySelector('p');
  const twinSlicer = dialog.querySelector('[data-twin-slicer]');
  if (openSlicer) {
    twinSlicer.hidden = false;
    twinSlicer.onclick = () => { dialog.close(); openSlicer(); };
  }
  let hosted = false;
  const cancel = new AbortController();
  const timeout = setTimeout(() => cancel.abort(), 5000);
  dialog.querySelector('[aria-label="Close OrcaSlicer"]').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    clearTimeout(timeout);
    cancel.abort();
    if (hosted) void fetch('/orca-desktop/checkpoint?now=1', {method:'POST', credentials:'same-origin', keepalive:true}).catch(() => {});
    dialog.remove();
    activeDialog = null;
  }, {once:true});
  document.body.append(dialog);
  dialog.showModal();
  try {
    const response = await fetch('/api/orca-workspace', {credentials:'same-origin', cache:'no-store',
      signal:cancel.signal});
    if (response.status === 403) {
      status.textContent = 'To open a private OrcaSlicer desktop, use your approved Cozy Twin or LIVE Printers account.';
      return;
    }
    const data = response.ok ? await response.json() : null;
    const url = data?.available ? new URL(data.url) : null;
    hosted = url?.origin === location.origin && url.pathname === '/orca-desktop/';
    if (!url || url.protocol !== 'https:' || (!hosted && url.origin === location.origin) || url.username || url.password || url.search || url.hash) {
      throw new Error('Workspace unavailable');
    }
    if (cancel.signal.aborted || !dialog.open) return;
    const frame = document.createElement('iframe');
    frame.title = 'Private OrcaSlicer desktop';
    frame.referrerPolicy = 'no-referrer';
    // The same-origin desktop is first-party noVNC code. Firefox and Orca run as pixels inside the cloud VM.
    if (!hosted) frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-downloads');
    frame.src = url.href;
    body.replaceChildren(frame);
  } catch {
    if (!dialog.open) return;
    status.textContent = 'Your private OrcaSlicer desktop is unavailable. You can still slice in the Twin.';
  } finally {
    clearTimeout(timeout);
  }
}
