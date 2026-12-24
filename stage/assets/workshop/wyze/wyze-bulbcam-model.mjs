// Procedural 1:1 model of the Wyze Bulb Cam (WYZEC-BC). Metres, +Y toward the socket.
// Root origin = E26 contact tip. Moving parts: rod (extend), yoke (pan), tilt (tilt).
import * as THREE from 'three';
import {DIM, IDENTITY} from './wyze-bulbcam-data.mjs';
import {buildInternals} from './wyze-bulbcam-internals.mjs';

const mat = {
  white: new THREE.MeshStandardMaterial({color: 0xf1f1ee, roughness: .48, metalness: 0}),
  diffuser: new THREE.MeshStandardMaterial({color: 0xe6e8e6, roughness: .85, metalness: 0, emissive: 0xffc98a, emissiveIntensity: 0}),
  ring: new THREE.MeshStandardMaterial({color: 0x7f8488, roughness: .5, metalness: .1}),
  brass: new THREE.MeshStandardMaterial({color: 0xdadad6, roughness: .3, metalness: .3}), // bright nickel-plated shell (no room reflections to show real metal)
  insulator: new THREE.MeshStandardMaterial({color: 0xf4f4f2, roughness: .4}),
  glass: new THREE.MeshPhysicalMaterial({color: 0x07090c, roughness: .06, metalness: .1, clearcoat: 1, clearcoatRoughness: .04, transparent: true, opacity: .93}),
  lensBarrel: new THREE.MeshStandardMaterial({color: 0x15171a, roughness: .35, metalness: .4}),
  lensGlass: new THREE.MeshPhysicalMaterial({color: 0x1a2a3a, roughness: .02, metalness: .3, clearcoat: 1, iridescence: .6}),
  irLed: new THREE.MeshStandardMaterial({color: 0x241514, roughness: .3, emissive: 0x7a0b06, emissiveIntensity: 0}),
  status: new THREE.MeshStandardMaterial({color: 0x101010, roughness: .3, emissive: 0x000000, emissiveIntensity: 2.2}),
  rubber: new THREE.MeshStandardMaterial({color: 0xdedfdc, roughness: .8}),
  dark: new THREE.MeshStandardMaterial({color: 0x050505, roughness: .9})
};

