// Tiny immediate-mode UI kit for in-world touchscreens. Each frame the screen code
// draws widgets in the panel's native pixel grid (e.g. 320x240) and registers hit
// boxes; a tap is matched against the boxes drawn on the last frame.
export const C = {
  bg:'#131414', tile:'#2a2b2b', tileHi:'#3a3c3c', header:'#1b1c1c', line:'#3b3d3d', text:'#ffffff', sub:'#b9bcbc',
  dim:'#6c6f6f', green:'#00ae42', greenText:'#61d36b', red:'#e5393b', orange:'#f2a531', pill:'#f2f2f2', pillText:'#1a1a1a',
};
const BASE_C = C;
const DEFAULT_FONT = '"Helvetica Neue", "HarmonyOS Sans", Arial, sans-serif';
// Bambu A1/A2L firmware text is a round geometric sans (photo of a real A1, 19 Dec 2026); Avenir Next is the closest
// font every iPhone and Mac already has.
// Colors sampled from Bambu's own A1 screen-guide pictures (AI_SKILLS/research/2026-12-19_sweatshop-a1-screen-firmware-check.md).
export const BAMBU_PALETTE = {bg:'#101010', header:'#171c18', tile:'#1f2420', tileHi:'#2f3530', sub:'#a3a3a3', green:'#01af43', greenText:'#0ca846', line:'#4a4c4a'};
export const BAMBU_FONT = '"Avenir Next", "Poppins", "Montserrat", "Helvetica Neue", Arial, sans-serif';

export function createKit({width = 320, height = 240, scale = 4, font = DEFAULT_FONT, palette = {}} = {}) {
  const FONT = font;
  const C = {...BASE_C, ...palette};
  const canvas = document.createElement('canvas');
  canvas.width = width * scale; canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  let hits = [], nextHits = [], pressed = null;
  const kit = {
    canvas, ctx, width, height, C,
    begin() { nextHits = []; ctx.setTransform(scale, 0, 0, scale, 0, 0); ctx.fillStyle = C.bg; ctx.fillRect(0, 0, width, height); },
    end() { hits = nextHits; },
    hit(x, y, w, h, onTap, key) { nextHits.push({x, y, w, h, onTap, key: key ?? `${x},${y}`}); },
    isPressed(x, y) { return pressed && pressed.x === x && pressed.y === y; },
    find(u, v) { // u,v in 0..1, v from top
      const px = u * width, py = v * height;
      for (let i = hits.length - 1; i >= 0; i--) {
        const b = hits[i];
        if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b;
      }
      return null;
    },
    press(u, v) { pressed = kit.find(u, v); return Boolean(pressed); },
    release() { pressed = null; },
    tap(u, v) { const b = kit.find(u, v); pressed = null; if (b?.onTap) { b.onTap(); return true; } return false; },
    hitList: () => hits.map(({x, y, w, h, key}) => ({x, y, w, h, key})),
    // drawing helpers
    rr(x, y, w, h, r, fill, stroke, lw = 1) {
      ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    },
    text(str, x, y, {size = 12, color = C.text, align = 'left', weight = 400, base = 'middle', max} = {}) {
      ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base;
      if (max) { let s = String(str); while (s.length > 1 && ctx.measureText(s).width > max) s = s.slice(0, -2) + '…'; str = s; }
      ctx.fillText(str, x, y);
    },
    measure(str, size = 12, weight = 400) { ctx.font = `${weight} ${size}px ${FONT}`; return ctx.measureText(str).width; },
    stroke(color = C.text, lw = 1.4) { ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; },
    // A tile button that highlights while pressed.
    tile(x, y, w, h, onTap, {r = 6, fill = C.tile, stroke, disabled = false, key} = {}) {
      const down = !disabled && kit.isPressed(x, y);
      kit.rr(x, y, w, h, r, down ? C.tileHi : fill, stroke, stroke ? 1.2 : 1);
      if (!disabled && onTap) kit.hit(x, y, w, h, onTap, key);
    },
    pill(label, x, y, w, h, onTap, {fill = C.pill, color = C.pillText, size = 12} = {}) {
      const down = kit.isPressed(x, y);
      kit.rr(x, y, w, h, h / 2, down ? (fill === C.pill ? '#cfd2d2' : '#6c6f6f') : fill);
      kit.text(label, x + w / 2, y + h / 2 + .5, {size, color, align:'center', weight:500});
      if (onTap) kit.hit(x, y, w, h, onTap);
    },
    back(x, y, onTap, {circle = false} = {}) {
      if (circle) kit.rr(x - 12, y - 12, 24, 24, 12, 'rgba(255,255,255,.92)');
      kit.stroke(circle ? '#222' : C.text, 1.8);
      ctx.beginPath(); ctx.moveTo(x + 3, y - 6); ctx.lineTo(x - 3, y); ctx.lineTo(x + 3, y + 6); ctx.stroke();
      kit.hit(x - 16, y - 16, 32, 32, onTap, 'back');
    },
    toggle(x, y, on, onTap) {
      kit.rr(x, y, 34, 18, 9, on ? C.green : '#4a4c4c');
      kit.rr(on ? x + 18 : x + 2, y + 2, 14, 14, 7, '#ffffff');
      kit.hit(x - 6, y - 6, 46, 30, onTap);
    },
    // Header with "<" and optional tabs/title and right pill.
    header({onBack, tabs, active, onTab, title, pill, onPill}) {
      ctx.fillStyle = C.header; ctx.fillRect(0, 0, width, 40);
      kit.back(18, 20, onBack);
      if (tabs) {
        let x = 38;
        tabs.forEach((label, i) => {
          const w = kit.measure(label, 13) + 28;
          if (i === active) { kit.rr(x, 4, w, 40, 4, C.bg, C.line); ctx.fillStyle = C.bg; ctx.fillRect(x + 1, 36, w - 2, 6); }
          kit.text(label, x + w / 2, 22, {size:13, align:'center', color: i === active ? C.text : C.sub});
          kit.hit(x, 2, w, 38, () => onTab(i));
          x += w + 6;
        });
      } else if (title) kit.text(title, 40, 20, {size:14, max: pill ? width - 140 : width - 60});
      if (pill) kit.pill(pill, width - 92, 4, 84, 32, onPill, {fill:'#555858', color:'#ffffff', size:13});
    },
  };
  return kit;
}

