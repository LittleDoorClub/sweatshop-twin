import {plateKey} from '../slicing/orca-plates.mjs';
import {sliceMemory} from '../slicing/slice-memory.mjs';
import {compareTwin, prepareTwinSlice, twinContext} from './shadow-twin.mjs';

const reasons = {
  missing_run_provenance: 'Verified print run unavailable',
  unsupported_profile: 'Printer profile unavailable',
  unverified_slice_binding: 'Executed slice binding unavailable',
  unverified_placement: 'Bed placement unavailable',
  unverified_progress: 'Executed progress unavailable',
  progress_regressed: 'Inconsistent executed progress',
  exact_slice_unavailable: 'Matching local Orca slice unavailable',
};

// A bed-local projection of XYZ toolpath segments. It does not animate the live printer rig.
function draw(canvas, model) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const [x, y] = model.bedMm;
  const width = canvas.width, height = canvas.height;
  const maxZ = Math.max(model.bounds?.maxMm[2] ?? 0, ...model.cameras.map(c => c.maxMm?.[2] ?? 0));
  const scale = Math.min((width - 20) / (x + y), (height - 14) / ((x + y) * .32 + maxZ));
  const project = ([px, py, pz]) => [(px - py - (x - y) / 2) * scale + width / 2,
    height - 7 - ((px + py) * .32 + pz) * scale];
  const line = (a, b) => { ctx.moveTo(...project(a)); ctx.lineTo(...project(b)); };
  const corners = [[0, 0, 0], [x, 0, 0], [x, y, 0], [0, y, 0]];
  ctx.clearRect(0, 0, width, height);
  ctx.beginPath();
  corners.forEach((a, index) => line(a, corners[(index + 1) % corners.length]));
  ctx.strokeStyle = '#8196a1';
  ctx.stroke();

  ctx.beginPath();
  // Bound display cost only. The comparison uses all admitted segments.
  const step = Math.max(1, Math.ceil(model.segments.length / 5000));
  for (let i = 0; i < model.segments.length; i += step) line(model.segments[i].a, model.segments[i].b);
  ctx.strokeStyle = '#69bde7';
  ctx.stroke();

  for (const camera of model.cameras) {
    if (camera.status === 'unknown') continue;
    const [x0, y0, z0] = camera.minMm, [x1, y1, z1] = camera.maxMm;
    const box = [z0, z1].map(z => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]);
    ctx.beginPath();
    box.forEach(face => face.forEach((a, i) => line(a, face[(i + 1) % face.length])));
    box[0].forEach((a, i) => line(a, box[1][i]));
    ctx.strokeStyle = camera.status === 'difference' ? '#e39640' : '#70aa7a';
    ctx.stroke();
  }
}

export function createShadowTwinView(element, machine, edition, refresh) {
  const caption = element.querySelector('figcaption');
  const canvas = element.querySelector('canvas');
  let key = '', loaded = null, isLoading = false;
  let request = 0, lastDraw = null, previous = null, attemptedAt = null;

  function clear() {
    request++;
    key = '';
    loaded = null;
    isLoading = false;
    lastDraw = null;
    attemptedAt = null;
  }

  return {
    update(result) {
      const input = twinContext(result, machine, previous);
      if (input.status === 'ready') {
        const {run, job, profile, placement} = input;
        const next = JSON.stringify([run.printerId, run.jobId, run.startedAt, placement.id, placement.bedId,
          job.plateUid, job.gcodeSha256, job.modelSha256]);
        if (next !== key) {
          clear();
          key = next;
        }
        if (!loaded && !isLoading && attemptedAt !== input.progress.at) {
          attemptedAt = input.progress.at;
          isLoading = true;
          const activeRequest = request;
          const plate = plateKey(machine.id, job.plateUid);
          Promise.all([sliceMemory.get(edition, plate + ':result'),
            job.modelSha256 ? sliceMemory.get(edition, plate + ':file') : null])
            .then(([slice, model]) => prepareTwinSlice(job, profile, slice, model))
            .catch(() => null)
            .then(slice => {
              if (activeRequest !== request) return;
              loaded = slice;
              isLoading = false;
              refresh();
            });
        }
      } else if (key) clear();

      const model = compareTwin(input, loaded);
      canvas.hidden = model.status !== 'expected';
      if (!canvas.hidden) previous = input.progress;
      let label;
      if (canvas.hidden) {
        lastDraw = null;
        label = isLoading ? 'Checking local Orca slice' : `Unknown · ${reasons[model.reason]}`;
      } else {
        const signature = JSON.stringify([model.completedThroughLine, model.cameras]);
        if (signature !== lastDraw) {
          draw(canvas, model);
          lastDraw = signature;
        }
        const compared = model.cameras.filter(camera => camera.status !== 'unknown').length;
        const differ = model.cameras.filter(camera => camera.status === 'difference').length;
        const cameras = compared ? `Camera bounds: ${compared} of ${model.cameras.length} compared, ${differ} differ`
          : 'Camera comparison unknown';
        const stl = model.model ? 'Source model matched' : 'Source model unknown';
        label = `Expected at G-code line ${model.completedThroughLine} · ${cameras} · ${stl}`;
      }
      const text = `Shadow twin · ${label}`;
      if (caption.textContent !== text) caption.textContent = text;
    },
    close: clear,
  };
}
