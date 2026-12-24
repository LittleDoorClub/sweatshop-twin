// LIVE pictures of the shop's Wyze cameras in the SWEATSHOP twin (Build 19, both versions; added 19 Dec 2026 by
// the Wyze session). Anthony, 19 Dec 2026: "Yes, set it up" (see the camera live in the SWEATSHOP app, behind
// sign-in), and later: "I would like both cameras to work properly in the app."
// Anthony, 19 Dec 2026 (summary): his version and Gabe's are identical except printer control, so this file
// runs the same way in both.
//
// The site's own Worker serves /cam/* only to a signed-in person on the "Gabe and Anthony only" list and passes
// it through a private Cloudflare Tunnel to the camera link (wyze bridge -> go2rtc):
//   <base>/status       {"ok":true,"streaming":true} when the camera is reachable
//   <base>/stream.m3u8  HLS (iPhone / Safari)       <base>/stream.mp4  live MP4 (Chrome, Android)
//   <base>/frame.jpeg   one still picture
//   /cam/login          sign-in page, then back to the twin
// base is /cam for camera 1 ("SkyView 1", the Wyze Bulb Cam) and /cam/2 for camera 2 ("Sky Cam 2").
// Where /cam/ does not exist (local copy, claude.ai page) nothing live is shown.
//
// Two ways to show the picture, at the same time until the video plays (19 Dec 2026 fix: on Anthony's iPhone app
// the video never started):
//   1. still pictures, fetched by the page itself, one after another (about 1-2 a second). They start as soon
//      as the camera answers and work in every app, because the page's own requests carry the sign-in;
//   2. the video (HLS on Apple, MP4 elsewhere). When it plays, the still pictures stop.
const returned=location.hash==='#skyview';
const ROOT = new URL('../cam/', import.meta.url).href.replace(/\/$/, '');

