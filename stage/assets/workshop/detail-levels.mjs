// SWEATSHOP overview / close-up levels (21 Dec 2026, Claude speed-looks session, for SWEATSHOP orchestrator 4).
// From Gabe's Codex twin review, Rec 01 ("Show the shop in two levels of detail"): from afar, draw a cheap overview;
// swap in the full detail only when the camera comes close, and load that detail only the first time it is needed.
// Orchestrator 4, 21 Dec 2026 (relayed): Anthony wants the speed upgrades in; this session owns the shared
// overview/close-up loading system, and the home room, corner bins (hutch), paint rack and exact printers plug into it.
//
// One shared system: modules register their items here and none of them runs its own distance checks.
//
// HOW TO PLUG IN (any module, packed or not; no import needed):
//   const levels = globalThis.__sweatshopDetail;   // set before any room or drop-in file runs; missing on older builds
//   const item = levels?.register({                // undefined on an older build: keep today's behavior
//     id: 'corner-bins',                           // unique; registering an id again replaces the old item
//     area: group,                                 // Object3D (its world box, read once now) or a THREE.Box3 in world space
//     overview: standIn,                           // optional; what shows from afar. Already in the scene.
//     close: () => loadFullHutch(),                // optional; an Object3D, or a function returning one (or a Promise of
//                                                  // one). A function runs once, the first time it is needed. Put the
//                                                  // object in the scene yourself; it is kept hidden until it is close.
//     near: 2.4, far: 3.0,                         // metres from the camera to the area: close under near, overview over far
//     room: false,                                 // true for a whole room: near/far are then the orbit distance (camera to
//                                                  // the point it circles), and walking, a selection or a leaned-in screen
//                                                  // always count as close
//     onLevel(level, item) {},                     // 'overview' | 'close'; for 'close', called once the close-up is ready
//   });
//   item.level, item.ready (Promise of the close object), item.need() (start loading now), item.hold(true|false)
//   (stay close, for example while selected), item.dispose().
//   globalThis 'sweatshop:detail' event, e.detail = {id, level}, reports every change.
//
// Swapping is done with .visible on the overview and close objects you pass (nothing else in them is touched). If you
// would rather swap yourself, pass neither and use onLevel.
//
// levels.room is the whole room's level ('overview' | 'close'). The shop draws its fixed-light overview (fixed-light.mjs)
// while it is 'overview': orbiting from more than 5.8 m (the same test shop.mjs already used for its wide view), nothing
// selected, no printer screen leaned in, not walking.

const DEFAULT_NEAR = 2.4, DEFAULT_GAP = .6, PRELOAD = 1.5, ROOM_NEAR = 5.4, ROOM_FAR = 5.8;
const MAX_LOADING = 2, RETRY_MS = 8000, MAX_TRIES = 3;

