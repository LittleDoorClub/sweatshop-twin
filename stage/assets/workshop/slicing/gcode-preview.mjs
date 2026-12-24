// Draws a parsed G-code (see gcode-parse.mjs) as a top-down layer-by-layer picture, like the Preview tab of
// OrcaSlicer: colour by feature, a layer slider, a play button. Plain canvas, no libraries. 20 Dec 2026 (Claude).
// fill: true makes the picture fill its box (used by the one-screen OrcaSlicer Preview); otherwise its height follows the print.
import {FEATURE_COLORS} from './gcode-parse.mjs';

export function mountGcodePreview(root, parsed, {bed = [256, 256], title = '', theme = 'dark', startLayer = null, fill = false} = {}) {
  const T = theme === 'light' ? {bg: '#f2f4f4', dim: '#b4bfc1', bed: '#c3cccd'} : {bg: '#1b2127', dim: '#8b95a1', bed: '#3a4650'};
  const N = parsed.layers.length;
  const wrap = document.createElement('div'); wrap.className = 'slc-prev' + (fill ? ' slc-fill' : '');
  const first = startLayer ? Math.min(N, Math.max(1, startLayer)) : N > 3 ? Math.round(N * 0.6) : N;
  wrap.innerHTML = `<div class="slc-prev-stage"><canvas class="slc-canvas" aria-label="Layer preview${title ? ' of ' + title : ''}"></canvas></div>
    <div class="slc-prev-bar"><button type="button" class="slc-play" aria-label="Play layers">▶</button>
    <input class="slc-range" type="range" min="1" max="${N}" value="${first}" aria-label="Layer"><span class="slc-layer-label"></span></div>
    <div class="slc-legend"></div>`;
  root.append(wrap);
  const stage = wrap.querySelector('.slc-prev-stage'), canvas = wrap.querySelector('canvas'), range = wrap.querySelector('.slc-range'),
    label = wrap.querySelector('.slc-layer-label'), play = wrap.querySelector('.slc-play'), legend = wrap.querySelector('.slc-legend');
  legend.innerHTML = parsed.features.filter(f => f !== 'Custom').map(f => `<span><i style="background:${FEATURE_COLORS[f] || '#999'}"></i>${f}</span>`).join('');
  if (fill) Object.assign(canvas.style, {position: 'absolute', left: '0', top: '0'});

  let view = null, dpr = 1, timer = 0;
  const b = parsed.bounds;
  function fit() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const objW = Math.max(10, b.maxX - b.minX), objH = Math.max(10, b.maxY - b.minY), pad = 0.12;
    const w = Math.max(160, stage.clientWidth || 320);
    let h = fill ? Math.max(100, stage.clientHeight || 200) : 0;
    const s = fill ? Math.min(w / (objW * (1 + 2 * pad)), h / (objH * (1 + 2 * pad))) : Math.min(w / (objW * (1 + 2 * pad)), (w * 0.8) / (objH * (1 + 2 * pad)));
    if (!fill) h = Math.round(objH * (1 + 2 * pad) * s);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
    view = {s: s * dpr, ox: cx - w / s / 2, oy: cy + h / s / 2};
  }
  const X = x => (x - view.ox) * view.s, Y = y => (view.oy - y) * view.s;   // G-code Y grows away from you; screen Y grows down
  function drawLayer(ctx, L, alpha, dim) {
    ctx.globalAlpha = alpha; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1, 0.55 * view.s);
    for (const f of Object.keys(L.f)) {
      if (f === 'Custom') continue;
      ctx.strokeStyle = dim ? T.dim : (FEATURE_COLORS[f] || '#999');
      const a = L.f[f]; ctx.beginPath();
      for (let i = 0; i < a.length; i += 4) { ctx.moveTo(X(a[i]), Y(a[i + 1])); ctx.lineTo(X(a[i + 2]), Y(a[i + 3])); }
      ctx.stroke();
    }
  }
  function render() {
    if (!view) fit();
    const idx = Number(range.value) - 1, ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1; ctx.strokeStyle = T.bed; ctx.lineWidth = 1 * dpr; ctx.setLineDash([6 * dpr, 6 * dpr]);
    ctx.strokeRect(X(0), Y(bed[1]), bed[0] * view.s, bed[1] * view.s); ctx.setLineDash([]);
    const from = Math.max(0, idx - 40);
    for (let i = from; i < idx; i++) drawLayer(ctx, parsed.layers[i], 0.28 + 0.4 * (i - from) / Math.max(1, idx - from), true);
    drawLayer(ctx, parsed.layers[idx], 1, false);
    ctx.globalAlpha = 1;
    label.textContent = `Layer ${idx + 1} / ${N} · ${parsed.layers[idx].z.toFixed(2)} mm`;
  }
  range.addEventListener('input', () => { stop(); render(); });
  function stop() { clearInterval(timer); timer = 0; play.textContent = '▶'; }
  play.addEventListener('click', () => {
    if (timer) return stop();
    if (Number(range.value) >= N) range.value = 1;
    play.textContent = '❚❚';
    timer = setInterval(() => { if (Number(range.value) >= N) return stop(); range.value = Number(range.value) + 1; render(); }, Math.max(60, Math.min(400, 6000 / N)));
  });
  // Redraw only when the box really changes size, one frame later (redrawing inside the observer can loop in WebKit).
  let lastW = 0, lastH = 0, raf = 0;
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(entries => {
    const r = entries[0]?.contentRect; const w = Math.round(r?.width || 0), h = fill ? Math.round(r?.height || 0) : 0;
    if (!w || (w === lastW && h === lastH)) return;
    lastW = w; lastH = h; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { fit(); render(); });
  }) : null;
  ro?.observe(fill ? stage : wrap);
  fit(); render();
  return {setLayer(n) { range.value = Math.min(N, Math.max(1, n)); render(); }, play: () => play.click(), destroy() { stop(); cancelAnimationFrame(raf); ro?.disconnect(); wrap.remove(); }, element: wrap};
}
