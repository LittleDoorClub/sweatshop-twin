import { evaluateMonitor } from './monitor-policy.mjs';
// Per-printer, per-job shadow accumulator. No detector or printer commands.
export function createShadowMonitor({ printerId, cameras, settings, maxSamples = 200 }) {
  if (typeof printerId !== 'string' || !printerId || !Number.isInteger(maxSamples) || maxSamples < 2 || maxSamples > 1000) throw new TypeError('invalid shadow monitor configuration');
  let jobId = null;
  let samples = [];
  const fresh = (at, now) => Number.isFinite(at) && Number.isFinite(now) && Number.isFinite(settings?.maxAgeMs) && settings.maxAgeMs > 0 && at <= now && now - at <= settings.maxAgeMs;
  return {
    evaluate({ jobId: nextJob, now, telemetry, sample } = {}) {
      if (nextJob !== jobId) { jobId = nextJob; samples = []; }
      samples = samples.filter(s => fresh(s.at, now));
      if (sample && sample.printerId === printerId && sample.jobId === nextJob && typeof sample.frameId === 'string' && sample.frameId && typeof sample.cameraId === 'string' && cameras && Object.hasOwn(cameras, sample.cameraId) && cameras[sample.cameraId] === printerId && fresh(sample.at, now)) {
        samples = samples.filter(s => s.cameraId !== sample.cameraId || s.frameId !== sample.frameId);
        samples.push({ ...sample });
        samples = samples.slice(-maxSamples);
      }
      return evaluateMonitor({ printerId, jobId: nextJob, now, telemetry, cameras, samples, settings });
    },
    reset() { jobId = null; samples = []; }
  };
}