export function attachSkyViewLive(panelEl, {base = ROOT, name = 'SkyView 1', liveTitle = 'Wyze Bulb Cam · LIVE from the shop', simulation = true} = {}) {
  const simTog = simulation ? 'Show simulation' : null;  // Sky Cam 2 has no simulation to switch to
  const box = panelEl.querySelector('.wbc-video');
  const sub = panelEl.querySelector('.wbc-title small');
  const badge = panelEl.querySelector('.wbc-badge');
  if (!box) return {start() {}, stop() {}, state: () => 'none'};
  const simText = sub?.textContent || '';

  const video = document.createElement('video');
  video.className = 'wbc-live-video';
  Object.assign(video, {muted: true, autoplay: true, playsInline: true, disablePictureInPicture: true});
  video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
  video.hidden = true;
  const still = document.createElement('img');
  still.className = 'wbc-live-still'; still.alt = `${name}, live picture`; still.hidden = true; still.decoding = 'async';
  box.append(still, video);

  const bar = document.createElement('div');
  bar.className = 'wbc-livebar wbc-skylive';
  bar.innerHTML = '<span class="wbc-skylive-msg" role="status"></span>' +
    '<a class="wbc-btn" data-live="signin" hidden>Sign in for cameras</a>' +
    '<button class="wbc-btn" data-live="toggle" hidden></button>';
  // Inside the picture, so it can never be pushed under the phone's bottom menu bar (19 Dec 2026 fix).
  box.append(bar);
  bar.hidden = true;
  const msg = bar.querySelector('.wbc-skylive-msg');
  const signin = bar.querySelector('[data-live="signin"]');
  const toggle = bar.querySelector('[data-live="toggle"]');
  signin.href = `${ROOT}/login?back=${encodeURIComponent(location.pathname)}`;
  // Leaving for the sign-in page must be a whole-page visit (Cloudflare's sign-in page cannot sit in a frame).
  signin.addEventListener('click', e => { e.preventDefault(); location.assign(signin.href); });

  let request=null, watchdog=0;
  let state = 'idle', wanted = false, preferSim = false, retry = 0, timer = 0, videoTries = 0, run = 0, shown = 'none', lastUrl = '';
  const show = (text, {sign = false, tog = null} = {}) => {
    bar.hidden = !text && !sign && !tog;
    msg.textContent = text || '';
    signin.hidden = !sign;
    toggle.hidden = !tog; if (tog) toggle.textContent = tog;
    bar.classList.toggle('wbc-skylive-big', sign || /offline|dropped|Connecting|Waking/.test(text || ''));
  };
  // What the box shows: 'none' (simulation or a note), 'still' (still pictures) or 'video'.
  const showMode = mode => {
    shown = mode;
    video.hidden = mode !== 'video'; still.hidden = mode !== 'still';
    box.classList.toggle('wbc-is-live', mode !== 'none');
    if (sub) sub.textContent = mode !== 'none' ? liveTitle : simText;
    if (badge) badge.dataset.live = mode !== 'none' ? '1' : '';
  };
  toggle.addEventListener('click', () => {
    preferSim = !preferSim;
    if (preferSim) { halt(); showMode('none'); show('Showing the simulation.', {tog: 'Show live'}); }
    else start();
  });

  function stopVideo() {
    if (video.getAttribute('src')) { video.pause(); video.removeAttribute('src'); video.load(); }
  }
  function halt() {
    run++;request?.abort();clearTimeout(timer);clearTimeout(watchdog);stopVideo();
    if(lastUrl){URL.revokeObjectURL(lastUrl);lastUrl='';still.removeAttribute('src')}
    if(!wanted)videoTries=0;
  }
  async function probe() {
    try {
      const r = await fetch(`${base}/status`, {signal:AbortSignal.any([request.signal,AbortSignal.timeout(8000)]), credentials: 'same-origin', redirect: 'manual', cache: 'no-store'});
      box.dataset.preview=String(r.headers.get('X-Camera-Preview')==='1');
      if (r.type === 'opaqueredirect' || r.status === 401) return 'signin';
      if (r.status === 403) return 'forbidden';
      if (r.status >= 500) return 'offline';
      if (r.status === 404 || !(r.headers.get('content-type') || '').includes('json')) return 'none';
      const j = await r.json().catch(() => null);
      return j && j.ok ? 'ok' : 'offline';
    } catch { return 'offline'; }
  }

  // 1. Still pictures, until the video plays (or for good, if the video can't play in this app).
  async function stills(id) {
    let misses = 0;
    while (wanted && !preferSim && id === run && shown !== 'video') {
      try {
        const r = await fetch(`${base}/frame.jpeg?t=${Date.now()}`, {credentials: 'same-origin', cache: 'no-store', redirect:'manual',signal:AbortSignal.any([request.signal,AbortSignal.timeout(12000)])});
        if (id !== run || shown === 'video') return;
        if(r.type==='opaqueredirect'||r.status===401||r.status===403){
          halt();showMode('none');state='signin';show(name+' · Private camera',{sign:true});return;
        }
        if (!r.ok || !(r.headers.get('content-type') || '').includes('image')) throw new Error('no picture');
        const pic = await r.blob();
        if (pic.size < 1000) throw new Error('empty picture');
        const url = URL.createObjectURL(pic);
        const decoded=new Image();decoded.src=url;
        try{await decoded.decode()}catch(e){URL.revokeObjectURL(url);throw e}
        if (id !== run || shown === 'video'){URL.revokeObjectURL(url);return}
        still.src=url;
        if(lastUrl)URL.revokeObjectURL(lastUrl);
        lastUrl=url;
        misses = 0; retry = 0;
        if (shown !== 'still') { showMode('still'); state = 'live'; show(`LIVE · ${name}`, {tog: simTog}); }
        await new Promise(ok => setTimeout(ok, 350));
      } catch {
        if (id !== run) return;
        if (shown==='video')return;
        if (++misses >= 3) {
          // A waking camera can return empty JPEGs for several seconds before video starts.
          if (!video.hasAttribute('src')) { onFail(); return; }
          if (misses === 3) { showMode('none'); state='waiting'; show('Waiting for a picture…'); }
        }
        await new Promise(ok => setTimeout(ok, 1500));
      }
    }
  }

  async function start() {
    halt();
    wanted = true;
    if (preferSim) return;
    const id = run; request=new AbortController(); showMode('none');show('Connecting…');
    state = 'checking';
    const p = await probe();
    if (!wanted || preferSim || id !== run) return;
    state = p;
    if (p === 'none') { showMode('none'); show(simulation ? 'Simulation · No live connection' : name+' · No live connection'); return; }
    if (p === 'forbidden') {showMode('none');show(name+' · Check account access', {sign:true});return;}
    if (p === 'signin') {
      showMode('none');
      signin.textContent=returned?'Sign in again':'Sign in for cameras';
      show(returned?`${name} · Sign-in incomplete`:`${name} · Private camera`, {sign:true});
      return;
    }
    if (p === 'offline') {
      showMode('none');
      show(`${name} · Offline. Retrying in 30 seconds.`);
      timer = setTimeout(() => wanted && start(), 30000);
      return;
    }
    if (shown === 'none') show(`Waking up ${name}… (up to 30 seconds)`, {tog: simTog});
    else state = 'live';  // a picture is already showing (restart after a video error)
    void stills(id);
    // 2. The video: Apple's own HLS player on iPhone / iPad / Safari, the live MP4 everywhere else. If it does
    // not play within 40 s, the other kind is tried once; after that the still pictures carry on alone.
    if (videoTries >= 2) return;
    const apple = /Apple/.test(navigator.vendor || '') && video.canPlayType('application/vnd.apple.mpegurl');
    const kind = (apple ? 1 : 0) ^ (videoTries % 2) ? 'stream.m3u8' : 'stream.mp4';
    video.src = `${base}/${kind}?t=${Date.now()}`;
    video.play().catch(() => {});
    timer = setTimeout(() => { if (wanted && id === run && shown !== 'video') { videoTries++; stopVideo(); if (videoTries < 2) start(); } }, 40000);
  }
  video.addEventListener('playing', () => {
    if(!wanted||!video.hasAttribute('src'))return;clearTimeout(timer); retry = 0; videoTries = 0; state = 'live';
    showMode('video'); show(`LIVE · ${name}`, {tog: simTog});
  });
  const onFail = () => {
    if (!wanted || preferSim) return;
    halt(); videoTries=0; showMode('none');state='offline';
    retry = Math.min(retry + 1, 6);
    show('Live picture dropped; trying again…', {tog: simTog});
    timer = setTimeout(() => wanted && start(), 2000 * retry);
  };
  video.addEventListener('error', () => {
    if (!wanted || !video.getAttribute('src')) return;
    stopVideo(); videoTries++;
    if (shown === 'video') { showMode('none'); start(); }  // the video dropped: start again
    else if (videoTries < 2) start();                       // try the other kind; the still pictures keep going
  });
  const resetWatch=()=>{clearTimeout(watchdog);if(wanted&&shown==='video')watchdog=setTimeout(()=>{if(wanted&&shown==='video')start()},12000)};
  video.addEventListener('playing',resetWatch);
  video.addEventListener('timeupdate',resetWatch);
  video.addEventListener('ended', () => { if (wanted && shown === 'video') { showMode('none'); start(); } });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (wanted) {halt();showMode('none');videoTries=0;} }
    else if (wanted) start();
  });

  const checkAgain=()=>{if(wanted&&!document.hidden&&['none','signin','forbidden','offline'].includes(state))start()};
  window.addEventListener('online',checkAgain);
  window.addEventListener('pageshow',checkAgain);
  window.addEventListener('focus',checkAgain);
  return {
    start() { if (!wanted) start(); },
    retry(){if(wanted){videoTries=0;start()}},
    stop() { wanted = false; halt(); showMode('none'); show(''); state = 'idle'; },
    state: () => state,
    mode: () => shown,
    video,
  };
}
