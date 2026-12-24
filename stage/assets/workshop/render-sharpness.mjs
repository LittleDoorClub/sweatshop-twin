// SWEATSHOP render sharpness on phones (20 Dec 2026, Claude, sweatshop-speed-looks).
// Before: phones drew the 3D view at 1.25 render pixels per screen point with edge smoothing off, so it looked soft
// and jagged on 3x iPhone screens. Now edge smoothing (MSAA) is on (shop.mjs) and this starts at the same 1.25, then
// watches how long real frames take while the view moves. It steps the render size up (1.5, 1.75, 2) only while
// frames stay fast (about 60 a second) and steps back down if they slow below about 42 a second. A step that was too
// slow is never tried again, and a step down that did not help (the phone was busy with something else) is undone
// and the size stays put. Size changes wait for a still moment, at most 6 per visit.
// window.__sweatshopSharpness shows the current ratio and every change (for tests).
// Fix 20 Dec 2026 (blank frame): a size change empties the canvas and every buffer sized to it. It used to happen
// inside whatever drew to the screen, so while something was selected it landed inside the glow effect's last pass
// (OutputPass), after the glow's buffers had been drawn; they were emptied and that frame came out blank. Now the size
// changes only on a screen draw that is the frame's first draw (nothing drawn off screen earlier in the same frame),
// so the whole frame is drawn at the new size. Frames drawn in several passes (the glow, while selected) wait.
export function adaptiveSharpness(renderer, {start = 1.25, max = 2, min = 1, onChange = () => {}} = {}) {
  const top = Math.min(max, globalThis.devicePixelRatio || 1);
  const first = Math.min(start, top);
  const levels = [min, 1.25, 1.5, 1.75, 2, first].filter((r, i, all) => r <= top && all.indexOf(r) === i).sort((a, b) => a - b);
  let index = levels.indexOf(first), ceiling = levels.length - 1;
  const state = {ratio: levels[index], levels, history: [], frozen: levels.length < 2, waited: 0};
  globalThis.__sweatshopSharpness = state;
  let last = 0, samples = [], settle = 6, pending = -1, changes = 0, undo = null;
  const median = list => { const s = [...list].sort((a, b) => a - b); return s[s.length >> 1]; };
  const pct90 = list => { const s = [...list].sort((a, b) => a - b); return s[Math.floor(s.length * .9)]; };
  function decide() {
    const m = median(samples), p = pct90(samples);
    samples = [];
    if (undo) { // the last step was down: keep it only if frames got clearly faster
      const {from, before} = undo; undo = null;
      if (m > before * .88) { pending = from; ceiling = from; state.frozen = true; return; }
    }
    if (m >= 24 && index > 0) { undo = {from: index, before: m}; ceiling = index - 1; pending = index - 1; return; }
    if (m <= 18 && p <= 30 && index < ceiling) pending = index + 1;
  }
  function apply(now) {
    index = pending; pending = -1; changes++; settle = 6; samples = [];
    renderer.setPixelRatio(levels[index]);
    state.ratio = levels[index];
    state.history.push({at: Math.round(now), ratio: levels[index]});
    if (changes >= 6) state.frozen = true;
    try { onChange(levels[index]); } catch (error) { console.warn('Sharpness change:', error?.message ?? error); }
  }
  let offscreen = false; // something was drawn off screen earlier in this frame (the glow's passes, a camera picture)
  const render = renderer.render.bind(renderer);
  renderer.render = (scene, camera) => {
    if (renderer.getRenderTarget() !== null) {
      if (!offscreen) { offscreen = true; queueMicrotask(() => { offscreen = false; }); } // cleared once this frame's code has run
    } else {
      const now = performance.now(), gap = now - last;
      last = now;
      if (pending >= 0 && gap > 100) {                     // change size only on a still (idle) frame...
        if (!offscreen) apply(now);                        // ...that is drawn in one go, before anything else this frame
        else state.waited++;                               // a frame drawn in passes (glow): wait for the next still moment
      } else if (!state.frozen && pending < 0 && gap >= 4 && gap <= 100) {
        if (settle > 0) settle--;
        else if (samples.push(gap) >= 40) decide();
      }
    }
    return render(scene, camera);
  };
  renderer.setPixelRatio(levels[index]);
  return state;
}
