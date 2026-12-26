// Shadow-only advisory policy: never sends printer commands.
// Samples carry printerId, jobId, cameraId, frameId, at, kind, confidence and severity.
// Telemetry must identify the same job and be fresh; cameras maps camera IDs to printer IDs.

export function evaluateMonitor(input) {
  const { printerId, jobId, now, telemetry, cameras, samples, settings } = input ?? {};
  const result = (decision, reason) => ({ mode: 'shadow', action: null, printerId, jobId, decision, reason });
  const maxAge = settings?.maxAgeMs;
  if (typeof printerId !== 'string' || !printerId || typeof jobId !== 'string' || !jobId || !Number.isFinite(now) || !Number.isFinite(maxAge) || maxAge <= 0) return result('unavailable', 'invalid_context');
  const fresh = (at) => Number.isFinite(at) && at <= now && now - at <= maxAge;
  if (!telemetry || telemetry.printerId !== printerId || telemetry.jobId !== jobId || telemetry.state !== 'printing' || !fresh(telemetry.at)) return result('unavailable', 'telemetry_not_current');
  const source = Array.isArray(samples) ? samples : [];
  const ownCamera = (id) => typeof id === 'string' && !!id && cameras && Object.hasOwn(cameras, id) && cameras[id] === printerId;
  const valid = source.filter((s) => s && s.printerId === printerId && s.jobId === jobId && ownCamera(s.cameraId) && typeof s.frameId === 'string' && !!s.frameId && fresh(s.at) && typeof s.kind === 'string' && Number.isFinite(s.confidence) && s.confidence >= 0 && s.confidence <= 1);
  if (!valid.length) return result('unavailable', 'no_current_mapped_frames');
  for (const kind of ['bed_detachment', 'spaghetti']) {
    const candidate = valid.filter((s) => s.kind === kind && (s.severity === 'major' || s.severity === 'critical'));
    const rule = settings?.rules?.[kind];
    if (!rule || rule.validated !== true || !Number.isInteger(rule.minFrames) || rule.minFrames < 2 || !Number.isFinite(rule.minConfidence) || rule.minConfidence <= 0 || rule.minConfidence > 1) continue;
    for (const cameraId of new Set(candidate.map((s) => s.cameraId))) {
      const matches = candidate.filter((s) => s.cameraId === cameraId && s.confidence >= rule.minConfidence);
      const times = new Set(new Map(matches.map((s) => [s.frameId, s.at])).values());
      if (times.size >= rule.minFrames) return result('would_pause_for_verifier', kind);
    }
  }
  if (valid.some((s) => s.kind === 'bed_detachment' || s.kind === 'spaghetti')) return result('verify', 'emergency_candidate');
  if (valid.some((s) => s.kind === 'under_extrusion')) return result('verify', 'diagnose_extrusion');
  if (valid.some((s) => s.kind !== 'normal' && s.kind !== 'speck')) return result('verify', 'uncertain_observation');
  const required = settings?.requiredCameraIds;
  if (!Array.isArray(required) || !required.length || required.some((id) => !ownCamera(id) || !valid.some((s) => s.cameraId === id))) return result('unavailable', 'camera_coverage_incomplete');
  return result('observe', 'no_major_candidate');
}
