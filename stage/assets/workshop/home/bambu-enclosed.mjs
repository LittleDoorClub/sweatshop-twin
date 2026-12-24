import * as THREE from 'three';
import {PRINTER_PARTS} from '../printers.mjs';
// Bambu Lab H2D and X1 Carbon, built manual-first for Gabe's home print room (20 Dec 2026).
// Every number comes from reference/bambu-enclosed-exact/ENCLOSED-EXACT-DIMENSIONS.md:
//   OFFICIAL = Bambu's spec page / wiki / manual; MEASURED = measured off Bambu's own renders and drawings
//   (H2D about +/-1 mm, X1C about +/-3-5 mm, low-res render); UNVERIFIED = Bambu does not publish it, drawn as a guess.
// Units: metres, +Y up, the printer's front faces +Z, origin at the floor centre of its footprint.

export const ENCLOSED_DIMENSIONS_MM = {
  H2D: {w: 492, d: 514, h: 626, tag: 'Bambu spec', build: '325 x 320 x 325 mm one nozzle; 350 x 320 x 320 mm both reach',
    plate: [350, 320], amsName: 'AMS 2 Pro', amsSize: '372 x 280 x 226 mm', nozzles: 2},
  X1C: {w: 389, d: 389, h: 457, tag: 'Bambu spec', build: '256 x 256 x 256 mm',
    plate: [256, 256], amsName: 'AMS', amsSize: '368 x 283 x 224 mm', nozzles: 1},
};

// Front-face layout (mm, MEASURED from Bambu's renders unless noted).
const LAYOUT = {
  H2D: {column: 43, topBand: 86, bottomBand: 27, plinth: 31, frontField: 'black', frame: 0xb9bec2,
    screen: {w: 128, h: 79, left: 50, top: 0, out: 5}, handle: {w: 15, h: 98, y: 293, out: 11},
    windows: {len: 381, h: 317, fromFront: 67, bottom: 258}, badge: 'Bambu Lab H2D', toolhead: 87, chainRoute: 'left'},
  X1C: {column: 33, topBand: 63, bottomBand: 32, plinth: 4, frontField: 'silver', frame: 0xd5d8db,
    screen: {w: 123, h: 76, left: 54, top: -26, out: 14}, handle: {w: 43, h: 13, y: 231, out: 6},
    windows: null, sideLogo: true, badge: 'X1-Carbon', toolhead: 65, chainRoute: 'right'},
};

const mm = v => v / 1000;
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({color, roughness: .5, metalness: .1, ...extra});
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const text = (s, w, h, bg, fg, font) => canvasTex(w, h, (g) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, w / 2, h / 2 + 2); });
const screenTex = model => canvasTex(400, 240, (g) => {
  g.fillStyle = '#0d1418'; g.fillRect(0, 0, 400, 240); g.fillStyle = '#1f2b31'; g.fillRect(14, 14, 372, 40);
  g.fillStyle = '#9fe3c4'; g.font = 'bold 26px system-ui, sans-serif'; g.fillText(model, 26, 44);
  g.fillStyle = '#c9d3d8'; g.font = '20px system-ui, sans-serif'; g.fillText('Idle', 320, 44);
  for (let i = 0; i < 3; i++) { g.fillStyle = '#1b262c'; g.fillRect(14 + i * 126, 70, 116, 150); g.fillStyle = '#3c4d55'; g.fillRect(30 + i * 126, 92, 84, 84); }
});
const box = (parent, name, w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.name = name; m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true; parent.add(m); return m;
};
function rounded(w, h, r) { // flat rounded rectangle in the XY plane (window glass)
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return new THREE.ShapeGeometry(s, 6);
}

