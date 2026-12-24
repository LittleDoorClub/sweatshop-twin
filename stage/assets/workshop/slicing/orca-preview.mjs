// OrcaSlicer 2.5.4's Preview tab for the twin (kit 3, 21 Dec 2026, Claude).
// Orchestrator 3 relaying Anthony, 20 Dec 2026 (summary): OrcaSlicer in the twin is to be identical to real OrcaSlicer 2.5.4,
// with every feature; the only allowed difference is small adjustments to fit a phone screen.
// What it copies (OrcaSlicer v2.5.4 source, file:line):
//   - the Color Scheme list and every legend (GCodeViewer.cpp:1310-1343 update_by_mode, 4038-5630 render_legend);
//   - Display toggles: tap a Line Type row or an option row (Travel, Wipe, Retract, Unretract, Seams, Filament changes)
//     to hide or show it (GCodeViewer.cpp:4806-4840); Seams start shown, the others hidden (libvgcode Settings.hpp);
//   - the layer slider with two thumbs and the one-layer button (IMSlider.cpp:1290-1330), labels "layer / height";
//   - the move slider inside the top layer (GCodeViewer.cpp:2688 update_moves_slider) and the tool marker;
//   - the tool position window with its properties table and actual speed profile (GCodeViewer.cpp:427-880);
//   - the G-code window under the legend (GCodeViewer.cpp:917-1115), on by default (AppConfig show_gcode_window).
// The numbers come from orca-gcode-processor.mjs, a port of OrcaSlicer's G-code processor. Phone fit: the legend, G-code
// window and position window share the space beside the layer slider and shrink before anything scrolls; text stays 12 px
// or larger and buttons 32 px. The picture is a top-down 2D view (the twin's preview was 2D before this kit too).
import {processGcode, computeRanges, vertexColor, defaultVisibility, VIEW_TYPES, MOVE, ROLE, OPTION, OPTION_COLORS, ROLE_COLORS,
  RANGE_COLORS, DUMMY_COLOR, moveTypeToOption, roleLabel, roleShortLabel, moveLabel, shortTime, timeDhms, formatPercent, formatDistance,
  formatCount, formatWeight, hexToRgb, timeAtVertex} from './orca-gcode-processor.mjs';

// Viewer settings that OrcaSlicer keeps while the app runs (libvgcode Settings, GCodeViewer m_fold, app config).
const session = {view: null, vis: defaultVisibility(), gcodeWin: true, props: false, profile: false, fold: readFold()};
function readFold() { try { return localStorage.getItem('orca-preview:fold') === '1'; } catch { return false; } }
function saveFold() { try { localStorage.setItem('orca-preview:fold', session.fold ? '1' : '0'); } catch { /* private mode */ } }

const cache = new WeakMap();   // result object -> processed data, so each sliced file is read once
const live = new Set();         // the Preview on screen, repainted when View › Show G-code Window is tapped

// View › Show G-code Window (MainFrame.cpp, "Show G-code window in Preview scene."), the same switch as the legend's G-code button
export function toggleGcodeWindow(on = !session.gcodeWin) { session.gcodeWin = !!on; for (const f of live) f(); return session.gcodeWin; }
export const gcodeWindowShown = () => session.gcodeWin;
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const isOptionType = t => t === MOVE.Retract || t === MOVE.Unretract || t === MOVE.Seam || t === MOVE.ToolChange || t === MOVE.ColorChange || t === MOVE.PausePrint || t === MOVE.CustomGCode;
const fmt = (v, d) => Number(v).toFixed(d);

const EYE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8s2.6-5 7-5 7 5 7 5-2.6 5-7 5-7-5-7-5z" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="2.2" fill="currentColor"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8s2.6-5 7-5 7 5 7 5-2.6 5-7 5-7-5-7-5z" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".45"/><path d="M2.5 13.5l11-11" stroke="currentColor" stroke-width="1.4"/></svg>';
const FOLD = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
const UNFOLD = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5l4.5 4.5L6 12.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
const GCODE = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M4.5 5.5h7M4.5 8h5M4.5 10.5h6" stroke="currentColor" stroke-width="1.3"/></svg>';
const ONE_LAYER = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 9.5l6 3 6-3" fill="none" stroke="currentColor" stroke-width="1.3" opacity=".5"/><path d="M2 6.5l6-3 6 3-6 3z" fill="currentColor"/></svg>';

