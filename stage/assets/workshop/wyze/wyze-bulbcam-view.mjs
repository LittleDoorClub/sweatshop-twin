// Simulated picture from the Bulb Cam lens. The real lens is a fisheye: 144° wide, 82.5° tall,
// 166° corner to corner (Wyze tech specs). An equidistant fisheye with 72° at the half-width
// reproduces all three numbers (72 x 9/16 = 40.5°, 72 x 1.147 = 82.6°), so the scene is captured
// into a cube map at the lens and re-projected with that mapping. Output: 16:9 like 2304 x 1296.
import * as THREE from 'three';
import {SPECS} from './wyze-bulbcam-data.mjs';

const HALF_W = THREE.MathUtils.degToRad(SPECS.fovDeg.horizontal / 2);

const frag = `
uniform samplerCube cube; uniform mat3 lensToWorld; uniform float halfW, aspect, night, gain, noise, time, cameraOn;
varying vec2 vUv;
float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+time)*43758.5453);}
void main(){
  vec2 p = vec2(vUv.x*2.-1., (1.-vUv.y*2.)/aspect); // flipped Y so readback comes out top-down
  float r = length(p); float th = r*halfW; float ph = atan(p.y, p.x);
  vec3 dl = vec3(-sin(th)*cos(ph), sin(th)*sin(ph), cos(th));
  vec3 c = textureCube(cube, lensToWorld*dl).rgb * gain;
  if(night>.5){ float l = dot(c, vec3(.33,.45,.22)); c = vec3(l)*vec3(.96,1.,1.02); }
  c += (rnd(vUv*vec2(913.,577.))-.5)*noise;
  float v = smoothstep(1.35, .55, r); c *= mix(.78, 1., v); // lens fall-off at the corners
  gl_FragColor = vec4(c*cameraOn, 1.);
}`;
const vert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export function lensDirection(u, v, aspect = 16 / 9) { // u,v in 0..1 (top-left origin) -> head-local direction
  const px = u * 2 - 1, py = (1 - v * 2) / aspect, r = Math.hypot(px, py), th = r * HALF_W, ph = Math.atan2(py, px);
  return new THREE.Vector3(-Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th));
}