export function makeEnclosed(machine) {
  const D = ENCLOSED_DIMENSIONS_MM[machine.model], L = LAYOUT[machine.model];
  const W = mm(D.w), H = mm(D.h), Dp = mm(D.d), root = new THREE.Group(); root.name = `${machine.model} printer`;
  // Brushed aluminium: low metalness so it reads silver without an environment map.
  const frame = std(L.frame, {metalness: .18, roughness: .42}), black = std(0x17191b, {roughness: .55}), base = std(0x141618, {roughness: .7});
  const glass = new THREE.MeshPhysicalMaterial({color: 0x2e363b, roughness: .08, metalness: 0, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide});
  glass.name = 'Smoked glass';
  const inner = std(0x2a2e31, {roughness: .8}), steel = std(0x8d9396, {metalness: .6, roughness: .35});
  const col = mm(L.column), side = mm(14), T = mm(12), tb = mm(L.topBand), bb = mm(L.bottomBand);
  const field = L.frontField === 'black' ? black : frame;

  // Shell. Side panels run full depth; at the front they show as the silver corner columns.
  if (machine.model === 'X1C') for (const s of [-1, 1]) box(root, 'Foot', mm(28), mm(4), mm(28), base, s * (W / 2 - mm(20)), mm(2), Dp / 2 - mm(24));
  const foot = machine.model === 'X1C' ? mm(4) : 0;
  if (L.plinth > 10) box(root, 'Base plinth', W - mm(6), mm(L.plinth), Dp - mm(6), base, 0, mm(L.plinth) / 2, 0);
  const shellY0 = machine.model === 'X1C' ? foot : mm(L.plinth);
  for (const s of [-1, 1]) {
    box(root, s < 0 ? 'Left side panel' : 'Right side panel', side, H - shellY0, Dp - 2 * T, frame, s * (W / 2 - side / 2), shellY0 + (H - shellY0) / 2, 0);
    box(root, 'Front corner column', col, H - shellY0, T, frame, s * (W / 2 - col / 2), shellY0 + (H - shellY0) / 2, Dp / 2 - T / 2);
  }
  box(root, 'Rear panel', W, H - shellY0, T, std(0x3a3f43, {roughness: .7}), 0, shellY0 + (H - shellY0) / 2, -Dp / 2 + T / 2);
  box(root, 'Front top band', W - 2 * col, tb, T, field, 0, H - tb / 2, Dp / 2 - T / 2);
  box(root, 'Front bottom band', W - 2 * col, bb - foot, T, machine.model === 'H2D' ? base : frame, 0, foot + (bb - foot) / 2, Dp / 2 - T / 2);
  const doorTop = H - tb, doorBot = bb;
  box(root, 'Front glass door', W - 2 * col, doorTop - doorBot, mm(5), glass, 0, (doorTop + doorBot) / 2, Dp / 2 - mm(2)).castShadow = false;
  box(root, 'Door handle', mm(L.handle.w), mm(L.handle.h), mm(L.handle.out), machine.model === 'H2D' ? black : frame,
    W / 2 - col - mm(L.handle.w) / 2 - mm(4), mm(L.handle.y), Dp / 2 + mm(L.handle.out) / 2);
  // Top: frame ring with the glass cover (both printers, OFFICIAL); H2D raised vent strip at the front centre (MEASURED).
  const rim = mm(30);
  box(root, 'Top frame front', W, T, rim, field, 0, H - T / 2, Dp / 2 - rim / 2);
  box(root, 'Top frame rear', W, T, rim, black, 0, H - T / 2, -Dp / 2 + rim / 2);
  for (const s of [-1, 1]) box(root, 'Top frame side', rim, T, Dp - 2 * rim, frame, s * (W / 2 - rim / 2), H - T / 2, 0);
  box(root, 'Top glass cover', W - 2 * rim, mm(5), Dp - 2 * rim, glass, 0, H - mm(3), 0).castShadow = false;
  if (machine.model === 'H2D') box(root, 'Top vent flap', mm(94), mm(14), mm(26), black, 0, H + mm(7), Dp / 2 - mm(16));
  for (const [i, nm] of (machine.model === 'H2D' ? [[0, 'Start/Pause button']] : [[0, 'Pause button'], [1, 'Screen sleep/wake button']])) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(mm(6), mm(6), mm(3), 16), std(0x2a2d30)); b.name = nm;
    b.position.set(W / 2 - mm(26) - i * mm(20), H + mm(1.5), Dp / 2 - mm(15)); root.add(b);
  }

  // Touchscreen: H2D set flush into the top band at the left; X1C on a pod that sticks up 26 mm at the top left.
  const S = L.screen, sw = mm(S.w), sh = mm(S.h), sx = -W / 2 + mm(S.left) + sw / 2, sy = H - mm(S.top) - sh / 2;
  const bezel = box(root, 'Touchscreen bezel', sw, sh, mm(S.out + 4), black, sx, sy, Dp / 2 + mm(S.out) / 2 - mm(2));
  // The app's touchscreen (b19/screens.mjs) goes on 'Display glass' inside 'Control display', 14.3 mm in front of the
  // display's origin, the same way as on the shop's A1, A2L and Giga.
  void screenTex;
  const display = new THREE.Group(); display.name = 'Control display';
  display.position.set(sx, sy, Dp / 2 + mm(S.out) + .0005 - .0143); root.add(display);
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(mm(110.7), mm(62.3)), std(0x07090a, {roughness: .2}));
  glassPane.name = 'Display glass'; glassPane.position.z = .0143 - .0003; display.add(glassPane);
  void bezel;
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(mm(L.badge.length * 7), mm(14)),
    new THREE.MeshBasicMaterial({map: text(L.badge, 512, 72, field === black ? '#17191b' : '#d5d8db', field === black ? '#e9eef0' : '#1d2023', 'bold 44px system-ui, sans-serif')}));
  badge.name = 'Model badge'; badge.position.set(W / 2 - col - mm(L.badge.length * 3.5) - mm(16), H - tb * .5, Dp / 2 + mm(.6)); root.add(badge);

  // Sides: H2D has a glass window in BOTH side panels (OFFICIAL), 381 x 317 mm, 67 mm from the front, 258 mm up (MEASURED).
  if (L.windows) {
    const Wn = L.windows;
    for (const s of [-1, 1]) {
      const win = new THREE.Mesh(rounded(mm(Wn.len), mm(Wn.h), mm(28)), glass); win.name = 'Side window';
      win.rotation.y = s * Math.PI / 2; win.position.set(s * (W / 2 + mm(.8)), mm(Wn.bottom) + mm(Wn.h) / 2, Dp / 2 - mm(Wn.fromFront) - mm(Wn.len) / 2); root.add(win);
      const backing = new THREE.Mesh(rounded(mm(Wn.len) - mm(4), mm(Wn.h) - mm(4), mm(26)), std(0x1e2326, {roughness: .2, transparent: true, opacity: .55, depthWrite: false}));
      backing.rotation.y = win.rotation.y; backing.position.copy(win.position).add(new THREE.Vector3(s * mm(.4), 0, 0)); root.add(backing);
    }
  }
  // X1C sides: opaque silver with a large Bambu Lab mark (QSG p.4). Drawn as a plain block mark, not the real logo art.
  if (L.sideLogo) for (const s of [-1, 1]) {
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(mm(60), mm(110)), new THREE.MeshBasicMaterial({map: canvasTex(120, 220, (g) => {
      g.fillStyle = '#d5d8db'; g.fillRect(0, 0, 120, 220); g.fillStyle = '#1d2023'; g.fillRect(14, 14, 40, 88); g.fillRect(66, 14, 40, 44); g.fillRect(14, 118, 40, 44); g.fillRect(66, 70, 40, 136); g.fillRect(14, 174, 40, 32); })}));
    logo.name = 'Bambu mark'; logo.rotation.y = s * Math.PI / 2; logo.position.set(s * (W / 2 + mm(.6)), H * .55, 0); root.add(logo);
  }

  // Inside, seen through the glass: chamber floor, plate on its heatbed, Z rods, gantry, toolhead, nozzle(s).
  const cw = W - 2 * side - mm(8), cd = Dp - 2 * T - mm(20);
  box(root, 'Chamber floor', cw, mm(6), cd, inner, 0, shellY0 + mm(3), 0);
  const plateY = shellY0 + (H - shellY0) * .34, [pw, pd] = D.plate;
  box(root, 'Build plate', Math.min(mm(pw), cw - mm(10)), mm(4), Math.min(mm(pd), cd - mm(30)), std(0x9a8a63, {metalness: .3, roughness: .45}), 0, plateY, mm(8));
  box(root, 'Heatbed', Math.min(mm(pw), cw - mm(10)) + mm(6), mm(14), Math.min(mm(pd), cd - mm(30)) + mm(6), inner, 0, plateY - mm(9), mm(8));
  for (const s of [-1, 1]) box(root, 'Z rod', mm(10), (H - shellY0) * .8, mm(10), steel, s * cw * .42, shellY0 + (H - shellY0) * .42, -cd * .4);
  if (machine.model === 'H2D') box(root, 'Air filter', mm(60), (H - shellY0) * .42, mm(150), std(0x34393c, {roughness: .9}), cw / 2 - mm(34), shellY0 + (H - shellY0) * .3, -cd * .18);
  if (machine.model === 'X1C') box(root, 'Auxiliary part cooling fan', mm(24), mm(120), mm(120), std(0x26292c), -cw / 2 + mm(14), shellY0 + (H - shellY0) * .55, -cd * .05);
  // Moving parts, named the way the app's print replay drives a fixed-bed printer (simulation.mjs, as on the Giga):
  // 'Moving Z gantry' > 'Moving Y bridge' > 'Paired X printheads' > 'Printhead 1', nozzle tip 65 mm below and 12 mm in front
  // of 'Printhead 1'. On the real H2D and X1C the bed drops while the head stays at the top; here the gantry comes down to
  // the plate instead, so the head and the print meet the same way (the replay's simplification, flagged in the kit README).
  const gy = H - tb - mm(30), liftRest = gy - .011, beamRest = mm(30), headRest = mm(-10);
  const lift = new THREE.Group(); lift.name = 'Moving Z gantry'; lift.position.y = liftRest; root.add(lift);
  for (const s of [-1, 1]) box(lift, 'Y rail', mm(18), mm(18), cd * .92, std(0x191b1d), s * (cw / 2 - mm(12)), gy - liftRest, 0);
  const beam = new THREE.Group(); beam.name = 'Moving Y bridge'; beam.position.z = beamRest; lift.add(beam);
  box(beam, 'Gantry rail', cw, mm(20), mm(26), std(0x191b1d, {roughness: .6}), 0, gy - liftRest, mm(20) - beamRest);
  const head = new THREE.Group(); head.name = 'Paired X printheads'; head.position.x = headRest; beam.add(head);
  const rec = new THREE.Group(); rec.name = 'Printhead 1'; head.add(rec);
  const hw = mm(L.toolhead);
  box(rec, 'Toolhead housing', hw, mm(70), mm(52), std(machine.model === 'H2D' ? 0x9ea4a8 : 0x1b1d1f, {roughness: .45}), 0, -.025, .012);
  box(rec, 'Toolhead front plate', machine.model === 'H2D' ? mm(54) : hw * .7, mm(30), mm(2), std(machine.model === 'H2D' ? 0x1b1d1f : 0xc9ced1, {metalness: .3}), 0, -.015, .012 + mm(27));
  // H2D: right nozzle 25 mm right of the left one (CALCULATED from Bambu's nozzle coordinates); the left one prints, ~6 mm lower (render).
  const tips = D.nozzles === 2 ? [['Left nozzle', 0, -.065], ['Right nozzle', mm(25), -.059]] : [['Hotend nozzle', 0, -.065]];
  for (const [name, x, y] of tips) {
    const n = new THREE.Mesh(new THREE.ConeGeometry(mm(4.2), mm(9), 14), std(0xb9a27a, {metalness: .7, roughness: .3}));
    n.name = name; n.userData.nozzleTip = true; n.rotation.x = Math.PI; n.position.set(x, y + mm(4.5), .012); rec.add(n);
  }
  // The replay's plate: its top is 4.4 mm above this marker (simulation.mjs topPlateOffset).
  const panel = new THREE.Group(); panel.name = 'Fixed PEI heatbed panel'; panel.position.y = plateY + mm(2) - .0044; root.add(panel);

  // Black cable drag chain, flat under the top glass (OFFICIAL for both printers):
  // H2D from the toolhead back to the rear top-left where the filament buffer is; X1C along the rear edge, round on the right, forward to the toolhead.
  const cy = H - mm(30), hx = headRest, hz = mm(42);
  const route = L.chainRoute === 'left'
    ? [[hx, hz - mm(20)], [-cw * .12, -cd * .05], [-cw * .3, -cd * .18], [-cw * .34, -cd * .38]]
    : [[hx, hz - mm(20)], [cw * .2, -cd * .02], [cw * .36, -cd * .22], [cw * .2, -cd * .40], [-cw * .2, -cd * .42]];
  const curve = new THREE.CatmullRomCurve3(route.map(([x, z]) => new THREE.Vector3(x, cy, z)));
  const chain = new THREE.Group(); chain.name = 'Cable drag chain'; root.add(chain);
  const linkMat = std(0x111213, {roughness: .7}), N = Math.round(curve.getLength() / mm(16));
  for (let i = 0; i <= N; i++) {
    const p = curve.getPointAt(i / N), t = curve.getTangentAt(i / N);
    const link = new THREE.Mesh(new THREE.BoxGeometry(mm(22), mm(12), mm(15)), linkMat);
    link.position.copy(p); link.lookAt(p.clone().add(t)); link.castShadow = true; chain.add(link);
  }
  if (machine.model === 'H2D') box(root, 'Filament buffer and tangle detector', mm(90), mm(30), mm(70), std(0x2c3033), -cw * .3, cy, -cd * .44);

  // AMS (1st generation) on top, when the machine has one (Shadow: scan frames 1775 and 2170 show an AMS on it).
  // 368 x 283 x 224 mm OFFICIAL; base body 111, lid 103 domed left to right, feet 7, spools upright side by side (reference section 4).
  if (machine.amsOnTop) {
    const ams = new THREE.Group(); ams.name = 'Bambu Lab AMS SA001';
    ams.userData.model = 'SA001'; ams.position.set(0, H, 0); root.add(ams);
    const body = std(0x1c1e21, {roughness: .5}), lid = new THREE.MeshPhysicalMaterial({color: 0x3a3f44, roughness: .15, transparent: true, opacity: .45, depthWrite: false});
    for (const fx of [-1, 1]) for (const fz of [-1, 1]) box(ams, 'AMS foot', mm(20), mm(7), mm(20), body, fx * mm(166), mm(3.5), fz * mm(120));
    box(ams, 'AMS base body', mm(368), mm(111), mm(283), body, 0, mm(7 + 55.5), 0);
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, mm(354), 32, 1, false, 0, Math.PI), lid);
    // Half-cylinder turned so its axis runs left to right: local x (scaled to the 103 mm lid height) becomes up.
    dome.name = 'AMS lid'; dome.scale.set(mm(103), 1, mm(241) / 2); dome.rotation.z = Math.PI / 2; dome.position.set(0, mm(118), 0); ams.add(dome);
    const amsMark = PRINTER_PARTS.label(ams, 'Bambu Lab AMS badge', 'Bambu Lab  AMS', mm(75), mm(12),
      {color:'#d6d8db',font:'750',px:64});
    amsMark?.position.set(mm(116), mm(31), mm(142.1));
    const funnel = std(0x53565a,{roughness:.66}), dark = std(0x111315,{roughness:.7});
    for (const x of [-126,-42,42,126]) {
      box(ams, 'Filament feeder recess', mm(44), mm(29), mm(1.5), dark, mm(x), mm(84), mm(142));
      box(ams, 'Feeder release lever', mm(20), mm(10), mm(4), funnel, mm(x), mm(90), mm(143.8));
      const led = new THREE.MeshBasicMaterial({color:0xe8f2ee});
      box(ams, 'Slot status indicator', mm(10), mm(1.5), mm(.5), led, mm(x), mm(69), mm(144));
    }
    for (const x of [-148,148]) {
      box(ams, 'Smoked lid hinge', mm(37), mm(10), mm(13), body, mm(x), mm(115), mm(-128));
      box(ams, 'Lid latch', mm(19), mm(9), mm(5), funnel, mm(x), mm(116), mm(138));
    }
    for (let i = 0; i < 4; i++) { // 4 bays across the width; spool axis left to right
      const r = PRINTER_PARTS.spool(ams, mm(-126 + i * 84), mm(118), mm(10), 'bambu', 'black');
      r.rotation.y = Math.PI / 2; r.userData.slot = i;
    }
  }

  // Chamber light (both printers have one; it also keeps the inside readable through the smoked glass).
  const lamp = new THREE.PointLight(0xfff1dc, .9, H * 1.3, 1.5); lamp.name = 'Chamber light';
  lamp.position.set(0, gy - mm(10), mm(40)); root.add(lamp);
  root.traverse(o => { if (o.isMesh) { o.castShadow = o.castShadow && !o.material.transparent; o.receiveShadow = true; } });
  return {group: root, home() { lift.position.y = liftRest; beam.position.z = beamRest; head.position.x = headRest; }};
}