// Profiles are written tip-first (going down the bulb); LatheGeometry faces outward only when the
// profile climbs, so flip it here.
function lathe(points, segments = 64) {
  const pts = points[0][1] > points[points.length - 1][1] ? [...points].reverse() : points;
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

function roundedBox(w, h, d, r, segs = 5) {
  // Rounded on the four edges around Z (the front-to-back axis), like the real head.
  const s = new THREE.Shape();
  const x = w / 2 - r, y = h / 2 - r;
  s.moveTo(-x, -h / 2); s.lineTo(x, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -y);
  s.lineTo(w / 2, y); s.quadraticCurveTo(w / 2, h / 2, x, h / 2); s.lineTo(-x, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, y); s.lineTo(-w / 2, -y); s.quadraticCurveTo(-w / 2, -h / 2, -x, -h / 2);
  const g = new THREE.ExtrudeGeometry(s, {depth: d - 2 * .0025, bevelEnabled: true, bevelThickness: .0025, bevelSize: .0022, bevelSegments: segs, curveSegments: 10});
  g.translate(0, 0, -(d - 2 * .0025) / 2);
  return g;
}

function textTexture(lines, {w = 512, h = 256, bg = '#f1f1ee', ink = '#8c8f90', font = 'bold 30px Helvetica, Arial', draw} = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if (draw) draw(g, w, h);
  g.fillStyle = ink; g.font = font;
  for (const [t, x, y, f] of lines) { if (f) g.font = f; g.fillText(t, x, y); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

// Back of the head: speaker grille above the rating label (Gabe's photo).
function backTexture() {
  return textTexture([
    ['Wyze Bulb Cam', 30, 360, 'bold 34px Helvetica, Arial'],
    ['Model:WYZEC-BC', 30, 396, '27px Helvetica, Arial'],
    ['Made in Cambodia', 30, 428], ['Input: 120V~ 60Hz  0.19A  15W', 30, 460],
    ['IC:25466-WYZECBC', 30, 492], ['FCC ID:2AUIUWYZECBC', 30, 524],
    ['MAC:' + IDENTITY.macPrefix + ':xx:xx:xx', 30, 556], ['Factory ID:LAC', 30, 588],
    ['D2626', 380, 588, '24px Helvetica, Arial']
  ], {w: 512, h: 620, draw(g) {
    // Grille: small dimples around a diamond of through-holes (photo of Gabe's unit).
    for (let row = 0; row < 13; row++) for (let col = 0; col < 21; col++) {
      const x = 26 + col * 23 + (row % 2) * 11.5, y = 22 + row * 23;
      const dx = (x - 256) / 130, dy = (y - 160) / 85;
      const inner = Math.abs(dx) + Math.abs(dy) < 1.05;
      if ((x - 256) ** 2 / 215 ** 2 + (y - 160) ** 2 / 150 ** 2 > 1) continue;
      g.beginPath(); g.arc(x, y, inner ? 9 : 6.5, 0, Math.PI * 2);
      g.fillStyle = inner ? '#141414' : '#d3d4d1'; g.fill();
    }
    g.fillStyle = '#e2e3df'; g.beginPath(); g.arc(256, 318, 10, 0, Math.PI * 2); g.fill();
    // FCC / SGS marks and the QR square at right.
    g.fillStyle = '#8c8f90'; g.font = 'bold 60px Helvetica, Arial'; g.fillText('FC', 330, 380);
    g.strokeStyle = '#8c8f90'; g.lineWidth = 6; g.beginPath(); g.arc(440, 362, 30, 0, Math.PI * 2); g.stroke();
    g.font = '22px Helvetica'; g.fillText('801160', 380, 430);
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) if ((i * 7 + j * 3 + i * j) % 3) { g.fillRect(392 + i * 10, 470 + j * 10, 9, 9); }
  }});
}

function flapTexture() {
  return textTexture([['SETUP', 40, 78, 'bold 40px Helvetica, Arial'], ['Micro SD', 250, 78]], {w: 512, h: 128, bg: '#dedfdc', ink: '#6c6f70'});
}

function wyzeWord() {
  return textTexture([['WYZE', 22, 88, '500 76px Helvetica, Arial']], {w: 256, h: 112, bg: 'rgba(0,0,0,0)', ink: '#b9bbbb'});
}

export function buildBulbCam({name = 'Wyze Bulb Cam', withInternals = true} = {}) {
  const root = new THREE.Group(); root.name = name;
  const parts = new Map();
  const tag = (obj, id) => { obj.userData.partId = id; obj.traverse(o => { o.userData.partId ??= id; }); parts.set(id, (parts.get(id) || []).concat(obj)); return obj; };
  const shell = new THREE.Group(); shell.name = 'Outer shell'; root.add(shell);

  // E26 base: contact, insulator, threaded shell (helix), measured stations.
  const s = DIM.screw;
  const base = new THREE.Group(); base.name = 'E26 base';
  const contact = new THREE.Mesh(new THREE.CylinderGeometry(s.contactDia / 2, s.contactDia / 2, .0016, 28), mat.brass); contact.position.y = -.0008;
  const insul = new THREE.Mesh(lathe([[0, -.0012], [.0072, -.0012], [.0105, -.0035], [.0115, -s.insulator]]), mat.insulator);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(s.majorDia / 2 - .0009, s.majorDia / 2 - .0009, s.shellBottom - s.shellTop, 48, 1, true), mat.brass);
  core.position.y = -(s.shellTop + s.shellBottom) / 2;
  const turns = (s.shellBottom - s.shellTop - .002) / s.pitch;
  const helix = new THREE.Curve(); helix.getPoint = (t, v = new THREE.Vector3()) => {
    const a = t * turns * Math.PI * 2; return v.set(Math.cos(a) * (s.majorDia / 2 - .0009), -(s.shellTop + .001 + t * (s.shellBottom - s.shellTop - .002)), Math.sin(a) * (s.majorDia / 2 - .0009));
  };
  const thread = new THREE.Mesh(new THREE.TubeGeometry(helix, Math.ceil(turns * 48), .00095, 8, false), mat.brass);
  base.add(contact, insul, core, thread); shell.add(tag(base, 'e26'));

  // Shoulder: skirt, straight cone, then a fillet out to the 60.4 mm body (1:1 FCC drawing stations).
  const R = DIM.bodyDia / 2, n = DIM.nose, d = DIM.diffuser;
  const profile = y => { // outer radius at distance y from the tip, for the shoulder zone
    if (y <= n.top) return n.topDia / 2 - .0006;
    if (y <= n.coneEnd) return n.topDia / 2 + (n.coneEndDia - n.topDia) / 2 * (y - n.top) / (n.coneEnd - n.top);
    if (y >= n.bottom) return R;
    const t = (y - n.coneEnd) / (n.bottom - n.coneEnd); return n.coneEndDia / 2 + (R - n.coneEndDia / 2) * (1 - (1 - t) ** 2.2);
  };
  const ys = (a, b, k) => Array.from({length: k + 1}, (_, i) => a + (b - a) * i / k);
  const nosePts = [[s.majorDia / 2 - .0012, -s.shellBottom], [n.topDia / 2 - .0006, -s.shellBottom], ...ys(n.top, d.top, 22).map(y => [profile(y), -y])];
  shell.add(tag(new THREE.Mesh(lathe(nosePts), mat.white), 'nose'));

  // LED diffuser: carries on the fillet from the seam, then a straight 60.4 mm cylinder (glows when the bulb is on).
  const diffPts = [...ys(d.top, n.bottom, 10).map(y => [profile(y) + .0001, -y]), [R, -d.bottom]];
  mat.diffuser.map = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 8; const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 8); g.fillStyle = 'rgba(150,152,150,.55)'; for (let k = 0; k < 8; k++) g.fillRect(k * 64 + 63, 0, 2, 8); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const diffuser = new THREE.Mesh(lathe(diffPts), mat.diffuser); shell.add(tag(diffuser, 'diffuser'));
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(DIM.ring.dia / 2, DIM.ring.dia / 2, DIM.ring.bottom - DIM.ring.top, 64), mat.ring);
  ring.position.y = -(DIM.ring.top + DIM.ring.bottom) / 2; shell.add(tag(ring, 'ring'));

  // Telescopic rod: hidden inside when collapsed, shows when the mount is pulled down.
  const extend = new THREE.Group(); extend.name = 'Telescopic stage'; root.add(extend);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.0085, .0085, DIM.extendTravel + .004, 32), mat.white);
  rod.position.y = -DIM.ring.bottom + (DIM.extendTravel + .004) / 2 - .002; extend.add(tag(rod, 'rod'));

  // Yoke (pan) with the one-sided tilt arm and hinge disc.
  const yoke = new THREE.Group(); yoke.name = 'Pan swivel'; yoke.position.y = -DIM.ring.bottom; extend.add(yoke);
  const yk = DIM.yoke;
  const YR = yk.dia / 2, ykBody = new THREE.Mesh(lathe([[0, 0], [YR, 0], [YR, -(yk.bottom - yk.top)], [0, -(yk.bottom - yk.top)]]), mat.white);
  yoke.add(tag(ykBody, 'yoke'));
  const word = new THREE.Mesh(new THREE.CylinderGeometry(YR + .0002, YR + .0002, .009, 32, 1, true, -.38, .76), new THREE.MeshStandardMaterial({map: wyzeWord(), roughness: .5, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2}));
  word.position.y = -.010; word.rotation.y = Math.PI / 2 + Math.PI; yoke.add(tag(word, 'yoke'));
  const a = DIM.arm, hd = DIM.head;
  const pivotY = -(a.pivotFromTip - DIM.ring.bottom), yokeLen = yk.bottom - yk.top;
  // Two side paddles (FCC photos EP-003-008/009): full collar width where they leave the collar, curving in to a
  // ~30 mm paddle with a round end around the 18.5 mm hinge cap; outer face flush with the body edge.
  const inner = hd.w / 2 + .0004, Rk = yk.dia / 2, PW = a.discDia * .8, top0 = -yokeLen + .004, neck = top0 - .014;
  const side2d = new THREE.Shape(); side2d.moveTo(-Rk, top0); side2d.lineTo(Rk, top0);
  for (let i = 1; i <= 10; i++) { const t = i / 10, e = 1 - (1 - t) ** 2; side2d.lineTo(Rk - (Rk - PW) * e, top0 + (neck - top0) * t); }
  side2d.lineTo(PW, pivotY); side2d.absarc(0, pivotY, PW, 0, -Math.PI, true);
  for (let i = 0; i <= 10; i++) { const t = 1 - i / 10, e = 1 - (1 - t) ** 2; side2d.lineTo(-(Rk - (Rk - PW) * e), top0 + (neck - top0) * t); }
  const armT = Rk - inner + .0003;
  const armGeo = new THREE.ExtrudeGeometry(side2d, {depth: armT, bevelEnabled: true, bevelThickness: .0004, bevelSize: .0006, bevelSegments: 3, curveSegments: 28});
  armGeo.rotateY(Math.PI / 2); // outline (z, y) in the side plane; thickness along +x
  { // where the paddle leaves the round collar, keep it inside the collar's circle so it grows out of it (no corners poking out)
    const P = armGeo.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const X = inner + P.getX(i), y = P.getY(i), z = P.getZ(i);
      const t = THREE.MathUtils.smoothstep((top0 - y) / (top0 - neck + .004), 0, 1);
      const lim = Math.sqrt(Math.max(Rk * Rk - X * X, 0)) * (1 - t) + Rk * t;
      if (Math.abs(z) > lim) P.setZ(i, Math.sign(z) * lim);
    }
    armGeo.computeVertexNormals();
  }
  for (const side of [1, -1]) {
    const arm = new THREE.Mesh(armGeo, mat.white); arm.position.x = side * inner; arm.scale.x = side; yoke.add(tag(arm, 'arm'));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(a.discDia / 2, a.discDia / 2, .0008, 48), new THREE.MeshStandardMaterial({color: 0xe9e9e6, roughness: .32})); cap.rotation.z = Math.PI / 2; cap.position.set(side * (inner + armT + .0006), pivotY, 0); yoke.add(tag(cap, 'arm'));
  }

  // Camera head on the tilt hinge. Head-local: +Z = lens direction, +Y = top, +X = arm side.
  const tilt = new THREE.Group(); tilt.name = 'Tilt hinge'; tilt.position.y = pivotY; yoke.add(tilt);
  const head = new THREE.Group(); head.name = 'Camera head'; head.position.z = hd.centerAhead; tilt.add(head);
  const housing = new THREE.Mesh(roundedBox(hd.w, hd.h, hd.d, hd.radius), mat.white); head.add(tag(housing, 'head'));
  const fz = hd.d / 2 + .0001;
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(roundedRectShape(hd.w - 2 * hd.frame, hd.h - 2 * hd.frame, hd.radius - .0015)), mat.glass);
  glass.position.z = fz + .0002; head.add(tag(glass, 'head'));
  // Lens: barrel rings and glass (behind the front window).
  const L = DIM.lens;
  const lens = new THREE.Group(); lens.position.set(0, L.centerUp, fz - .0006);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(L.outerDia / 2, L.outerDia / 2, .002, 40), mat.lensBarrel); barrel.rotation.x = Math.PI / 2;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(L.outerDia / 2 * .97, .0008, 10, 48), new THREE.MeshStandardMaterial({color: 0x45494e, roughness: .3, metalness: .5})); ring2.position.z = .0011;
  const ring3 = new THREE.Mesh(new THREE.TorusGeometry(L.outerDia / 2 * .62, .0006, 10, 40), mat.lensBarrel); ring3.position.z = .0011; lens.add(ring3);
  const lglass = new THREE.Mesh(new THREE.SphereGeometry(L.glassDia / 2, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2.6), mat.lensGlass); lglass.rotation.x = Math.PI / 2; lglass.position.z = .0004;
  lens.add(barrel, ring2, lglass); head.add(tag(lens, 'lens'));
  const lensMarker = new THREE.Object3D(); lensMarker.name = 'Lens optical centre'; lensMarker.position.set(0, L.centerUp, fz + .001); head.add(lensMarker);
  const irs = DIM.irLeds.map(([x, y]) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.0024, .0024, .0012, 20), mat.irLed); m.rotation.x = Math.PI / 2; m.position.set(x, y, fz - .0003); head.add(m); return m; });
  irs.forEach(m => tag(m, 'ir'));
  const status = new THREE.Mesh(new THREE.CircleGeometry(.0011, 20), mat.status); status.position.set(DIM.statusLight[0], DIM.statusLight[1], fz + .0004); head.add(tag(status, 'status'));
  const statusGlow = new THREE.PointLight(0xff0000, 0, .05, 2); statusGlow.position.copy(status.position).add(new THREE.Vector3(0, 0, .003)); head.add(statusGlow);
  // Soft halo so the 2 mm light can be seen from across the room (drawn only, not a part).
  const haloTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({map: haloTex, color: 0xff0000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0}));
  halo.scale.setScalar(.014); halo.position.copy(status.position).add(new THREE.Vector3(0, 0, .001)); halo.raycast = () => {}; head.add(halo);
  const mic = new THREE.Mesh(new THREE.CircleGeometry(.00045, 12), mat.dark); mic.position.set(DIM.mic[0], DIM.mic[1], fz + .0004); head.add(tag(mic, 'mic'));
  // Bolt mark on the top edge near the front (FCC photo p.4).
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(.006, .004), new THREE.MeshBasicMaterial({map: textTexture([['ϟ', 6, 50, 'bold 56px Helvetica']], {w: 64, h: 64, ink: '#a3a6a7'})}));
  mark.rotation.x = -Math.PI / 2; mark.position.set(.012, hd.h / 2 + .0001, fz - .006); head.add(tag(mark, 'head'));
  // Back: grille + label (one textured panel).
  const back = new THREE.Mesh(new THREE.PlaneGeometry(hd.w - .006, (hd.w - .006) * 620 / 512 * .82), new THREE.MeshStandardMaterial({map: backTexture(), roughness: .5}));
  back.rotation.y = Math.PI; back.position.z = -hd.d / 2 - .0001; head.add(tag(back, 'speaker'));
  // Bottom: SETUP / microSD flap.
  const flap = new THREE.Mesh(new THREE.ShapeGeometry(roundedRectShape(DIM.flap.w, DIM.flap.d, .003)), new THREE.MeshStandardMaterial({map: flapTexture(), roughness: .8}));
  flap.rotation.x = Math.PI / 2; flap.position.set(0, -hd.h / 2 - .0002, -.004); head.add(tag(flap, 'flap'));

  const internals = withInternals ? buildInternals({shell, head, yoke}) : null;
  internals?.setVisible(false);

  // Light from the LED bulb (800 lm, 3000 K). Intensity set by setBulb().
  const bulbLight = new THREE.PointLight(0xffc98a, 0, 7, 2); bulbLight.position.y = -(d.top + d.bottom) / 2; root.add(bulbLight);
  const irLight = new THREE.SpotLight(0xff3020, 0, 7, THREE.MathUtils.degToRad(78), .6, 2);
  irLight.position.copy(lensMarker.position); head.add(irLight); const irTarget = new THREE.Object3D(); irTarget.position.set(0, L.centerUp, 1); head.add(irTarget); irLight.target = irTarget;
  irLight.userData.irOnly = true;

  const state = {extend: 0, pan: 0, tilt: 50, bulb: 0, ir: false, status: '#000', level: 'outside'};
  const api = {
    root, parts, internals, lensMarker, head, tilt, yoke, bulbLight, irLight, state,
    setExtension(mm) { state.extend = THREE.MathUtils.clamp(mm, 0, DIM.extendTravel * 1000); extend.position.y = -state.extend / 1000; },
    setPan(deg) { state.pan = deg; yoke.rotation.y = THREE.MathUtils.degToRad(deg); },
    // tilt: 0 = lens straight down the bulb axis (as in the FCC photos), 90 = straight ahead.
    setTilt(deg) { state.tilt = THREE.MathUtils.clamp(deg, 0, 90); tilt.rotation.x = THREE.MathUtils.degToRad(90 - state.tilt); },
    setBulb(level) { // 0..1 of 800 lm
      state.bulb = level; mat.diffuser.emissiveIntensity = level * 1.6; bulbLight.intensity = state.level === 'outside' ? level * 6.4 : 0; internals?.setBulb(level); // no light without shadows can leak into the head while looking inside // ~800 lm point source at full
    },
    setIR(on) { state.ir = on; mat.irLed.emissiveIntensity = on ? .9 : 0; irLight.intensity = on ? 3 : 0; internals?.setIR(on); },
    setStatusColor(css) { state.status = css; const c = new THREE.Color(css); mat.status.emissive.copy(c); mat.status.color.set(css === '#000' ? 0x101010 : c); statusGlow.color.copy(c); statusGlow.intensity = css === '#000' ? 0 : .02; halo.material.color.copy(c); halo.material.opacity = css === '#000' ? 0 : .9; internals?.setStatus(css); },
    setLevel(level) { // outside | inside | board | chip: ghost every outer surface so the insides show
      state.level = level;
      const ghost = level === 'outside' ? null : level === 'inside' ? .16 : level === 'board' ? .07 : .04;
      root.traverse(o => {
        if (!o.isMesh || o.userData.internal) return;
        for (const m of [].concat(o.material)) {
          m.userData.base ??= {transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite};
          const b = m.userData.base;
          m.transparent = ghost !== null || b.transparent; m.opacity = ghost !== null ? Math.min(b.opacity, ghost) : b.opacity; m.depthWrite = ghost === null && b.depthWrite; m.needsUpdate = true;
        }
      });
      internals?.setLevel(level); api.setBulb(state.bulb);
    },
    lensDirection(target = new THREE.Vector3()) { return target.set(0, 0, 1).transformDirection(head.matrixWorld); }
  };
  api.setTilt(state.tilt);
  return api;
}

export function roundedRectShape(w, h, r) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r);
  s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}
