import * as THREE from 'three';
import {HOME_MODELS} from './home/home-models.mjs'; // HOME FARM (21 Dec 2026): two home printers replay like the Giga
import {axisStepSeconds,createAxisController} from './axis-controller.mjs';
import {createPrintProcess} from './print-process.mjs';
import {IS_GABE, HAS_GABE_JOBS} from './b19/edition.mjs';
import {REAL_PLATES} from './real-plates.mjs';
import {membersOnly} from './mobile-assets.mjs';

const jobs = {
  A1: {key:'a1', label:'Saved Siren set · A1 PETG'},
  A2L: {key:'a2l', label:'Saved Graboid Frame ×2 · A2L PLA'},
  Giga: {key:'godzilla2', label:'Saved Graboid Backing · recorded path only · second nozzle unverified'},
};
const titanJobs = [
  {
    "key": "sculptures-batch",
    "folder": "batch-jobs",
    "option": "Plate 1 · Sculptures ×4",
    "label": "Archived sculpture plate · PLA"
  },
  {
    "key": "frames-batch",
    "folder": "batch-jobs",
    "option": "Plate 2 · Ornate frames ×3",
    "label": "Archived frame plate · PLA"
  },
  {
    "key": "backings-batch",
    "folder": "batch-jobs",
    "option": "Plate 3 · Solid Cozy backings ×4",
    "label": "Solid Cozy backing plate · PLA"
  }
];
const exactMachineJobs = {};
const cache = new Map();
const stride = 10;
const reviewSeconds = 60;
const topPlateOffset = .0044;
const nozzleOffsetY = -.0625;
const nozzleOffsetZ = .001;
const millimetres = .001;

// Gabe's copy only (b19/edition.mjs): Gabe's own sliced Graboid backing, made from his real G-code
// (Maya Sweatshop folder, his keyhole backing G-code sliced for Hawk, 19 Dec 2026) by tools/gcode-to-replay.mjs.
// It was sliced for Hawk; Werewolf and Vampire are A1s too. Bones runs its own print lane, so it is left out.
const gabeJobs = {
  hawk:{key:'graboid-keyhole-r2', folder:'gabe-jobs', option:'Graboid Backing Keyhole R2', label:'Graboid Backing Keyhole R2 · A1 PLA · Gabe\'s sliced file'},
  werewolf:{key:'graboid-keyhole-r2', folder:'gabe-jobs', option:'Graboid Backing Keyhole R2', label:'Graboid Backing Keyhole R2 · A1 PLA · sliced for Hawk'},
  vampire:{key:'graboid-keyhole-r2', folder:'gabe-jobs', option:'Graboid Backing Keyhole R2', label:'Graboid Backing Keyhole R2 · A1 PLA · sliced for Hawk'},
};

export function simulationJobs(model, machineId) {
  // 20 Dec 2026: every printer runs the plates Gabe really prints on it (real-plates.mjs), in both editions.
  const real = REAL_PLATES[machineId];
  if (real?.length) return real.map(plate => ({key:plate.key, folder:plate.folder, option:`${plate.title} ×${plate.count}`,
    label:`${plate.title} ×${plate.count} · ${model} ${plate.material} · ${plate.practice ? 'practice plate' : "Gabe's file"}`}));
  const gabe = HAS_GABE_JOBS && model === 'A1' ? gabeJobs[machineId] : null;
  if (gabe) return [gabe, ...simulationJobs(model, `${machineId}:practice`)];
  if (model === 'A2L' && machineId === 'titan-2') return titanJobs;
  const match = jobs[model];
  if (!match) return [];
  const exact = exactMachineJobs[machineId];
  const family = model==='Giga' ? match : {...match, option:`${model} family comparison`,
    label:`${match.label} · model-family comparison`};
  return exact ? [exact, family] : [family];
}

function resolveJob(model, machineId, key) {
  const options = simulationJobs(model, machineId);
  return options.find(job => job.key === key) ?? options[0];
}

export function simulationAvailability(model, machineId, key) {
  const job = resolveJob(model, machineId, key);
  return job
    ? {available:true, label:job.label}
    : {available:false, label:'A matching saved printer job is needed for replay.'};
}

function component(fetchResponse) {
  if (!fetchResponse.ok) throw new Error(`Could not load saved print (${fetchResponse.status})`);
  return fetchResponse;
}