export const PREVIEW_CSS = `
#orcaSlice .opv{position:relative}
#orcaSlice .opv .slc-prev-stage{background:#f2f4f4;touch-action:none}
#orcaSlice .opv canvas.slc-canvas{position:absolute;left:0;top:0}
#orcaSlice .opv-msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:13px system-ui,sans-serif;color:#5f6b6c;text-align:center;padding:12px}
#orcaSlice .opv-msg[hidden]{display:none}
#orcaSlice .opv-side{position:absolute;left:4px;right:50px;top:4px;bottom:4px;display:flex;flex-direction:column;align-items:flex-end;gap:4px;pointer-events:none;min-height:0}
#orcaSlice .opv-side>*{pointer-events:auto}
#orcaSlice .opv-legend{flex:0 1 auto;min-height:40px;max-height:75%;max-width:100%;display:flex;flex-direction:column;background:rgba(255,255,255,.8);border-radius:8px;color:#323a3d;font:12px/1.25 system-ui,sans-serif;box-shadow:0 1px 4px #0002;overflow:hidden}
#orcaSlice .opv-legend.folded{max-height:none;flex:none}
#orcaSlice .opv-lhead{flex:none;display:flex;align-items:center;gap:2px;padding:4px}
#orcaSlice .opv-ib{appearance:none;flex:none;width:32px;height:32px;display:flex;align-items:center;justify-content:center;border:0;border-radius:4px;background:transparent;color:#323a3d;padding:0}
#orcaSlice .opv-ib svg{width:16px;height:16px}
#orcaSlice .opv-ib[aria-pressed=true]{background:#00968822;color:#00675b}
#orcaSlice .opv-combo{appearance:none;flex:1 1 auto;min-width:0;height:32px;display:flex;align-items:center;justify-content:space-between;gap:6px;border:1px solid #c9d1d2;border-radius:4px;background:rgba(255,255,255,.9);color:#323a3d;font:600 12px system-ui,sans-serif;padding:0 8px;white-space:nowrap}
#orcaSlice .opv-combo svg{width:12px;height:12px;flex:none}
#orcaSlice .opv-lbody{flex:1 1 auto;min-height:0;overflow:auto;padding:0 6px 6px;overscroll-behavior:contain;scrollbar-width:thin}
#orcaSlice .opv-lbody[hidden]{display:none}
#orcaSlice .opv-t{border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}
#orcaSlice .opv-t th{font-weight:700;text-align:left;padding:2px 4px 2px 0;border-bottom:1px solid #d9dfdf}
#orcaSlice .opv-t td{padding:2px 4px 2px 0;height:20px}
#orcaSlice .opv-t td:first-child{white-space:normal;padding-left:17px;text-indent:-17px;line-height:15px}
#orcaSlice .opv-t tr[data-tog]{cursor:pointer}
#orcaSlice .opv-t tr.off td:not(.opv-eye){opacity:.4}
#orcaSlice .opv-t tr[data-tog]:focus-visible{outline:2px solid #009688;outline-offset:-2px}
#orcaSlice .opv-sw{display:inline-block;width:12px;height:12px;border-radius:2px;margin-right:5px;vertical-align:-2px;box-shadow:inset 0 0 0 1px #0002}
#orcaSlice .opv-eye{width:18px;padding-right:0!important;color:#5f6b6c}
#orcaSlice .opv-eye svg{width:16px;height:16px;display:block}
#orcaSlice .opv-title{font-weight:700;margin:4px 0 2px}
#orcaSlice .opv-kv{display:grid;grid-template-columns:max-content max-content;gap:0 10px;margin:2px 0;white-space:nowrap;font-variant-numeric:tabular-nums}
#orcaSlice .opv-note{color:#5f6b6c;margin:2px 0;white-space:normal;max-width:240px}
#orcaSlice .opv-list{position:absolute;z-index:6;left:0;right:0;top:0;max-height:100%;overflow:auto;background:#fff;border:1px solid #c9d1d2;border-radius:8px;box-shadow:0 6px 24px #0003;padding:3px;font:12px system-ui,sans-serif;color:#323a3d}
#orcaSlice .opv-list[hidden]{display:none}
#orcaSlice .opv-list button{appearance:none;display:block;width:100%;text-align:left;border:0;border-radius:4px;background:transparent;color:inherit;font:inherit;padding:0 8px;height:var(--opv-item,26px)}
#orcaSlice .opv-list button[aria-selected=true]{background:#009688;color:#fff}
#orcaSlice .opv-gcode{flex:0 1 auto;height:147px;min-height:87px;max-width:100%;overflow:hidden;background:rgba(26,26,26,.8);border-radius:8px;padding:5px 6px;font:12px/15px ui-monospace,Menlo,Consolas,monospace;color:#fff;white-space:pre;box-sizing:border-box}
#orcaSlice .opv-gcode[hidden]{display:none}
#orcaSlice .opv-gl{display:block;overflow:hidden;text-overflow:ellipsis;height:15px;border:1px solid transparent;border-radius:2px;padding:0 2px}
#orcaSlice .opv-gl.cur{border-color:rgb(193,103,55)}
#orcaSlice .opv-gl i{font-style:normal;color:rgb(235,129,67)}
#orcaSlice .opv-gl b{font-weight:400;color:rgb(204,204,0)}
#orcaSlice .opv-gl em{font-style:normal;color:rgb(179,179,179)}
#orcaSlice .opv-pos{flex:0 1 auto;min-height:44px;margin-top:auto;align-self:center;max-width:100%;display:flex;flex-direction:column;background:rgba(255,255,255,.8);border-radius:8px;box-shadow:0 1px 4px #0002;color:#323a3d;font:12px/1.3 system-ui,sans-serif;overflow:hidden}
#orcaSlice .opv-pos[hidden]{display:none}
#orcaSlice .opv-props{flex:1 1 auto;min-height:0;overflow:auto;padding:4px 8px 0;overscroll-behavior:contain}
#orcaSlice .opv-props[hidden]{display:none}
#orcaSlice .opv-props table{border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}
#orcaSlice .opv-props td{padding:1px 10px 1px 0}
#orcaSlice .opv-props td:first-child{color:#009688}
#orcaSlice .opv-prof{display:flex;align-items:center;gap:8px;margin:4px 0}
#orcaSlice .opv-prof button{appearance:none;min-width:52px;height:32px;border:0;border-radius:4px;background:#009688;color:#fff;font:600 12px system-ui,sans-serif}
#orcaSlice .opv-prof button:disabled{opacity:.45}
#orcaSlice .opv-plot{display:block;width:100%;height:96px;background:#2d2d31;border-radius:4px}
#orcaSlice .opv-ptab{border-collapse:collapse;margin:4px 0;font-variant-numeric:tabular-nums}
#orcaSlice .opv-ptab th,#orcaSlice .opv-ptab td{border:1px solid #d9dfdf;padding:1px 8px;text-align:right}
#orcaSlice .opv-ptab tr.int td{background:#0096881f}
#orcaSlice .opv-prow{flex:none;display:flex;align-items:center;gap:4px;padding:2px 8px 2px 2px}
#orcaSlice .opv-axes{white-space:nowrap;font-variant-numeric:tabular-nums}
#orcaSlice .opv-axes span+span{margin-left:8px}
#orcaSlice .opv-x{color:rgb(255,60,91)}#orcaSlice .opv-y{color:rgb(100,200,24)}#orcaSlice .opv-z{color:rgb(47,136,233)}
#orcaSlice .opv-spd{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#orcaSlice .opv-spd span{display:inline-block;min-width:76px}
#orcaSlice .opv-layers{position:absolute;right:2px;top:4px;bottom:4px;width:44px;display:flex;flex-direction:column;align-items:center;gap:4px}
#orcaSlice .opv-vtrack{position:relative;flex:1 1 auto;width:44px;min-height:96px;touch-action:none}
#orcaSlice .opv-vtrack::before{content:"";position:absolute;left:20px;width:4px;top:16px;bottom:16px;border-radius:2px;background:#c9d1d2}
#orcaSlice .opv-vfill{position:absolute;left:20px;width:4px;border-radius:2px;background:#009688}
#orcaSlice .opv-th{position:absolute;left:1px;width:42px;height:32px;margin-top:-16px;display:flex;flex-direction:column;align-items:center;justify-content:center;border:1px solid #009688;border-radius:6px;background:#fff;color:#323a3d;font:600 12px/13px system-ui,sans-serif;font-variant-numeric:tabular-nums;box-sizing:border-box;touch-action:none;cursor:grab}
#orcaSlice .opv-th small{font:12px/13px system-ui,sans-serif}
#orcaSlice .opv-th:focus-visible{outline:2px solid #00675b;outline-offset:1px}
#orcaSlice .opv-th.lo{border-style:dashed}
#orcaSlice .opv-th[hidden]{display:none}
#orcaSlice .opv-layers .opv-ib{background:rgba(255,255,255,.8);box-shadow:0 1px 3px #0002}
#orcaSlice .opv .slc-prev-bar.opv-movebar{flex:none;display:flex;align-items:center;gap:6px;height:34px}
#orcaSlice .opv-htrack{position:relative;flex:1 1 auto;height:34px;min-width:0;touch-action:none}
#orcaSlice .opv-htrack::before{content:"";position:absolute;top:15px;height:4px;left:16px;right:16px;border-radius:2px;background:#c9d1d2}
#orcaSlice .opv-hfill{position:absolute;top:15px;height:4px;left:16px;border-radius:2px;background:#009688}
#orcaSlice .opv-hth{position:absolute;top:1px;width:32px;height:32px;margin-left:-16px;border-radius:50%;border:2px solid #009688;background:#fff;box-sizing:border-box;touch-action:none;cursor:grab}
#orcaSlice .opv-hth:focus-visible{outline:2px solid #00675b;outline-offset:1px}
#orcaSlice .opv-hval{flex:none;min-width:44px;height:24px;line-height:22px;padding:0 6px;border:1px solid #cecece;border-radius:5px;background:#fff;font:12px system-ui,sans-serif;font-variant-numeric:tabular-nums;text-align:center;color:#323a3d;box-sizing:border-box}
#orcaSlice .opv-movebar.off{opacity:.45;pointer-events:none}
#orcaSlice .os-previewpane .os-eng,#orcaSlice .os-previewpane .os-small{font-size:12px}
`;