// ---- Outline icons drawn in screen pixels (24px nominal box at cx, cy) ----
export function icon(kit, name, cx, cy, s = 1, color = C.text) {
  const c = kit.ctx; kit.stroke(color, 1.5 * Math.max(.8, s * .9));
  c.save(); c.translate(cx, cy); c.scale(s, s); c.beginPath();
  switch (name) {
    case 'nozzle':
      c.moveTo(-5, -10); c.lineTo(5, -10); c.lineTo(5, -3); c.lineTo(2, -3); c.lineTo(0, 1); c.lineTo(-2, -3); c.lineTo(-5, -3); c.closePath();
      c.moveTo(-6, 4); c.lineTo(-3, 7); c.lineTo(-6, 10); c.moveTo(0, 4); c.lineTo(3, 7); c.lineTo(0, 10); c.moveTo(6, 4); c.lineTo(9, 7); c.lineTo(6, 10); break;
    case 'bed':
      for (const x of [-6, 0, 6]) { c.moveTo(x, -9); c.quadraticCurveTo(x + 3, -6, x, -3); c.quadraticCurveTo(x - 3, 0, x, 3); }
      c.moveTo(-10, 6); c.lineTo(10, 6); c.moveTo(-10, 9); c.lineTo(10, 9); break;
    case 'camera': c.arc(0, -2, 6, 0, Math.PI * 2); c.moveTo(2, -2); c.arc(0, -2, 2, 0, Math.PI * 2); c.moveTo(-5, 7); c.lineTo(5, 7); break;
    case 'wifi':
      c.arc(0, 7, 15, -Math.PI * .75, -Math.PI * .25); c.moveTo(-6.4, 0.6); c.arc(0, 7, 9, -Math.PI * .75, -Math.PI * .25);
      c.moveTo(-2, 5); c.arc(0, 7, 3, -Math.PI * .75, -Math.PI * .25); break;
    case 'spool':
      c.ellipse(-4, 0, 4, 9, 0, 0, Math.PI * 2); c.moveTo(4, -9); c.ellipse(4, 0, 4, 9, 0, -Math.PI / 2, Math.PI / 2);
      c.moveTo(-4, -9); c.lineTo(4, -9); c.moveTo(-4, 9); c.lineTo(4, 9); c.moveTo(-3, 0); c.arc(-4, 0, 1.4, 0, Math.PI * 2);
      for (const x of [-1, 1.5, 4]) { c.moveTo(x, -7); c.lineTo(x, 7); } break;
    case 'sliders':
      for (const [x, y] of [[-6, 2], [0, -4], [6, 3]]) { c.moveTo(x, -9); c.lineTo(x, y - 2.5); c.moveTo(x, y + 2.5); c.lineTo(x, 9); c.moveTo(x + 2.5, y); c.arc(x, y, 2.5, 0, Math.PI * 2); } break;
    case 'gear':
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 - Math.PI / 6; const p = [Math.cos(a) * 10, Math.sin(a) * 10]; i ? c.lineTo(...p) : c.moveTo(...p); }
      c.closePath(); c.moveTo(4, 0); c.arc(0, 0, 4, 0, Math.PI * 2); break;
    case 'robot':
      c.roundRect(-11, -7, 22, 15, 3); c.moveTo(0, -7); c.lineTo(0, -11); c.moveTo(-13, -1); c.lineTo(-13, 3); c.moveTo(13, -1); c.lineTo(13, 3);
      c.moveTo(-6, 11); c.quadraticCurveTo(0, 14, 6, 11); c.stroke();
      kit.text('OK', 0, 0.5, {size:9, color:C.greenText, align:'center', weight:700}); c.restore(); return;
    case 'gauge': c.arc(0, 4, 10, Math.PI * 1.1, Math.PI * 1.9); c.moveTo(0, 4); c.lineTo(5, -2); break;
    case 'fan':
      for (let i = 0; i < 4; i++) { c.save(); c.rotate(i * Math.PI / 2); c.moveTo(1, -1); c.quadraticCurveTo(8, -9, 2, -11); c.quadraticCurveTo(-3, -6, 1, -1); c.restore(); }
      c.moveTo(2, 0); c.arc(0, 0, 2, 0, Math.PI * 2); break;
    case 'bulb':
      c.arc(0, -3, 7, Math.PI * .8, Math.PI * .2); c.lineTo(3, 6); c.lineTo(-3, 6); c.closePath(); c.moveTo(-3, 9); c.lineTo(3, 9);
      for (const a of [-2.4, -1.57, -.7]) { c.moveTo(Math.cos(a) * 10, Math.sin(a) * 10 - 3); c.lineTo(Math.cos(a) * 13, Math.sin(a) * 13 - 3); } break;
    case 'up': c.moveTo(-8, 4); c.lineTo(0, -5); c.lineTo(8, 4); c.closePath(); break;
    case 'down': c.moveTo(-8, -4); c.lineTo(0, 5); c.lineTo(8, -4); c.closePath(); break;
    case 'arrowUp': c.moveTo(0, 10); c.lineTo(0, -10); c.moveTo(-7, -3); c.lineTo(0, -10); c.lineTo(7, -3); break;
    case 'arrowDown': c.moveTo(0, -10); c.lineTo(0, 10); c.moveTo(-7, 3); c.lineTo(0, 10); c.lineTo(7, 3); break;
    case 'home': c.moveTo(-10, 0); c.lineTo(0, -9); c.lineTo(10, 0); c.moveTo(-7, -2); c.lineTo(-7, 9); c.lineTo(-2, 9); c.lineTo(-2, 3); c.lineTo(2, 3); c.lineTo(2, 9); c.lineTo(7, 9); c.lineTo(7, -2); break;
    case 'clock': c.arc(0, 0, 7, 0, Math.PI * 2); c.moveTo(0, -4); c.lineTo(0, 0); c.lineTo(3, 2); break;
    case 'warning': c.arc(0, 0, 8, 0, Math.PI * 2); c.moveTo(0, -4); c.lineTo(0, 1.5); c.moveTo(0, 4.2); c.lineTo(0, 4.4); break;
    case 'extruder': c.roundRect(-5, -9, 10, 13, 2); c.moveTo(-2, 4); c.lineTo(-2, 8); c.lineTo(2, 8); c.lineTo(2, 4); break;
    // ---- Bambu A1 firmware glyphs, traced from a photo of a real A1 printing screen (19 Dec 2026) ----
    case 'a1Nozzle':
      c.roundRect(-3, -7.5, 6, 3, .8); c.moveTo(-5.5, -3.5); c.lineTo(5.5, -3.5); c.lineTo(0, 1.8); c.closePath();
      c.moveTo(-2.4, 2.8); c.lineTo(-3.8, 4.4); c.lineTo(-2.4, 6); c.lineTo(-3.8, 7.6);
      c.moveTo(2.4, 2.8); c.lineTo(1, 4.4); c.lineTo(2.4, 6); c.lineTo(1, 7.6); break;
    case 'a1Bed':
      for (const x of [-4, 0, 4]) { c.moveTo(x, -7.5); c.quadraticCurveTo(x + 2, -5.6, x, -3.8); c.quadraticCurveTo(x - 2, -2, x, -.2); }
      c.moveTo(-6.5, 2.6); c.lineTo(6.5, 2.6); c.moveTo(-6.5, 5.8); c.lineTo(6.5, 5.8); break;
    case 'a1Gauge':
      c.arc(0, 1, 6.8, Math.PI * .78, Math.PI * 2.22); c.moveTo(-.6, 5.2); c.lineTo(2.6, -1.6); break;
    case 'a1Fan':
      for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 - Math.PI / 2, x = Math.cos(a) * 3.6, y = Math.sin(a) * 3.6; c.moveTo(x + 2.7 * Math.cos(a + Math.PI / 2), y + 2.7 * Math.sin(a + Math.PI / 2)); c.ellipse(x, y, 2.7, 3.9, a + Math.PI / 2, 0, Math.PI * 2); }
      break;
    case 'a1Bulb':
      c.arc(0, -4.5, 8, Math.PI * .72, Math.PI * 2.28); c.lineTo(3.8, 5.6); c.lineTo(-3.8, 5.6); c.closePath();
      c.moveTo(-4.4, 8.6); c.lineTo(4.4, 8.6); c.moveTo(-3.2, 10.8); c.quadraticCurveTo(0, 13.6, 3.2, 10.8);
      c.moveTo(-3.6, -7.6); c.arc(0, -4.5, 4.8, Math.PI * 1.15, Math.PI * 1.42);
      for (const m of [-1, 1]) { c.moveTo(m * 11, -10); c.lineTo(m * 15.5, -13); c.moveTo(m * 12, -3.5); c.lineTo(m * 17, -3.5); c.moveTo(m * 11, 3); c.lineTo(m * 15.5, 6); }
      break;
    case 'qr':
      for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if (((i * 7 + j * 3) % 5) < 2 || (i < 3 && j < 3) || (i > 5 && j < 3) || (i < 3 && j > 5)) c.rect(-9 + i * 2, -9 + j * 2, 1.8, 1.8);
      c.fillStyle = color; c.fill(); c.restore(); return;
  }
  c.stroke(); c.restore();
}