function vertexBuffers(rows, source) {
  const starts = new Float32Array(source.depositionSegments * 3);
  const ends = new Float32Array(starts.length);
  const metrics = new Float32Array(starts.length);
  const depositedThrough = new Uint32Array(source.points);
  const xCenter = source.dimensionsMm[0] * .5;
  const yCenter = source.dimensionsMm[1] * .5;
  function storePoint(target, index, endpoint, layerHeight) {
    target[index] = (rows[endpoint] - xCenter) * millimetres;
    target[index + 1] = (rows[endpoint + 2] - layerHeight * .5) * millimetres + topPlateOffset;
    target[index + 2] = (yCenter - rows[endpoint + 1]) * millimetres;
  }
  let segments = 0;
  for (let i = 1; i < source.points; i++) {
    const start = (i - 1) * stride;
    const end = i * stride;
    const width = rows[end + 4];
    if (width > 0) {
      const offset = segments * 3;
      storePoint(starts, offset, start, rows[end + 5]);
      storePoint(ends, offset, end, rows[end + 5]);
      metrics[offset] = width * millimetres;
      metrics[offset + 1] = rows[end + 5] * millimetres;
      metrics[offset + 2] = rows[end + 7];
      segments++;
    }
    depositedThrough[i] = segments;
  }
  if (segments !== source.depositionSegments) throw new Error('Saved print geometry is incomplete.');
  return {
    startPoint:new THREE.InstancedBufferAttribute(starts, 3),
    endPoint:new THREE.InstancedBufferAttribute(ends, 3),
    bead:new THREE.InstancedBufferAttribute(metrics, 3),
    depositedThrough,
  };
}

// 20 Dec 2026 (speed-looks, Claude): the packed site stores replays in a smaller lossless layout, "SWR2". Header:
// 'SWR2', stride, value count (uint32, little-endian). Then each column's values as differences from the row before
// (uint32, wrapping), split into four byte planes, which gzip packs 1.8-4.6x tighter. Decoding gives back the exact
// same float bits (the packer checks this, and the job's dataSHA256 still matches). Old plain replays load as before.
function unshuffleReplay(bytes) {
  const input = new Uint8Array(bytes);
  if (!(input[0] === 0x53 && input[1] === 0x57 && input[2] === 0x52 && input[3] === 0x32)) return bytes;
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const columns = view.getUint32(4, true), count = view.getUint32(8, true), rowsCount = count / columns;
  if (!Number.isInteger(rowsCount) || input.byteLength !== 12 + count * 4) throw new Error('Saved print data is incomplete.');
  const out = new Uint32Array(count);
  let at = 12;
  for (let c = 0; c < columns; c++) {
    const p0 = at, p1 = at + rowsCount, p2 = at + 2 * rowsCount, p3 = at + 3 * rowsCount;
    let value = 0;
    for (let i = 0; i < rowsCount; i++) {
      value = (value + (input[p0 + i] | input[p1 + i] << 8 | input[p2 + i] << 16 | input[p3 + i] << 24)) >>> 0;
      out[i * columns + c] = value;
    }
    at += 4 * rowsCount;
  }
  return out.buffer;
}