export function createBulbCamView({renderer, scene, model, canvas, width = 480, cubeSize = 256, fps = 8}) {
  const height = Math.round(width * 9 / 16);
  const cubeRT = new THREE.WebGLCubeRenderTarget(cubeSize, {type: THREE.HalfFloatType});
  const cubeCam = new THREE.CubeCamera(.015, 40, cubeRT);
  const out = new THREE.WebGLRenderTarget(width, height);
  const lensToWorld = new THREE.Matrix3();
  const quadMat = new THREE.ShaderMaterial({vertexShader: vert, fragmentShader: frag, depthTest: false,
    uniforms: {cube: {value: cubeRT.texture}, lensToWorld: {value: lensToWorld}, halfW: {value: HALF_W}, aspect: {value: 16 / 9},
      night: {value: 0}, gain: {value: 1}, noise: {value: .015}, time: {value: 0}, cameraOn: {value: 1}}});
  const quadScene = new THREE.Scene(); const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMat));
  const pixels = new Uint8Array(width * height * 4);
  const ctx = canvas.getContext('2d'); canvas.width = width; canvas.height = height;
  const image = ctx.createImageData(width, height);
  const work = document.createElement('canvas'); work.width = width; work.height = height; const wctx = work.getContext('2d');
  const grid = {cols: 8, rows: 6}; let prevLuma = null; let focus = {x: 0, y: 0, w: 1, h: 1};
  let last = 0, busy = false, frame = 0, ae = null, lastNight = false;

  function capture(report) {
    model.root.updateWorldMatrix(true, true);
    const lens = model.lensMarker.getWorldPosition(new THREE.Vector3());
    lensToWorld.setFromMatrix4(model.head.matrixWorld);
    cubeCam.position.copy(lens); cubeCam.updateMatrixWorld(true);
    // The lens cannot see its own housing or the drawn view cone.
    const hidden = []; model.root.traverse(o => { if (o.isMesh || o.isLine || o.isSprite) hidden.push(o); });
    const vis = hidden.map(m => m.visible); hidden.forEach(m => { m.visible = false; });
    const irWas = model.irLight.visible; model.irLight.visible = report.irOn;
    cubeCam.update(renderer, scene);
    model.irLight.visible = irWas; hidden.forEach((m, i) => { m.visible = vis[i]; });
    // Exposure: auto gain, like the camera's AE. Start from the light level, then steer on the measured picture.
    const lux = Math.max(.05, report.lux + (report.irOn ? 6 : 0));
    if (ae === null || report.night !== lastNight) ae = THREE.MathUtils.clamp(Math.pow(120 / lux, .32), .5, 2.6);
    lastNight = report.night;
    quadMat.uniforms.gain.value = ae;
    quadMat.uniforms.noise.value = THREE.MathUtils.clamp(.012 + .05 / Math.sqrt(lux), .012, .09);
    quadMat.uniforms.night.value = report.night ? 1 : 0;
    quadMat.uniforms.cameraOn.value = report.online && report.cameraOn ? 1 : 0;
    quadMat.uniforms.time.value = (frame++ % 997) * .37;
    const prev = renderer.getRenderTarget(); renderer.setRenderTarget(out); renderer.render(quadScene, quadCam); renderer.setRenderTarget(prev);
  }

  function detect(report, device) {
    const {cols, rows} = grid, cw = Math.floor(width / cols), ch = Math.floor(height / rows), step = 6;
    const luma = new Float32Array(Math.ceil(width / step) * Math.ceil(height / step));
    let k = 0; for (let y = 0; y < height; y += step) for (let x = 0; x < width; x += step) { const i = (y * width + x) * 4; luma[k++] = pixels[i] * .3 + pixels[i + 1] * .59 + pixels[i + 2] * .11; }
    if (prevLuma && report.online && report.cameraOn) {
      const changed = new Float32Array(cols * rows), counts = new Float32Array(cols * rows); k = 0;
      for (let y = 0; y < height; y += step) for (let x = 0; x < width; x += step, k++) {
        const c = Math.min(cols - 1, Math.floor(x / cw)) + Math.min(rows - 1, Math.floor(y / ch)) * cols;
        counts[c]++; if (Math.abs(luma[k] - prevLuma[k]) > 14) changed[c]++;
      }
      let best = 0, bi = -1;
      for (let c = 0; c < cols * rows; c++) { if (!report.detection.zone[c]) continue; const f = changed[c] / counts[c]; if (f > best) { best = f; bi = c; } }
      if (bi >= 0) { const region = {x: (bi % cols) / cols, y: Math.floor(bi / cols) / rows, w: 1 / cols, h: 1 / rows}; device?.motion(best, region); }
    }
    prevLuma = luma;
    // Auto exposure: nudge the gain so the average picture level sits near mid-grey (slow, so it never looks like motion).
    let sum = 0; for (let i = 0; i < luma.length; i++) sum += luma[i];
    const mean = Math.max(1, sum / luma.length);
    ae = THREE.MathUtils.clamp(ae * Math.pow(112 / mean, .3), .35, report.night ? 6 : 3);
  }

  function paint(report) {
    for (let y = 0; y < height; y++) image.data.set(pixels.subarray(y * width * 4, (y + 1) * width * 4), y * width * 4);
    wctx.putImageData(image, 0, 0);
    // Smart Focus: digital zoom toward the last motion region.
    const want = report.smartFocus && report.detection.lastMotion ? (() => { const r = report.detection.lastMotion.region; return {x: Math.max(0, r.x + r.w / 2 - .25), y: Math.max(0, r.y + r.h / 2 - .25), w: .5, h: .5}; })() : {x: 0, y: 0, w: 1, h: 1};
    for (const k of ['x', 'y', 'w', 'h']) focus[k] += (want[k] - focus[k]) * .25;
    focus.x = Math.min(focus.x, 1 - focus.w); focus.y = Math.min(focus.y, 1 - focus.h);
    ctx.drawImage(work, focus.x * width, focus.y * height, focus.w * width, focus.h * height, 0, 0, width, height);
    if (report.online && report.cameraOn) overlay(ctx, width, height);
  }

  async function render(now, report, device) {
    if (busy || now - last < 1000 / fps) return false;
    busy = true; last = now;
    try {
      capture(report);
      if (renderer.readRenderTargetPixelsAsync) await renderer.readRenderTargetPixelsAsync(out, 0, 0, width, height, pixels);
      else renderer.readRenderTargetPixels(out, 0, 0, width, height, pixels);
      detect(report, device); paint(report);
    } finally { busy = false; }
    return true;
  }

  return {render, canvas, size: [width, height], dispose() { cubeRT.dispose(); out.dispose(); quadMat.dispose(); }};
}