function createLevels() {
  const items = new Map();
  let loading = 0, room = 'close', view = null, changed = false, THREE = null;
  const listeners = new Set();
  const stats = {loads: 0, failures: 0, changes: 0};
  const emit = (id, level) => {
    changed = true; stats.changes++;
    for (const fn of listeners) { try { fn(id, level); } catch (error) { console.warn('detail listener', error); } }
    try { globalThis.dispatchEvent?.(new CustomEvent('sweatshop:detail', {detail: {id, level}})); } catch {}
  };

  function boxOf(item) {
    const area = item.spec.area;
    if (!area) return null;
    if (area.isBox3) return area;
    if (!item.box && area.isObject3D && THREE) {
      area.updateWorldMatrix(true, true);
      item.box = new THREE.Box3().setFromObject(area);
    }
    return item.box ?? null;
  }

  function show(item, level) {
    const {overview} = item.spec;
    if (overview) overview.visible = level === 'overview';
    if (item.object) item.object.visible = level === 'close';
  }

  function load(item) {
    if (item.object || item.busy || item.tries >= MAX_TRIES || performance.now() < item.retryAt) return;
    const source = item.spec.close;
    if (!source) return;
    if (typeof source !== 'function') { settle(item, source); return; }
    if (loading >= MAX_LOADING) return;
    item.busy = true; loading++; item.tries++;
    Promise.resolve().then(() => source()).then(object => {
      if (!items.has(item.id) || items.get(item.id) !== item) return;
      if (!object) throw Error('nothing returned');
      settle(item, object); stats.loads++;
    }).catch(error => {
      stats.failures++; item.retryAt = performance.now() + RETRY_MS;
      console.warn(`Close-up for ${item.id} not loaded:`, error?.message ?? error);
      if (item.tries >= MAX_TRIES) item.reject(error);
    }).finally(() => { item.busy = false; loading--; changed = true; });
  }

  function settle(item, object) {
    item.object = object;
    object.visible = item.level === 'close';
    item.resolve(object);
  }

  function setLevel(item, level) {
    if (item.level === level) return;
    if (level === 'close' && item.spec.close && !item.object) { load(item); return; } // the overview stays until it is ready
    item.level = level;
    show(item, level);
    try { item.spec.onLevel?.(level, item.handle); } catch (error) { console.warn('onLevel', item.id, error); }
    emit(item.id, level);
  }

  const api = {
    register(spec) {
      if (!spec?.id) throw Error('detail item needs an id');
      items.get(spec.id)?.handle.dispose();
      let resolve, reject;
      const ready = new Promise((a, b) => { resolve = a; reject = b; });
      ready.catch(() => {});
      const near = spec.near ?? (spec.room ? ROOM_NEAR : DEFAULT_NEAR);
      const item = {id: spec.id, spec, near, far: Math.max(spec.far ?? (spec.room ? ROOM_FAR : near + DEFAULT_GAP), near),
        level: 'overview', object: null, busy: false, tries: 0, retryAt: 0, holds: 0, box: null, resolve, reject};
      item.handle = {
        id: spec.id, ready,
        get level() { return item.level; },
        get loaded() { return !!item.object; },
        need() { load(item); return ready; },
        hold(on = true) { item.holds = Math.max(0, item.holds + (on ? 1 : -1)); changed = true; if (on) load(item); },
        dispose() { if (items.get(item.id) === item) items.delete(item.id); },
      };
      items.set(spec.id, item);
      if (spec.close && typeof spec.close !== 'function') settle(item, spec.close);
      show(item, 'overview');
      if (view) api.update(view);
      return item.handle;
    },
    get room() { return room; },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    items() { return [...items.values()].map(i => ({id: i.id, level: i.level, loaded: !!i.object, busy: i.busy, holds: i.holds})); },
    stats() { return {...stats, items: items.size, loading, room}; },
    // Called by the shop's animation loop: {THREE, camera, target, walking, focused, selected, frustum}. True when
    // something changed (the shop then draws a new picture).
    update(next) {
      view = next; THREE ??= next.THREE ?? null;
      const {camera, target, walking, focused, selected, frustum} = next;
      if (!camera) return false;
      const orbit = target ? camera.position.distanceTo(target) : 0;
      const busy = walking || focused || selected;
      const nextRoom = busy ? 'close' : room === 'overview' ? (orbit < ROOM_NEAR ? 'close' : 'overview') : (orbit > ROOM_FAR ? 'overview' : 'close');
      if (nextRoom !== room) { room = nextRoom; emit('room', room); }
      for (const item of items.values()) {
        let close;
        if (item.holds) close = true;
        else if (item.spec.room) close = busy || (item.level === 'close' ? orbit < item.far : orbit < item.near);
        else {
          const box = boxOf(item);
          const distance = box ? box.distanceToPoint(camera.position) : Infinity;
          close = item.level === 'close' ? distance < item.far : distance < item.near;
          // Start loading a little before it is needed, if it is in view.
          if (!close && !item.object && distance < item.far + PRELOAD && (!frustum || !box || frustum.intersectsBox(box))) load(item);
        }
        setLevel(item, close ? 'close' : 'overview');
      }
      const result = changed; changed = false;
      return result;
    },
  };
  return api;
}

export const levels = globalThis.__sweatshopDetail ??= createLevels();