async function loadJob({key, folder:sourceFolder = 'jobs'}) {
  const folder = new URL(`./${sourceFolder}/`, import.meta.url);
  // Signed out on the public link: Gabe's plates stay on the server (b19/members.mjs); only practice plates run.
  if (membersOnly(new URL(`${key}.json`, folder))) throw new Error('Sign in to load this saved print.');
  const [metadata, compressed] = await Promise.all([
    fetch(new URL(`${key}.json`, folder)).then(component),
    fetch(new URL(`${key}.f32.gz`, folder)).then(component),
  ]);
  const source = await metadata.json();
  if (source.format !== 'sweatshop-replay-f32-v1') throw new Error('Saved print format is unsupported.');
  // Some hosts hand the replay over already unzipped; only unzip when the gzip mark is there.
  let raw = new Uint8Array(await compressed.arrayBuffer());
  if (raw[0] === 0x50 && raw[1] === 0x4b) { // the phone-link host stores the replay as a one-file zip
    const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    const method = view.getUint16(8, true), size = view.getUint32(18, true);
    const start = 30 + view.getUint16(26, true) + view.getUint16(28, true);
    const body = raw.subarray(start, start + size);
    raw = method === 8 ? new Uint8Array(await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : body.slice();
  }
  const bytes = raw[0] === 0x1f && raw[1] === 0x8b
    ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const rows = new Float32Array(unshuffleReplay(bytes));
  if (source.points < 2 || source.points * stride !== rows.length) throw new Error('Saved print data is incomplete.');
  return {source, rows, ...vertexBuffers(rows, source)};
}

function fetchJob(info) {
  const cacheKey = `${info.folder ?? 'jobs'}/${info.key}`;
  if (!cache.has(cacheKey)) {
    const pending = loadJob(info).catch(error => {
      cache.delete(cacheKey);
      throw error;
    });
    cache.set(cacheKey, pending);
  }
  return cache.get(cacheKey);
}

// An indexed rectangular bead in XY cross-section and along local z.
const beadVertices = new Float32Array([
  -.5,-.5,0, .5,-.5,0, -.5,.5,0, .5,.5,0,
  -.5,-.5,1, .5,-.5,1, -.5,.5,1, .5,.5,1,
]);
const beadIndices = [0,2,1, 1,2,3, 4,5,6, 5,7,6, 0,4,2, 4,6,2,
  1,3,5, 5,3,7, 2,6,3, 3,6,7, 0,1,4, 4,1,5];

function storeColors(source) {
  const first = new THREE.Color(source.colors[0]);
  // Keep black PLA legible on the already-dark build plate under nominal light.
  if (first.r + first.g + first.b < .045) first.setHex(0x222426);
  return {colorOne:{value:first}, colorTwo:{value:new THREE.Color(source.colors[1] ?? source.colors[0])}};
}

function makeMaterial(source) {
  return new THREE.ShaderMaterial({
    uniforms:storeColors(source),
    vertexShader:`
      attribute vec3 startPoint;
      attribute vec3 endPoint;
      attribute vec3 bead;
      varying vec2 profile;
      varying float filament;
      void main() {
        vec2 delta = endPoint.xz - startPoint.xz;
        float span = max(0.0000001, length(delta));
        vec2 across = vec2(-delta.y, delta.x) / span;
        vec3 point = mix(startPoint, endPoint, position.z);
        point.xz += across * position.x * bead.x;
        point.y += position.y * bead.y;
        profile = position.xy;
        filament = bead.z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.0);
      }
    `,
    fragmentShader:`
      uniform vec3 colorOne;
      uniform vec3 colorTwo;
      varying vec2 profile;
      varying float filament;
      void main() {
        vec3 color = mix(colorOne, colorTwo, step(0.5, filament));
        float shade = 0.77 + 0.22 * profile.y + 0.13 * profile.x;
        gl_FragColor = vec4(color * shade, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side:THREE.DoubleSide,
  });
}

function portion(bed, job, material, isActive) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(beadVertices, 3));
  geometry.setIndex(beadIndices);
  for (const attr of ['startPoint','endPoint','bead']) {
    const buffer = isActive
      ? new THREE.InstancedBufferAttribute(new Float32Array(3), 3).setUsage(THREE.DynamicDrawUsage)
      : job[attr];
    geometry.setAttribute(attr, buffer);
  }
  geometry.instanceCount = 0;
  const [xRange,yRange,zRange] = job.source.depositionBoundsMm;
  const [width,depth] = job.source.dimensionsMm;
  // The shader maps the unit bead onto the physical plate. Keep Three.js's
  // selection-box measurement in physical units as well.
  geometry.boundingBox = new THREE.Box3(
    new THREE.Vector3((xRange[0] - width / 2 - 1) * millimetres, topPlateOffset,
      (depth / 2 - yRange[1] - 1) * millimetres),
    new THREE.Vector3((xRange[1] - width / 2 + 1) * millimetres,
      topPlateOffset + zRange[1] * millimetres, (depth / 2 - yRange[0] + 1) * millimetres),
  );
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = isActive ? 'Current extruded bead' : 'Saved job deposits on the build plate';
  mesh.frustumCulled = false;
  bed.add(mesh);
  return mesh;
}

function reachedRow(rows, count, seconds) {
  let low = 0;
  let high = count;
  while (low + 1 < high) {
    const mid = (low + high) >>> 1;
    if (rows[mid * stride + 3] <= seconds) low = mid;
    else high = mid;
  }
  return low;
}

function stepFraction(rows, start, end, seconds) {
  const duration = rows[end + 3] - rows[start + 3];
  return duration > 0 ? THREE.MathUtils.clamp((seconds - rows[start + 3]) / duration, 0, 1) : 0;
}

function fillActiveGeometry(mesh, job, painted, fraction) {
  const geometry = mesh.geometry;
  if (fraction <= 0) {
    geometry.instanceCount = 0;
    return;
  }
  const from = geometry.getAttribute('startPoint');
  const to = geometry.getAttribute('endPoint');
  const bead = geometry.getAttribute('bead');
  const offset = painted * 3;
  const bakedStart = job.startPoint.array;
  const bakedEnd = job.endPoint.array;
  for (let i = 0; i < 3; i++) {
    from.array[i] = bakedStart[offset + i];
    to.array[i] = THREE.MathUtils.lerp(bakedStart[offset + i], bakedEnd[offset + i], fraction);
    bead.array[i] = job.bead.array[offset + i];
  }
  from.needsUpdate = to.needsUpdate = bead.needsUpdate = true;
  geometry.instanceCount = 1;
}

export function attachSimulation(printer) {
  const {group,machine} = printer;
  const fixedBed = machine.model === 'Giga' || HOME_MODELS.fixedPlate[machine.model] === true; // HOME FARM
  const lift = group.getObjectByName('Moving Z gantry');
  const beam = fixedBed ? group.getObjectByName('Moving Y bridge') : null;
  const recordedHead = fixedBed ? group.getObjectByName('Printhead 1') : null;
  const head = group.getObjectByName(fixedBed ? 'Paired X printheads' : 'Moving X printhead');
  const bed = fixedBed ? new THREE.Group() : group.getObjectByName('Moving Y carriage');
  if (fixedBed) {
    bed.name = 'Fixed recording plate';
    bed.position.y = group.getObjectByName('Fixed PEI heatbed panel')?.position.y ?? .232;
    group.add(bed);
  }
  let job, info, complete, active, material, drive, process;
  let loadRequest = 0;
  let lastProcessTime = 0;
  let lastTraceTime = 0;
  let hasFinished = false;

  function stop() {
    loadRequest++;
    job = info = undefined;
    printer.home();
    for (const mesh of [complete, active]) {
      if (!mesh) continue;
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    material?.dispose();
    complete = active = material = drive = process = undefined;
    hasFinished = false;
  }

  function injectFault(cause) {
    return Boolean(process && !hasFinished && process.trip(cause, lastProcessTime, lastTraceTime));
  }

  async function prepare(key) {
    const next = resolveJob(machine.model, machine.id, key);
    if (!next) throw new Error(simulationAvailability(machine.model, machine.id).label);
    if (!lift || !bed || !head || fixedBed && (!beam || !recordedHead)) {
      throw new Error('Printer model has no verified moving carriage.');
    }
    const request = ++loadRequest;
    const loaded = await fetchJob(next);
    if (request === loadRequest) {
      job = loaded;
      info = next;
    }
    return loaded.source;
  }

  function at(elapsed, {feedTime=false, solvedPose=false} = {}) {
    if (!job) return {label:'Loading saved print…', progress:0};
    if (!complete) {
      material = makeMaterial(job.source);
      complete = portion(bed, job, material, false);
      active = portion(bed, job, material, true);
      const initial = Array.from(job.rows.subarray(0, 3));
      process = createPrintProcess(job.source.material[0]);
      drive = {
        ...createAxisController(machine.model, initial, job.source.dimensionsMm),
        tick:0, row:0, feed:[0,0,0], target:initial, state:initial.map(position=>({position,force:0})),
      };
    }
    const {rows, source, depositedThrough} = job;
    const finalTime = rows[(source.points - 1) * stride + 3];
    const clockScale = feedTime ? 1 : finalTime / reviewSeconds;
    const processTime = Math.max(0, elapsed * clockScale);
    const traceTime = process.stopAt() ?? Math.min(processTime, finalTime);
    const progress = traceTime / finalTime;
    const filamentArea = Math.PI * (source.filamentDiameterMm * .5) ** 2;
    const current = reachedRow(rows, source.points, traceTime);
    const start = current * stride;
    const next = Math.min(current + 1, source.points - 1);
    const end = next * stride;
    const p = stepFraction(rows, start, end, traceTime);
    const coordinate = index => THREE.MathUtils.lerp(rows[start + index], rows[end + index], p);

    // Catch up at the same fixed step even when the browser presents frames at a different rate.
    const endTick = Math.floor(traceTime / axisStepSeconds);
    if (endTick < drive.tick) {
      const initial = Array.from(rows.subarray(0, 3));
      process = createPrintProcess(source.material[0]);
      Object.assign(drive, createAxisController(machine.model, initial, source.dimensionsMm), {
        tick:0, row:0, target:initial, state:initial.map(position=>({position,force:0})),
      });
    }
    const sample = drive.target;
    while (drive.tick < endTick) {
      const stepTime = ++drive.tick * axisStepSeconds;
      while (drive.row < source.points - 1 && rows[(drive.row + 1) * stride + 3] <= stepTime) drive.row++;
      const a = drive.row * stride;
      const b = Math.min(drive.row + 1, source.points - 1) * stride;
      const fraction = stepFraction(rows, a, b, stepTime);
      const duration = rows[b + 3] - rows[a + 3];
      for (let i = 0; i < 3; i++) {
        sample[i] = THREE.MathUtils.lerp(rows[a + i], rows[b + i], fraction);
        drive.feed[i] = duration > 0 ? (rows[b + i] - rows[a + i]) / duration : 0;
      }
      drive.state = drive.advance(sample, drive.feed);
      const filamentRate = duration > 0 ? (rows[b + 6] - rows[a + 6]) / duration : 0;
      process.advance(axisStepSeconds, filamentArea * filamentRate);
    }
    const commanded = [coordinate(0),coordinate(1),coordinate(2)];
    const solved = drive.state.map(axis=>axis.position);
    const [x,y,z] = solvedPose ? solved : commanded;
    const plateX = (x - source.dimensionsMm[0] * .5) * millimetres;
    const plateZ = (source.dimensionsMm[1] * .5 - y) * millimetres;
    const plateY = bed.position.y + topPlateOffset + z * millimetres;
    if (fixedBed) {
      // The exported job contains one XYZ/E trajectory. The second head is visible
      // on the shared carriage, but there is no generated second deposition path.
      head.position.x = plateX - recordedHead.position.x;
      beam.position.z = plateZ - recordedHead.position.z - .012;
      lift.position.y = plateY - recordedHead.position.y + .065;
    } else {
      head.position.x = plateX;
      bed.position.z = nozzleOffsetZ - plateZ;
      lift.position.y = plateY - nozzleOffsetY;
    }
    printer.feed?.(coordinate(6), Math.round(rows[end + 7]));

    const painted = depositedThrough[current];
    complete.geometry.instanceCount = painted;
    fillActiveGeometry(active, job, painted, painted === depositedThrough[next] ? 0 : p);
    const layer = rows[end + 8];
    const {fault,faultStop,...processTelemetry} = process.getTelemetry(processTime);
    lastProcessTime = processTime;
    lastTraceTime = traceTime;
    hasFinished = progress === 1;
    const displayName = info.folder ? info.option : source.name;
    const completedLabel = info.folder ? `Saved print complete · ${displayName}` : 'Saved print complete';
    const labels = {jam:'Virtual filament jam · deposition halted', cold:'Virtual low nozzle temperature · deposition halted'};
    return {
      progress,
      layer,
      totalLayers:source.layers,
      label:fault ? labels[fault] : hasFinished ? completedLabel : `Layer ${layer} of ${source.layers} · ${displayName}`,
      done:hasFinished,
      fault,
      faultStop,
      telemetry:{
        commandedMm:commanded,
        solvedMm:solved,
        errorMm:Math.hypot(...commanded.map((axis,index)=>axis-solved[index])),
        axisForceN:drive.state.map(axis=>axis.force),
        fixedHz:1 / axisStepSeconds,
        feedElapsedSeconds:traceTime,
        feedTotalSeconds:finalTime,
        ...processTelemetry,
      },
    };
  }

  return {prepare, at, stop, injectFault};
}