// ---------------------------------------------------------------------------------------------------------------------
export function mountOrcaPreview(root, result, {bed = [256, 256], title = '', startLayer = null, onLayer = null, text = null} = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'slc-prev slc-fill opv';
  wrap.innerHTML = `<div class="slc-prev-stage"><canvas class="slc-canvas" aria-label="Preview${title ? ' of ' + esc(title) : ''}"></canvas>
    <div class="opv-msg" role="status">Reading the print file…</div>
    <div class="opv-side" hidden>
      <div class="opv-legend" role="region" aria-label="Legend">
        <div class="opv-lhead"><button type="button" class="opv-ib opv-fold"></button><button type="button" class="opv-ib opv-gbtn" title="G-code window" aria-label="G-code window">${GCODE}</button>
          <button type="button" class="opv-combo" aria-haspopup="listbox" aria-label="Color Scheme"><span></span>${FOLD}</button></div>
        <div class="opv-lbody"></div>
      </div>
      <div class="opv-gcode" role="log" aria-label="G-code" hidden></div>
      <div class="opv-pos" hidden><div class="opv-props" hidden></div>
        <div class="opv-prow"><button type="button" class="opv-ib opv-pfold" aria-label="Properties"></button><div><div class="opv-axes"></div><div class="opv-spd"></div></div></div></div>
    </div>
    <div class="opv-layers" hidden><div class="opv-vtrack"><div class="opv-vfill"></div>
      <div class="opv-th hi" role="slider" tabindex="0" aria-orientation="vertical" aria-label="Top layer"></div>
      <div class="opv-th lo" role="slider" tabindex="0" aria-orientation="vertical" aria-label="Bottom layer"></div></div>
      <button type="button" class="opv-ib opv-one" title="One layer mode" aria-label="One layer mode" aria-pressed="false">${ONE_LAYER}</button></div>
  </div>
  <div class="slc-prev-bar opv-movebar off" hidden><div class="opv-htrack"><div class="opv-hfill"></div><div class="opv-hth" role="slider" tabindex="0" aria-label="Moves in the top layer"></div></div><span class="opv-hval">0</span></div>
  <div class="opv-list" role="listbox" aria-label="Color Scheme" hidden></div>`;
  root.append(wrap);
  const $ = s => wrap.querySelector(s);
  const stage = $('.slc-prev-stage'), canvas = $('canvas'), msg = $('.opv-msg'), side = $('.opv-side'), legend = $('.opv-legend'),
    lbody = $('.opv-lbody'), combo = $('.opv-combo'), list = $('.opv-list'), gwin = $('.opv-gcode'), pos = $('.opv-pos'), props = $('.opv-props'),
    layersBox = $('.opv-layers'), vtrack = $('.opv-vtrack'), thHi = $('.opv-th.hi'), thLo = $('.opv-th.lo'), oneBtn = $('.opv-one'),
    bar = $('.opv-movebar'), htrack = $('.opv-htrack'), hth = $('.opv-hth'), hval = $('.opv-hval'), hfill = $('.opv-hfill'), vfill = $('.opv-vfill');
  let D = null, dead = false, raf = 0, ro = null;
  const st = {lower: 0, upper: 0, one: false, move: 0, stops: [], full: [0, 0], enabled: [0, 0], showMarker: false, ranges: null};

  const go = () => {
    if (dead) return;
    try {
      const src = text ?? result?.gcode;
      if (typeof src !== 'string' || !src) { msg.textContent = 'This slice has no print file to show.'; return; }
      D = cache.get(result) || prepare(src);
      if (result && typeof result === 'object') cache.set(result, D);
      if (!D.V.layers.length) { msg.textContent = 'The print file has no layers to show.'; return; }
    } catch (e) { msg.textContent = 'The print file could not be read: ' + (e?.message || e); return; }
    msg.hidden = true; side.hidden = false; layersBox.hidden = false; bar.hidden = false;
    const N = D.V.layers.length;
    st.upper = startLayer ? Math.min(N, Math.max(1, Number(startLayer))) - 1 : N - 1;   // OrcaSlicer opens on the top layer
    st.lower = 0;
    if (session.view == null || !VIEW_TYPES.some(v => v.id === session.view)) session.view = D.P.vertices.usedExtruders.length > 1 ? 'ColorPrint' : 'FeatureType';  // "auto" (GCodeViewer.cpp:1286)
    updateRange(true); paintLegend(); paintLayers(); layout(); draw();
    ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (!dead) { layout(); draw(); } }); }) : null;
    ro?.observe(stage);
  };
  const repaint = () => { if (D) { paintLegend(); refit(); } };
  live.add(repaint);

  // ---------------- view ranges (libvgcode ViewerImpl.cpp:2022 update_view_full_range) ----------------
  function visibleV(i) {
    const V = D.V, t = V.type[i], o = moveTypeToOption(t);
    if (o === -1) return t === MOVE.Extrude ? session.vis.roles[V.role[i]] : false;
    return session.vis.options[o];
  }
  function updateRange(setToMax) {
    const V = D.V, L = V.layers, n = V.count, lo = st.lower, hi = st.upper;
    const tv = session.vis.options[OPTION.Travels], wv = session.vis.options[OPTION.Wipes];
    let a = L[lo] ? L[lo].first : 0;
    while (a < n && (V.layer[a] < lo || !visibleV(a))) a++;
    if (a > 0 && a < n && V.type[a] === MOVE.Extrude) a--;
    if (a >= n) { st.full = [0, 0]; st.enabled = [0, 0]; st.stops = []; st.move = 0; return; }
    if (tv || wv) while (a > 0 && ((tv && V.type[a] === MOVE.Travel) || (wv && V.type[a] === MOVE.Wipe))) a--;
    let b = hi + 1 < L.length ? Math.max(a, L[hi + 1].first) : n;
    while (b < n && V.layer[b] <= hi) b++;
    if (b !== a) b--;
    let r = b; let reduced = false;
    while (r !== a && !visibleV(r)) { r--; reduced = true; }
    if (reduced) b = r;
    if (tv || wv) while (b + 1 < n && ((tv && V.type[b] === MOVE.Travel && V.type[b + 1] === MOVE.Travel) || (wv && V.type[b] === MOVE.Wipe && V.type[b + 1] === MOVE.Wipe))) b++;
    st.full = a !== b ? [a, b] : [0, 0];
    // top layer only (AppConfig seq_top_layer_only = 1): the move slider covers the top layer
    let t = Math.max(a, L[hi].first);
    while (t < n && (V.layer[t] < hi || !visibleV(t))) t++;
    if (t !== a) t--;
    st.enabled = [t, st.full[1]];
    // update_moves_slider (GCodeViewer.cpp:2688): one stop per G-code line
    const stops = [];
    let last = V.gcodeId[t];
    for (let i = t; i <= st.enabled[1]; i++) {
      const g = V.gcodeId[i];
      if (i > t && last === g) { stops[stops.length - 1] = i + 1; continue; }
      last = g; stops.push(i + 1);
    }
    const wasMin = st.move === 0 && st.stops.length > 0;
    const wasMax = st.move >= st.stops.length - 1;
    st.stops = stops;
    if (setToMax) st.move = wasMin && !setToMax ? 0 : Math.max(0, stops.length - 1);
    else st.move = wasMax ? Math.max(0, stops.length - 1) : Math.min(st.move, Math.max(0, stops.length - 1));
    st.ranges = null;
  }
  const curVertex = () => st.stops.length ? st.stops[st.move] - 1 : st.full[1];
  const atEnd = () => curVertex() === st.full[1];

  // ---------------- drawing (top-down; libvgcode update_enabled_entities, Shaders.hpp decode_color) ----------------
  let view = null, dpr = 1, baseKey = '', base = null;
  function layout() {
    const w = Math.max(120, stage.clientWidth), h = Math.max(80, stage.clientHeight);
    gwin.style.height = Math.round(Math.max(87, Math.min(147, 0.3 * h))) + 'px';   // 5 to 9 lines of G-code, about a third of the picture
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    const b = D.bounds, pad = 0.08;
    const objW = Math.max(10, b.maxX - b.minX) * (1 + 2 * pad), objH = Math.max(10, b.maxY - b.minY) * (1 + 2 * pad);
    const r = fitRect(w, h, objW, objH), s = Math.min(r.w / objW, r.h / objH);
    const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
    view = {s: s * dpr, ox: cx - (r.x + r.w / 2) / s, oy: cy + (r.y + r.h / 2) / s};
    wrap.dataset.fit = r.name;
    baseKey = '';
    paintGcode(); paintLayers(); paintMoves();
  }
  // Phone fit: OrcaSlicer draws its legend and G-code window over the 3D view. On a desktop screen most of the model stays
  // in sight; on a phone they would cover it, so the model is drawn in the largest open area beside or below them when that
  // area is big enough (at least 40% of the full-size picture), else over the whole stage as OrcaSlicer does.
  function fitRect(w, h, objW, objH) {
    const aw = Math.max(60, w - 50), full = {name: 'full', x: 0, y: 0, w: aw, h}, reserve = 50;   // 50 px: the position window
    const sr = stage.getBoundingClientRect(), box = el => { if (el.hidden || side.hidden) return null; const r = el.getBoundingClientRect(); return r.height ? {l: r.left - sr.left, t: r.top - sr.top, b: r.bottom - sr.top} : null; };
    const L = box(legend), G = box(gwin), boxes = [L, G].filter(Boolean);
    if (!boxes.length) return full;
    const below = Math.max(...boxes.map(x => x.b)) + 6;
    const cands = [{name: 'below', x: 0, y: below, w: aw, h: h - reserve - below}];
    if (L) cands.push({name: 'left', x: 0, y: 0, w: Math.min(...boxes.map(x => x.l)) - 6, h: h - reserve});
    if (L && G) cands.push({name: 'left', x: 0, y: 0, w: L.l - 6, h: G.t - 6});
    const sc = r => r.w > 40 && r.h > 40 ? Math.min(r.w / objW, r.h / objH) : 0;
    const best = cands.reduce((a, c) => sc(c) > sc(a) ? c : a);
    return sc(best) >= 0.4 * sc(full) ? best : full;
  }
  const refit = () => requestAnimationFrame(() => { if (!dead && D) { layout(); draw(); } });
  const X = x => (x - view.ox) * view.s, Y = y => (view.oy - y) * view.s;
  function colorOf(i, grey) {
    if (grey && D.V.layer[i] < st.upper) return DUMMY_COLOR;
    return vertexColor(D.V, i, session.view, st.ranges, D.toolColors, D.cpLayers);
  }
  function validLine(i) {
    const V = D.V;
    return i + 1 < V.count && (V.x[i + 1] !== V.x[i] || V.y[i + 1] !== V.y[i] || V.z[i + 1] !== V.z[i]) && V.type[i + 1] === V.type[i] && V.type[i] !== MOVE.Seam;
  }
  function drawRange(ctx, from, to, grey) {
    const V = D.V, s = view.s, groups = new Map(), dots = [];
    let layer = V.layer[from];
    const flush = () => {
      for (const [k, p] of groups) { const [c, w] = k.split('|'); ctx.strokeStyle = c; ctx.lineWidth = Number(w); ctx.stroke(p); }
      groups.clear();
      for (const [x, y, c, r] of dots) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill(); }
      dots.length = 0;
    };
    const add = (c, w, x0, y0, x1, y1) => { const k = c + '|' + w; let p = groups.get(k); if (!p) { p = new Path2D(); groups.set(k, p); } p.moveTo(x0, y0); p.lineTo(x1, y1); };
    for (let i = from; i < to; i++) {
      if (V.layer[i] !== layer) { flush(); layer = V.layer[i]; }
      const t = V.type[i];
      const opt = isOptionType(t);
      if (!validLine(i) && !opt) continue;
      if (t === MOVE.Travel) { if (!session.vis.options[OPTION.Travels]) continue; }
      else if (t === MOVE.Wipe) { if (!session.vis.options[OPTION.Wipes]) continue; }
      else if (opt) { if (!session.vis.options[moveTypeToOption(t)]) continue; }
      else if (t === MOVE.Extrude) { if (!session.vis.roles[V.role[i]]) continue; }
      else continue;
      if (opt) { dots.push([X(V.x[i]), Y(V.y[i]), rgb(colorOf(i, grey)), Math.max(2.2 * dpr, 0.3 * s)]); continue; }
      const w = t === MOVE.Extrude ? Math.max(1, Math.round(V.width[i] * s * 4) / 4) : Math.max(1, Math.round(dpr));
      const ca = rgb(colorOf(i, grey)), cb = rgb(colorOf(i + 1, grey));
      const x0 = X(V.x[i]), y0 = Y(V.y[i]), x1 = X(V.x[i + 1]), y1 = Y(V.y[i + 1]);
      if (ca === cb) add(ca, w, x0, y0, x1, y1);
      else { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; add(ca, w, x0, y0, mx, my); add(cb, w, mx, my, x1, y1); }
    }
    flush();
  }
  function draw() {
    if (!D || !view) return;
    if (!st.ranges) st.ranges = computeRanges(D.V, session.vis);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#f2f4f4'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#c3cccd'; ctx.lineWidth = dpr; ctx.setLineDash([6 * dpr, 6 * dpr]);
    ctx.strokeRect(X(0), Y(bed[1]), bed[0] * view.s, bed[1] * view.s); ctx.setLineDash([]);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const [f0, f1] = st.full;
    if (f0 === f1) return;
    let end = curVertex();
    const grey = end !== f1;
    if (isOptionType(D.V.type[end]) && end < D.V.count - 1) end++;
    // Everything below the top layer is cached, so moving the move slider redraws only the top layer.
    const topFirst = Math.min(end, Math.max(f0, D.V.layers[st.upper].first));
    const key = [session.view, session.vis.roles.join(''), session.vis.options.join(''), st.lower, st.upper, grey, canvas.width, canvas.height, f0].join(',');
    if (key !== baseKey) {
      base = base || document.createElement('canvas');
      base.width = canvas.width; base.height = canvas.height;
      const b = base.getContext('2d'); b.clearRect(0, 0, base.width, base.height); b.lineCap = 'round'; b.lineJoin = 'round';
      drawRange(b, f0, topFirst, grey); baseKey = key;
    }
    ctx.drawImage(base, 0, 0);
    drawRange(ctx, topFirst, end, grey);
    if (st.showMarker) {   // the tool marker (GCodeViewer.cpp:2198 render_markers)
      const c = curVertex(), x = X(D.V.x[c]), y = Y(D.V.y[c]), r = 7 * dpr;
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.strokeStyle = '#1b2127'; ctx.lineWidth = 1.5 * dpr;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - r * 0.75, y - r * 1.7); ctx.lineTo(x + r * 0.75, y - r * 1.7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgb(235,129,67)'; ctx.beginPath(); ctx.arc(x, y, 2 * dpr, 0, 2 * Math.PI); ctx.fill();
    }
  }
  function redraw() { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (!dead) draw(); }); }

  // ---------------- legend (GCodeViewer.cpp:4038 render_legend) ----------------
  function paintLegend() {
    const vt = VIEW_TYPES.find(v => v.id === session.view) || VIEW_TYPES[1];
    combo.querySelector('span').textContent = vt.label;
    $('.opv-fold').innerHTML = session.fold ? UNFOLD : FOLD;
    $('.opv-fold').setAttribute('aria-expanded', String(!session.fold));
    $('.opv-fold').setAttribute('aria-label', session.fold ? 'Show legend' : 'Fold legend');
    $('.opv-gbtn').setAttribute('aria-pressed', String(session.gcodeWin));
    legend.classList.toggle('folded', session.fold);
    lbody.hidden = session.fold;
    gwin.hidden = !session.gcodeWin;
    if (!session.fold) lbody.innerHTML = legendHtml(session.view);
    wrap.dataset.view = session.view;
  }
  function legendHtml(view) {
    const P = D.P, V = D.V, total = P.time > 0 ? P.time : V.totalTime;
    const swatch = c => `<span class="opv-sw" style="background:${rgb(c)}"></span>`;
    const eye = on => `<td class="opv-eye">${on ? EYE : EYE_OFF}</td>`;
    const tog = (kind, id, on, label) => `data-tog="${kind}:${id}" tabindex="0" role="button" aria-pressed="${on}" aria-label="${esc(label)}: ${on ? 'shown' : 'hidden'}"${on ? '' : ' class="off"'}`;
    const optStats = o => {   // option_stats (GCodeViewer.cpp:4730)
      const mv = {[OPTION.Wipes]: MOVE.Wipe, [OPTION.Retractions]: MOVE.Retract, [OPTION.Unretractions]: MOVE.Unretract, [OPTION.Seams]: MOVE.Seam, [OPTION.ToolChanges]: MOVE.ToolChange}[o];
      if (mv === undefined) return ['', '', '', ''];
      let time = P.typeTimes[mv];
      if (o === OPTION.ToolChanges) time = P.filamentLoadTime + P.filamentUnloadTime + P.toolChangeTime;
      const showDist = o === OPTION.Wipes || o === OPTION.Retractions || o === OPTION.Unretractions || o === OPTION.Seams;
      return [time > 0 ? shortTime(time) : '', total > 0 ? formatPercent(time / total) : '', showDist ? formatDistance(Math.fround(P.typeDistances[mv])) : '', formatCount(P.typeCounts[mv])];
    };
    const OPT_LABEL = {[OPTION.Travels]: 'Travel', [OPTION.Wipes]: 'Wipe', [OPTION.Retractions]: 'Retract', [OPTION.Unretractions]: 'Unretract', [OPTION.Seams]: 'Seams', [OPTION.ToolChanges]: 'Filament changes',
      [OPTION.ColorChanges]: 'Color changes', [OPTION.PausePrints]: 'Print pauses', [OPTION.CustomGCodes]: 'Custom G-codes'};
    const optionRows = (full, cols) => V.options.map(o => {
      const on = session.vis.options[o], lab = OPT_LABEL[o];
      let cells = '';
      if (full) {
        if (o === OPTION.Travels) cells = `<td>${D.travelTime}</td><td>${D.travelPercent}</td><td>${formatDistance(P.travelDistance)}</td><td>${formatCount(P.travelMoves)}</td>`;
        else { const [t, p, d, c] = optStats(o); cells = `<td>${t}</td><td>${p}</td>` + (d ? `<td>${d}</td><td>${c}</td>` : `<td>${c}</td><td></td>`); }
      } else cells = '<td></td>'.repeat(cols);
      return `<tr ${tog('o', o, on, lab)}><td>${swatch(OPTION_COLORS[o])}${lab}</td>${cells}${eye(on)}</tr>`;
    }).join('');
    let h = '';
    const rangeRows = (r, d) => {   // append_range (GCodeViewer.cpp:4219)
      const vals = r.values();
      const row = (i, v) => `<tr><td>${swatch(RANGE_COLORS[i])}${fmt(v, d)}</td></tr>`;
      if (vals.length === 1) return row(0, vals[0]);
      if (vals.length === 2) return row(10, vals[1]) + row(0, vals[0]);
      let s = ''; for (let i = 10; i >= 0; i--) s += row(i, vals[i]); return s;
    };
    const travelOption = () => `<table class="opv-t"><tr><th>Options</th><th></th></tr><tr ${tog('o', OPTION.Travels, session.vis.options[OPTION.Travels], 'Travel')}><td>Travel</td>${eye(session.vis.options[OPTION.Travels])}</tr></table>`;
    const R = st.ranges || (st.ranges = computeRanges(V, session.vis));
    const TITLES = {Height: ['Layer height (mm)', 2], Width: ['Line width (mm)', 2], Speed: ['Speed (mm/s)', 0], ActualSpeed: ['Actual Speed (mm/s)', 0],
      Acceleration: ['Acceleration (mm/s²)', 0], Jerk: ['Jerk (mm/s)', 1], FanSpeed: ['Fan speed (%)', 0], Temperature: ['Temperature (℃)', 0],
      PressureAdvance: ['Pressure Advance', 3], VolumetricFlowRate: ['Volumetric flow rate (mm³/s)', 2], ActualVolumetricFlowRate: ['Actual volumetric flow rate (mm³/s)', 2],
      LayerTimeLinear: ['Layer Time', 1], LayerTimeLogarithmic: ['Layer Time (log)', 1]};
    const ps = D.ps;
    if (view === 'FeatureType') {
      h += '<table class="opv-t"><tr><th>Line Type</th><th>Time</th><th>%</th><th colspan="2">Usage</th><th></th></tr>';
      for (const [role, time] of V.roleTimes) {
        const on = session.vis.roles[role], u = P.filamentsPerRole.get(role) || {m: 0, g: 0};
        h += `<tr ${tog('r', role, on, roleLabel(role))}><td>${swatch(ROLE_COLORS[role])}${esc(roleLabel(role))}</td><td>${time > 0 ? shortTime(time) : ''}</td><td>${total > 0 ? formatPercent(time / total) : '0'}</td><td>${u.m.toFixed(2)}m</td><td>${formatWeight(u.g)}</td>${eye(on)}</tr>`;
      }
      h += optionRows(true, 4) + '</table>';
    } else if (TITLES[view]) {
      const [t, d] = TITLES[view];
      h += `<div class="opv-title">${esc(t)}</div><table class="opv-t">${rangeRows(R[view], d)}</table>`;
      if (view === 'Speed' || view === 'ActualSpeed' || view === 'Acceleration' || view === 'Jerk') h += travelOption();
    } else if (view === 'Summary') {
      h += `<div class="opv-kv"><span>Total:</span><span>${ps.lengthM != null ? ps.lengthM.toFixed(2) + ' m / ' + formatWeight(ps.weightG) : '—'}</span>
        <span>Cost:</span><span>${ps.cost != null ? ps.cost.toFixed(2) : '—'}</span><span>Total time:</span><span>${shortTime(total)}</span></div>`;
      if (ps.lengthM == null) h += '<p class="opv-note">Filament totals: not in this file.</p>';
    } else if (view === 'ColorPrint') {
      h += '<table class="opv-t"><tr><th>Filament</th><th>Model</th><th></th></tr>';
      const area = id => Math.PI * (0.5 * (P.diameters[id] ?? P.diameters[0])) ** 2;
      const vol = P.volumes.model;
      V.usedExtruders.forEach((id, i) => {
        const m = i === 0 ? 0.001 * vol / area(id) : 0, g = i === 0 ? vol * (P.densities[id] ?? P.densities[0]) * 0.001 : 0;
        h += `<tr><td>${swatch(D.toolColors[id] || DUMMY_COLOR)}${id + 1}</td><td>${m.toFixed(2)} m&nbsp;&nbsp;&nbsp;&nbsp;${formatWeight(g)}</td><td></td></tr>`;
      });
      h += `</table><div class="opv-kv"><span>Filament change times:</span><span>${formatCount(P.filamentChanges)}</span><span>Tool changes:</span><span>${formatCount(P.extruderChanges)}</span>
        <span>Cost:</span><span>${ps.cost != null ? ps.cost.toFixed(2) : '—'}</span></div>`;
    }
    // Time estimation (GCodeViewer.cpp:5491)
    h += `<div class="opv-title">${view === 'FeatureType' ? 'Total estimation' : 'Time Estimation'}</div><div class="opv-kv">`;
    if (view === 'FeatureType') {
      h += ps.lengthM != null ? `<span>Total Filament:</span><span>${ps.lengthM.toFixed(2)} m&nbsp;&nbsp;${formatWeight(ps.weightG)}</span>
        <span>Model Filament:</span><span>${ps.modelM.toFixed(2)} m&nbsp;&nbsp;${formatWeight(ps.modelG)}</span><span>Cost:</span><span>${ps.cost != null ? ps.cost.toFixed(2) : '—'}</span>`
        : '<span>Total Filament:</span><span>not in this file</span>';
    }
    if (P.prepareTime !== 0) h += `<span>Prepare time:</span><span>${shortTime(P.prepareTime)}</span>`;
    h += `<span>Model printing time:</span><span>${shortTime(P.time - P.prepareTime)}</span><span>Total time:</span><span>${shortTime(P.time)}</span></div>`;
    if (view === 'ColorPrint') h += `<table class="opv-t"><tr><th>Options</th><th></th></tr>${optionRows(false, 0)}</table>`;
    if (P.virtualSkipped) h += `<p class="opv-note">This file has ${P.virtualSkipped} multi-color flushing lines that the twin does not time yet.</p>`;
    if (P.truncated) h += '<p class="opv-note">The file is very large: only its first part is shown.</p>';
    return h;
  }

  // Combo, fold, G-code window button, Display toggles
  combo.addEventListener('click', e => { e.stopPropagation(); list.hidden ? openList() : closeList(); });
  function openList() {
    list.innerHTML = VIEW_TYPES.map(v => `<button type="button" role="option" data-v="${v.id}" aria-selected="${v.id === session.view}">${esc(v.label)}</button>`).join('');
    const avail = wrap.clientHeight - 8;
    list.style.setProperty('--opv-item', Math.max(20, Math.min(28, Math.floor(avail / VIEW_TYPES.length) - 1)) + 'px');
    const sr = stage.getBoundingClientRect(), wr = wrap.getBoundingClientRect(), cr = combo.getBoundingClientRect();
    list.style.left = Math.max(4, Math.round(cr.left - wr.left - 40)) + 'px'; list.style.right = Math.max(4, Math.round(wr.right - sr.right + 50)) + 'px';
    list.hidden = false; combo.setAttribute('aria-expanded', 'true');
    list.querySelector('[aria-selected=true]')?.focus();
  }
  function closeList() { list.hidden = true; combo.setAttribute('aria-expanded', 'false'); }
  list.addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return; e.stopPropagation();
    session.view = b.dataset.v; session.fold = false; saveFold();   // GCodeViewer.cpp:4424-4428
    if (session.view === 'FeatureType') session.vis.roles.fill(true);   // reset_visible (GCodeViewer.hpp:495)
    closeList(); st.ranges = null; baseKey = ''; updateRange(false); paintLegend(); paintMoves(); paintPos(); refit(); combo.focus();
  });
  list.addEventListener('keydown', e => {
    const bs = [...list.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length]?.focus(); }
    if (e.key === 'Escape') { closeList(); combo.focus(); }
  });
  const outside = e => { if (!list.hidden && !list.contains(e.target) && !combo.contains(e.target)) closeList(); };
  document.addEventListener('pointerdown', outside, true);
  $('.opv-fold').addEventListener('click', () => { session.fold = !session.fold; saveFold(); paintLegend(); refit(); });
  $('.opv-gbtn').addEventListener('click', () => { session.gcodeWin = !session.gcodeWin; paintLegend(); refit(); });
  const toggle = row => {
    const [k, id] = row.dataset.tog.split(':');
    if (k === 'r') session.vis.roles[id] = !session.vis.roles[id]; else session.vis.options[id] = !session.vis.options[id];
    st.ranges = null; baseKey = '';
    const keep = lbody.scrollTop;
    updateRange(false); paintLegend(); lbody.scrollTop = keep; paintMoves(); paintPos(); paintGcode(); redraw();
    lbody.querySelector(`[data-tog="${row.dataset.tog}"]`)?.focus({preventScroll: true});
  };
  lbody.addEventListener('click', e => { const r = e.target.closest('[data-tog]'); if (r) toggle(r); });
  lbody.addEventListener('keydown', e => { const r = e.target.closest('[data-tog]'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(r); } });

  // ---------------- G-code window (GCodeViewer.cpp:917) ----------------
  function paintGcode() {
    if (!D || gwin.hidden) return;
    const lines = D.P.lines, N = lines.length, cur = D.V.gcodeId[curVertex()] || 0;
    const room = gwin.clientHeight - 10;
    const count = Math.max(1, Math.floor(room / 15));
    if (!cur) { gwin.innerHTML = ''; return; }
    const half = Math.floor(count / 2);
    let a = cur >= half ? cur - half : 0, b = a + count - 1;
    if (b >= N) { b = N - 1; a = Math.max(1, b - count + 1); }
    a = Math.max(1, a);
    const idw = String(b).length;
    let h = '';
    for (let id = a; id <= b; id++) {
      let g = lines[id - 1] ?? '';
      if ([...g].length > 55) g = [...g].slice(0, 52).join('') + '...';
      let command = g, comment = '';
      const c = g.indexOf(';');
      if (c >= 0) { command = g.slice(0, c); comment = g.slice(c); }
      let params = '';
      if (command) { const tk = command.split(/ +/); command = tk[0]; for (let i = 1; i < tk.length; i++) params += ' ' + tk[i]; }
      h += `<span class="opv-gl${id === cur ? ' cur' : ''}"><i>${String(id).padStart(idw, ' ')}</i> ${command ? `<b>${esc(command)}</b>` : ''}${esc(params)}${esc(comment) ? `<em>${esc(comment)}</em>` : ''}</span>`;
    }
    gwin.innerHTML = h;
    gwin.dataset.line = String(cur);
  }

  // ---------------- tool position window (GCodeViewer.cpp:427) ----------------
  $('.opv-pfold').addEventListener('click', () => { session.props = !session.props; paintPos(); requestAnimationFrame(paintGcode); });
  props.addEventListener('click', e => { if (e.target.closest('[data-prof]')) { session.profile = !session.profile; paintPos(); } });
  function paintPos() {
    pos.hidden = !st.showMarker;
    if (pos.hidden || !D) return;
    const V = D.V, view = session.view;
    let id = curVertex();
    if (view !== 'FeatureType' && V.type[id] === MOVE.Seam && id > 0) id--;
    const ext = V.type[id] === MOVE.Extrude, NA = 'N/A', flow = Math.fround(V.feedrate[id] * V.mm3[id]);
    let detail = '';
    switch (view) {
      case 'FeatureType': detail = ext ? roleShortLabel(V.role[id]) : V.type[id] !== MOVE.Noop ? moveLabel(V.type[id]) : NA; break;
      case 'Height': detail = 'Height: ' + (ext ? fmt(V.height[id], 2) : NA); break;
      case 'Width': detail = 'Width: ' + (ext ? fmt(V.width[id], 2) : NA); break;
      case 'VolumetricFlowRate': detail = 'Flow: ' + (ext ? fmt(flow, 2) : NA); break;
      case 'FanSpeed': detail = 'Fan: ' + fmt(V.fan[id], 0); break;
      case 'Temperature': detail = 'Temperature: ' + fmt(V.temp[id], 0); break;
      case 'LayerTimeLinear': case 'LayerTimeLogarithmic': detail = 'Layer Time: ' + fmt(V.layerDuration[id], 1); break;
      case 'ColorPrint': detail = 'Color: ' + (V.color[id] + 1); break;
      case 'Acceleration': detail = 'Acceleration: ' + fmt(V.accel[id], 0); break;
      case 'Jerk': detail = 'Jerk: ' + fmt(V.jerk[id], 1); break;
      case 'PressureAdvance': detail = 'PA: ' + fmt(V.pa[id], 4); break;
    }
    const x = V.x[id], y = V.y[id], z = V.z[id], mx = Math.round(Math.max(x, y, z)), p = mx > 9999 ? 1 : mx > 999 ? 2 : 3;
    pos.querySelector('.opv-axes').innerHTML = `<span><b class="opv-x">X </b>${fmt(x, p)}</span><span><b class="opv-y">Y </b>${fmt(y, p)}</span><span><b class="opv-z">Z </b>${fmt(z, p)}</span>`;
    pos.querySelector('.opv-spd').innerHTML = `<span>Speed: ${fmt(V.feedrate[id], 0)} </span>${detail ? esc(detail) : ''}`;
    const pf = $('.opv-pfold');
    pf.innerHTML = session.props ? FOLD : UNFOLD; pf.setAttribute('aria-expanded', String(session.props));
    props.hidden = !session.props;
    if (!session.props) return;
    const rows = [['Type', moveLabel(V.type[id])], ['Line Type', ext ? roleShortLabel(V.role[id]) : NA], ['Width', ext ? fmt(V.width[id], 3) + ' mm' : NA], ['Height', ext ? fmt(V.height[id], 3) + ' mm' : NA]];
    let len = NA;
    if (id > 0 && (ext || V.type[id] === MOVE.Travel || V.type[id] === MOVE.Wipe)) {
      let a = id, b = id; while (a > 0 && V.gcodeId[a - 1] === V.gcodeId[id]) a--; while (b + 1 < V.count && V.gcodeId[b + 1] === V.gcodeId[id]) b++;
      let L = 0; for (let i = Math.max(a, 1); i <= b; i++) L += Math.fround(Math.hypot(V.x[i] - V.x[i - 1], V.y[i] - V.y[i - 1], V.z[i] - V.z[i - 1]));
      len = fmt(L, 3) + ' mm';
    }
    rows.push(['Length', len], ['Layer', String(V.layer[id] + 1)], ['Speed', fmt(V.feedrate[id], 1) + ' mm/s'], ['Acceleration', fmt(V.accel[id], 0) + ' mm/s²'],
      ['Jerk', fmt(V.jerk[id], 1) + ' mm/s'], ['Flow rate', ext ? fmt(flow, 3) + ' mm³/s' : NA], ['Fan speed', fmt(V.fan[id], 0) + ' %'],
      ['Temperature', fmt(V.temp[id], 0) + ' ℃'], ['Pressure Advance', fmt(V.pa[id], 4)], ['Time', `${timeDhms(timeAtVertex(V, id))} (${fmt(V.time[id], 3)}s)`]);
    // Actual speed profile (ENABLE_ACTUAL_SPEED_DEBUG is 1 in 2.5.4: Technologies.hpp:52; data GCodeViewer.cpp:2604-2675)
    const cv = curVertex(), ct = V.type[cv], profOk = !atEnd() && (ct === MOVE.Extrude || ct === MOVE.Travel || ct === MOVE.Wipe || ct === MOVE.Seam);
    const prof = profOk ? speedProfile(cv) : [];
    let html = `<table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
      <div class="opv-prof"><button type="button" data-prof ${profOk ? '' : 'disabled'}>${session.profile ? 'Hide' : 'Show'}</button><span>Actual speed profile</span></div>`;
    if (session.profile && profOk) {
      html += `<canvas class="opv-plot" aria-label="Actual speed profile"></canvas><table class="opv-ptab"><tr><th>Position (mm)</th><th>Speed (mm/s)</th></tr>${prof.map(r => `<tr${r.internal ? ' class="int"' : ''}><td>${fmt(r.pos, 3)}</td><td>${fmt(r.speed, 1)}</td></tr>`).join('')}</table>`;
    }
    const keep = props.scrollTop;
    props.innerHTML = html; props.scrollTop = keep;
    const pc = props.querySelector('.opv-plot'); if (pc) plotProfile(pc, prof);
  }
  function speedProfile(curId) {
    const V = D.V, g = V.gcodeId[curId];
    let s = curId; while (s > 0) { --s; if (V.gcodeId[s] !== g) break; }
    let e = curId; while (e < V.count - 1) { ++e; if (V.gcodeId[e] !== g) break; }
    if (V.type[e - 1] === MOVE.Seam) --e;
    const data = []; let total = 0;
    for (let i = s; i < e; i++) {
      const len = i > s ? Math.fround(Math.hypot(V.x[i] - V.x[i - 1], V.y[i] - V.y[i - 1], V.z[i] - V.z[i - 1])) : 0;
      total += len;
      if (i === s || len > 1e-4) data.push({pos: total, speed: V.actual[i], internal: V.time[i] === 0});
    }
    const same = (a, b) => Math.round(a * 10) === Math.round(b * 10), out = [];
    if (data.length) {
      out.push(data[0]);
      for (let i = 1; i < data.length; i++) {
        const sp = same(data[i].speed, data[i - 1].speed), sn = i + 1 < data.length && same(data[i].speed, data[i + 1].speed);
        if (!sp) { if (!same(out[out.length - 1].speed, data[i - 1].speed)) out.push(data[i - 1]); out.push(data[i]); }
        else if (!sn) out.push(data[i]);
      }
      if (out[out.length - 1].pos !== data[data.length - 1].pos) out.push(data[data.length - 1]);
    }
    return out;
  }
  function plotProfile(c, data) {
    const w = c.clientWidth || 200, h = c.clientHeight || 96, k = dpr;
    c.width = w * k; c.height = h * k;
    const ctx = c.getContext('2d'); ctx.scale(k, k);
    const R = st.ranges.ActualSpeed, y0 = R.min, y1 = Math.max(R.max, y0 + 1), xmax = Math.max(1e-6, data[data.length - 1]?.pos || 1);
    for (const v of R.values()) { const y = h - 6 - (v - y0) / (y1 - y0) * (h - 12); ctx.fillStyle = rgb(R.colorAt(v)); ctx.globalAlpha = 0.5; ctx.fillRect(0, y - 1, w, 2); }
    ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath();
    data.forEach((d, i) => { const x = 6 + d.pos / xmax * (w - 12), y = h - 6 - (d.speed - y0) / (y1 - y0) * (h - 12); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();
  }

  // ---------------- sliders (IMSlider.cpp) ----------------
  function paintLayers() {
    if (!D) return;
    const N = D.V.layers.length, h = vtrack.clientHeight, span = Math.max(1, h - 64);
    const yHi = v => 16 + (N > 1 ? (1 - v / (N - 1)) : 0) * span;
    const label = v => `${v + 1}<small>${D.V.layers[v].z.toFixed(2)}</small>`;   // get_label ltHeightWithLayer (IMSlider.cpp:1771-1777)
    thHi.style.top = yHi(st.upper) + 'px'; thHi.innerHTML = label(st.upper);
    thLo.hidden = st.one;
    thLo.style.top = (yHi(st.lower) + 32) + 'px'; thLo.innerHTML = label(st.lower);
    vfill.style.top = yHi(st.upper) + 'px'; vfill.style.height = Math.max(0, (st.one ? 0 : yHi(st.lower) + 32 - yHi(st.upper))) + 'px';
    for (const [el, v] of [[thHi, st.upper], [thLo, st.lower]]) { el.setAttribute('aria-valuemin', '1'); el.setAttribute('aria-valuemax', String(N)); el.setAttribute('aria-valuenow', String(v + 1)); el.setAttribute('aria-valuetext', `Layer ${v + 1}, ${D.V.layers[v].z.toFixed(2)} mm`); }
    oneBtn.setAttribute('aria-pressed', String(st.one));
  }
  function setLayers(lo, hi, from) {
    const N = D.V.layers.length;
    hi = Math.max(0, Math.min(N - 1, hi)); lo = Math.max(0, Math.min(N - 1, lo));
    if (st.one) lo = hi;
    if (from === 'lo' && lo > hi) lo = hi;
    if (from === 'hi' && hi < lo) hi = lo;
    if (lo === st.lower && hi === st.upper) return;
    const hiChanged = hi !== st.upper;
    st.lower = lo; st.upper = hi;
    updateRange(true); baseKey = ''; paintLayers(); paintMoves(); paintPos(); paintGcode(); redraw();
    if (hiChanged) onLayer?.(hi + 1);
  }
  function dragV(el, which) {
    el.addEventListener('pointerdown', e => {
      e.preventDefault(); el.setPointerCapture?.(e.pointerId); el.focus({preventScroll: true});
      const N = D.V.layers.length, r = vtrack.getBoundingClientRect(), span = Math.max(1, r.height - 64);
      const move = ev => {
        const yy = ev.clientY - r.top - (which === 'lo' ? 32 : 0);
        const v = Math.round((1 - (yy - 16) / span) * (N - 1));
        which === 'hi' ? setLayers(st.lower, v, 'hi') : setLayers(v, st.upper, 'lo');
      };
      const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
    el.addEventListener('keydown', e => {
      const d = {ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5}[e.key];
      if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); const v = e.key === 'End' ? D.V.layers.length - 1 : 0; which === 'hi' ? setLayers(st.lower, v, 'hi') : setLayers(v, st.upper, 'lo'); return; }
      if (!d) return; e.preventDefault();
      which === 'hi' ? setLayers(st.lower, st.upper + d, 'hi') : setLayers(st.lower + d, st.upper, 'lo');
    });
  }
  dragV(thHi, 'hi'); dragV(thLo, 'lo');
  vtrack.addEventListener('pointerdown', e => {   // a tap on the track moves the nearer thumb there
    if (e.target.closest('.opv-th') || !D) return;
    const N = D.V.layers.length, r = vtrack.getBoundingClientRect(), span = Math.max(1, r.height - 64);
    const v = Math.round((1 - (e.clientY - r.top - 16) / span) * (N - 1));
    if (st.one || Math.abs(v - st.upper) <= Math.abs(v - st.lower)) setLayers(st.lower, v, 'hi'); else setLayers(v, st.upper, 'lo');
  });
  oneBtn.addEventListener('click', () => {   // switch_one_layer_mode (IMSlider.cpp)
    if (!D) return;
    st.one = !st.one;
    if (st.one) { st.lower = st.upper; } else { st.lower = 0; }
    updateRange(true); baseKey = ''; paintLayers(); paintMoves(); paintPos(); paintGcode(); redraw();
  });

  function paintMoves() {
    if (!D) return;
    const n = st.stops.length, max = Math.max(0, n - 1);
    bar.classList.toggle('off', !(st.enabled[1] > st.enabled[0]));   // enable_moves_slider (GCodeViewer.cpp:2602)
    const w = htrack.clientWidth - 32, x = 16 + (max ? st.move / max : 1) * w;
    hth.style.left = x + 'px'; hfill.style.width = Math.max(0, x - 16) + 'px';
    hval.textContent = String(st.move);   // the value as OrcaSlicer labels it (IMSlider.cpp:603)
    hth.setAttribute('aria-valuemin', '0'); hth.setAttribute('aria-valuemax', String(max)); hth.setAttribute('aria-valuenow', String(st.move));
    hth.setAttribute('aria-valuetext', `Move ${st.move} of ${max}, G-code line ${D.V.gcodeId[curVertex()] || 0}`);
  }
  function setMove(k) {
    const max = Math.max(0, st.stops.length - 1);
    k = Math.max(0, Math.min(max, k));
    if (k === st.move && st.showMarker) return;
    st.move = k;
    if (!atEnd()) st.showMarker = true;   // m_show_marker (GCodeViewer.cpp:2202)
    paintMoves(); paintPos(); paintGcode(); redraw();
  }
  const moveFromX = cx => { const r = htrack.getBoundingClientRect(), max = Math.max(0, st.stops.length - 1); return Math.round(Math.max(0, Math.min(1, (cx - r.left - 16) / Math.max(1, r.width - 32))) * max); };
  htrack.addEventListener('pointerdown', e => {
    if (!D) return;
    e.preventDefault(); htrack.setPointerCapture?.(e.pointerId); hth.focus({preventScroll: true});
    setMove(moveFromX(e.clientX));
    const move = ev => setMove(moveFromX(ev.clientX));
    const up = () => { htrack.removeEventListener('pointermove', move); htrack.removeEventListener('pointerup', up); htrack.removeEventListener('pointercancel', up); };
    htrack.addEventListener('pointermove', move); htrack.addEventListener('pointerup', up); htrack.addEventListener('pointercancel', up);
  });
  hth.addEventListener('keydown', e => {
    const d = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10}[e.key];
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); setMove(e.key === 'Home' ? 0 : st.stops.length - 1); return; }
    if (d) { e.preventDefault(); setMove(st.move + d); }
  });

  // Start here, after every declaration above (a cached file starts at once). Otherwise let the "Reading…" note paint
  // first: reading a big file takes a moment on a phone.
  if (cache.has(result)) go(); else setTimeout(go, 30);

  return {
    element: wrap,
    setLayer(n) { if (D) setLayers(st.lower, Number(n) - 1, 'hi'); },
    setMove(k) { if (D) setMove(k); },
    state: () => D && {view: session.view, lower: st.lower + 1, upper: st.upper + 1, move: st.move, moves: st.stops.length, vertex: curVertex(), line: D.V.gcodeId[curVertex()], marker: st.showMarker, atEnd: atEnd(), full: st.full.slice(), enabled: st.enabled.slice()},
    data: () => D,
    destroy() { dead = true; live.delete(repaint); cancelAnimationFrame(raf); ro?.disconnect(); document.removeEventListener('pointerdown', outside, true); wrap.remove(); },
  };
}

