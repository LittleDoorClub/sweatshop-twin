const MAX_VIEWS = 8;
const VIEW_AGE_MS = 15000;
const VERIFIER_AGE_MS = 15000;
const id = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 160;
const time = value => Number.isSafeInteger(value) && value >= 0;
const sameRun = (value, run) => value != null && value.printerId === run.printerId &&
  value.jobId === run.jobId && value.startedAt === run.startedAt;
const fresh = (at, now, earliest, maxAge) => time(at) && at >= earliest && at <= now && now - at <= maxAge;
const unknown = reason => ({mode: 'shadow', status: 'unknown', reason, action: null, views: []});

function inspectViews(input, alert, run, now) {
  const {cameraSources, frames} = input;
  if (!Array.isArray(cameraSources) || !cameraSources.length || cameraSources.length > MAX_VIEWS ||
      cameraSources.some(source => !sameRun(source, run) || !id(source.cameraId) ||
        !id(source.sourceId) || !['printer', 'context'].includes(source.role)) ||
      new Set(cameraSources.map(source => source.cameraId)).size !== cameraSources.length ||
      !Array.isArray(frames) || frames.length > MAX_VIEWS) {
    return [];
  }
  return cameraSources.map(source => {
    const {cameraId, sourceId, role} = source;
    const matches = frames.filter(frame => frame?.cameraId === cameraId);
    const f = matches[0];
    if (matches.length !== 1 || !sameRun(f, run) || f.sourceId !== sourceId || f.alertId !== alert.alertId ||
        f.stale === true || !id(f.frameId) || !fresh(f.at, now, alert.at, VIEW_AGE_MS) ||
        f.visibility !== 'clear' || !['no_obstruction_observed', 'concern'].includes(f.finding)) {
      return {cameraId, sourceId, role, status: 'unknown'};
    }
    return {cameraId, sourceId, role, frameId: f.frameId, at: f.at,
      status: f.finding === 'concern' ? 'concern' : 'observed'};
  });
}

function verifiedReview(verifier, run, alert, views, now) {
  if (!sameRun(verifier, run) || !id(verifier.verifierId) || verifier.alertId !== alert.alertId ||
      verifier.verdict !== 'suitable_for_manual_review' || !fresh(verifier.at, now, alert.at, VERIFIER_AGE_MS) ||
      !Array.isArray(verifier.reviewedFrames) || verifier.reviewedFrames.length !== views.length) return false;
  return views.every(view => view.at <= verifier.at && verifier.reviewedFrames.some(frame =>
    frame?.cameraId === view.cameraId && frame.frameId === view.frameId && frame.at === view.at));
}

// The app never supplies a verifier attestation. This argument exercises the future manual-review gate offline.
export function evaluateIntervention(result, verifier) {
  const job = result?.signals?.find(signal => signal.channel === 'job');
  const input = result?.intervention;
  const alert = input?.alert;
  const now = result?.evaluatedAt;
  if (!job || job.status !== 'current' || !['printing', 'paused'].includes(job.state) ||
      !id(result.printerId) || !id(result.jobId) || !time(result.startedAt) || !time(now)) {
    return unknown('run_unavailable');
  }
  if (!sameRun(alert, result) || !id(alert.sourceId) || !id(alert.alertId) || !id(alert.rawCode) ||
      typeof alert.rawMessage !== 'string' || !alert.rawMessage.trim() || alert.rawMessage.length > 1000) {
    return unknown('alert_provenance_unavailable');
  }
  const source = result.signals.find(signal => signal.channel === 'anomaly' && signal.sourceId === alert.sourceId);
  const maxAgeMs = input.alertMaxAgeMs;
  if (!source || !Number.isFinite(maxAgeMs) || maxAgeMs <= 0 || maxAgeMs > 75000) {
    return unknown('alert_provenance_unavailable');
  }
  const raw = {printerId: alert.printerId, jobId: alert.jobId, startedAt: alert.startedAt, sourceId: alert.sourceId,
    alertId: alert.alertId, rawCode: alert.rawCode, rawMessage: alert.rawMessage,
    at: time(alert.at) ? alert.at : null, maxAgeMs};
  if (alert.actionRequired !== true || raw.at === null || raw.at < result.startedAt || raw.at > now) {
    return {...unknown('alert_provenance_unavailable'), alert: {...raw, freshness: 'unknown'}};
  }
  raw.ageMs = now - raw.at;
  if (alert.stale === true || raw.ageMs > maxAgeMs) {
    return {...unknown('alert_stale'), alert: {...raw, freshness: 'stale'}};
  }

  const views = inspectViews(input, alert, result, now);
  const context = {mode: 'shadow', status: 'action_required', action: null,
    alert: {...raw, freshness: 'current'}, views};
  if (views.some(view => view.status === 'concern')) return {...context, reason: 'observed_concern'};
  if (!views.some(view => view.role === 'printer') || views.some(view => view.status === 'unknown')) {
    return {...context, reason: 'views_unavailable'};
  }
  return {...context, reason: verifiedReview(verifier, result, alert, views, now)
    ? 'eligible_for_manual_continuation_review' : 'verifier_required'};
}

export function interventionText(result) {
  if (result.status !== 'action_required') {
    if (!result.alert) return 'Intervention status unknown';
    const quality = result.alert.freshness === 'stale' ? 'Stale' : 'Unverified';
    return `Intervention unknown · ${quality} alert ${result.alert.rawCode}`;
  }
  const advice = {
    observed_concern: 'Concern in a mapped view · Verifier required',
    views_unavailable: 'Mapped views unavailable or obstructed · Verifier required',
    verifier_required: 'Mapped observations available · Verifier required',
    eligible_for_manual_continuation_review: 'Eligible for manual continuation review',
  };
  return `Action required · ${result.alert.rawCode} · ${result.alert.rawMessage} · ${advice[result.reason]}`;
}