// Wyze-style burn-in: logo bottom-left, date and time bottom-right (as on other Wyze cams).
function overlay(g, w, h) {
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const t = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  const fs = Math.round(h * .045);
  g.font = '600 ' + fs + 'px Helvetica, Arial'; g.textBaseline = 'bottom';
  g.lineWidth = Math.max(2, fs * .12); g.strokeStyle = 'rgba(0,0,0,.55)'; g.fillStyle = '#fff';
  g.textAlign = 'right'; g.strokeText(t, w - fs * .6, h - fs * .4); g.fillText(t, w - fs * .6, h - fs * .4);
  g.textAlign = 'left'; g.font = '800 ' + Math.round(fs * 1.05) + 'px Helvetica, Arial';
  g.strokeText('WYZE', fs * .6, h - fs * .4); g.fillText('WYZE', fs * .6, h - fs * .4);
}

// Field-of-view cone drawn in the 3D room: the edge of the 16:9 fisheye frame, projected out.
export function buildViewCone(model, {length = 1.7, color = 0x39d0ff} = {}) {
  const group = new THREE.Group(); group.name = 'Bulb Cam field of view'; group.userData.noFocus = true;
  const origin = model.lensMarker.position.clone();
  const edge = [];
  const N = 24;
  for (let i = 0; i < N; i++) edge.push([i / N, 0]);
  for (let i = 0; i < N; i++) edge.push([1, i / N]);
  for (let i = 0; i < N; i++) edge.push([1 - i / N, 1]);
  for (let i = 0; i < N; i++) edge.push([0, 1 - i / N]);
  const pts = edge.map(([u, v]) => lensDirection(u, v).multiplyScalar(length).add(origin));
  const loop = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color, transparent: true, opacity: .85}));
  const rays = [[0, 0], [1, 0], [1, 1], [0, 1], [.5, 0], [.5, 1], [0, .5], [1, .5]].flatMap(([u, v]) => [origin, lensDirection(u, v).multiplyScalar(length).add(origin)]);
  const rayLines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(rays), new THREE.LineBasicMaterial({color, transparent: true, opacity: .3}));
  const pos = [origin.x, origin.y, origin.z]; pts.forEach(p => pos.push(p.x, p.y, p.z));
  const idx = []; for (let i = 1; i <= pts.length; i++) idx.push(0, i, i % pts.length + 1);
  const fanGeo = new THREE.BufferGeometry(); fanGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fanGeo.setIndex(idx);
  const fan = new THREE.Mesh(fanGeo, new THREE.MeshBasicMaterial({color, transparent: true, opacity: .035, side: THREE.DoubleSide, depthWrite: false}));
  group.add(fan, loop, rayLines);
  group.traverse(o => { o.raycast = () => {}; });
  model.head.add(group);
  return group;
}