// The data the screen needs from one file: OrcaSlicer's processor results plus the totals OrcaSlicer reads from the
// slicer's own statistics (the file footer: "filament used [mm]", "[g]", "filament cost").
export function prepare(text) {
  const P = processGcode(text);
  const V = P.vertices;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const grow = i => { const x = V.x[i], y = V.y[i]; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; };
  for (let i = 0; i < V.count; i++) if (V.type[i] === MOVE.Extrude && V.role[i] !== ROLE.Custom) grow(i);
  if (!Number.isFinite(minX)) for (let i = 0; i < V.count; i++) if (V.type[i] === MOVE.Extrude) grow(i);
  if (!Number.isFinite(minX)) { minX = 0; minY = 0; maxX = 10; maxY = 10; }
  const toolColors = P.filamentColors.map(hexToRgb);
  const cpLayers = new Set();
  for (let i = 0; i < V.count; i++) if (V.type[i] === MOVE.ColorChange || V.type[i] === MOVE.PausePrint || V.type[i] === MOVE.CustomGCode) cpLayers.add(V.layer[i]);
  const total = P.time > 0 ? P.time : V.totalTime;
  const ft = P.footer, sum = a => (a || []).reduce((s, x) => s + x, 0);
  const lengthM = ft.lengthMm ? sum(ft.lengthMm) / 1000 : null, weightG = ft.weightG ? sum(ft.weightG) : null;
  const cost = ft.cost ? sum(ft.cost) : (Number.isFinite(ft.totalCost) ? ft.totalCost : null);
  const area = Math.PI * (0.5 * P.diameters[0]) ** 2, exM = (P.volumes.support + P.volumes.tower) / area * 0.001, exG = (P.volumes.support + P.volumes.tower) * (P.densities[0] ?? 1.24) * 0.001;
  return {P, V, bounds: {minX, minY, maxX, maxY}, toolColors, cpLayers,
    travelTime: V.travelsTime > 0 ? shortTime(V.travelsTime) : '', travelPercent: total > 0 ? formatPercent(V.travelsTime / total) : '0',
    ps: {lengthM, weightG: weightG ?? 0, cost, modelM: lengthM != null ? lengthM - exM : null, modelG: weightG != null ? weightG - exG : null}};
}