// The A1 "Assistant" robot (printing screen, top tile). With a warning (HMS) it has a yellow screen face with
// x x eyes and a frown, as in the 19 Dec 2026 photo of a real paused A1.
export function robotA1(kit, cx, cy, s = 1, hms = false) {
  const c = kit.ctx; c.save(); c.translate(cx, cy); c.scale(s, s);
  kit.stroke('#f4f6f6', 1.6);
  c.beginPath(); c.roundRect(-12.5, -10, 25, 21, 3.6);
  c.roundRect(-16.6, -5, 3.6, 11, 1.6); c.roundRect(13, -5, 3.6, 11, 1.6);
  c.moveTo(0, -10); c.lineTo(0, -11.6); c.stroke();
  c.beginPath(); c.arc(0, -13.4, 1.7, 0, Math.PI * 2); c.fillStyle = '#f4f6f6'; c.fill();
  c.beginPath(); c.roundRect(-9, -7.4, 18, 9.6, 1.6); c.fillStyle = hms ? '#262a2c' : '#262a2c'; c.fill(); c.stroke();
  if (hms) {
    kit.stroke('#f7c21b', 1.9);
    c.beginPath();
    for (const x of [-4.2, 4.2]) { c.moveTo(x - 2.4, -5); c.lineTo(x + 2.4, -.2); c.moveTo(x + 2.4, -5); c.lineTo(x - 2.4, -.2); }
    c.stroke();
    kit.stroke('#f4f6f6', 1.6); c.beginPath(); c.moveTo(-7, 8.4); c.quadraticCurveTo(0, 3.6, 7, 8.4); c.stroke();
  } else {
    // No warnings: green "OK" on the face screen (Bambu A1 screen guide, Assistant page).
    c.fillStyle = '#13b24a'; c.font = `700 7.6px ${'"Avenir Next", Arial, sans-serif'}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('OK', 0, -2.4);
    kit.stroke('#f4f6f6', 1.6); c.beginPath(); c.moveTo(-6.4, 5.6); c.quadraticCurveTo(0, 9.4, 6.4, 5.6); c.stroke();
  }
  c.restore();
}

// White cartoon benchy-like boat used on the real Home "Print Files" tile.
export function boat(kit, cx, cy, s = 1) {
  const c = kit.ctx; c.save(); c.translate(cx, cy); c.scale(s, s);
  c.fillStyle = '#e9e9e3'; c.strokeStyle = '#9b9b94'; c.lineWidth = .8;
  c.beginPath(); c.moveTo(-30, 2); c.quadraticCurveTo(-28, 18, -6, 20); c.lineTo(22, 16); c.quadraticCurveTo(34, 8, 34, -2); c.lineTo(-30, 2); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(-30, 2); c.lineTo(34, -2); c.lineTo(30, -7); c.lineTo(-26, -3); c.closePath(); c.fillStyle = '#f6f6f2'; c.fill(); c.stroke();
  c.fillStyle = '#efefe9'; c.fillRect(-4, -24, 20, 20); c.strokeRect(-4, -24, 20, 20);
  c.fillStyle = '#d2d2cb'; c.fillRect(1, -18, 10, 12);
  c.fillStyle = '#efefe9'; c.fillRect(2, -32, 6, 8); c.strokeRect(2, -32, 6, 8);
  c.restore();
}
