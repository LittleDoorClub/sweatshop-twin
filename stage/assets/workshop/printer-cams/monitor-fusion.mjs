// Offline evaluation of a bounded set of observations for one print run.
const channels = new Set(['job', 'vision', 'thermal', 'motion', 'anomaly']);
const heaters = new Map([
  ['nozzle', {actual: 'nozzle_temper', target: 'nozzle_target_temper', max: 400}],
  ['bed', {actual: 'bed_temper', target: 'bed_target_temper', max: 160}],
]);
const states = new Set(['printing', 'paused', 'idle', 'finished', 'failed', 'unknown']);
const id = value => typeof value === 'string' && value.trim().length > 0;
const timestamp = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => Number.isFinite(value) && value > 0;

function validSource(source, printerId) {
  return source && id(source.id) && source.printerId === printerId &&
    channels.has(source.channel) && id(source.evidenceGroup) && positive(source.maxAgeMs) &&
    (source.channel !== 'thermal' ||
      (heaters.has(source.heater) &&
        [source.maxGapMs, source.deviationC, source.spikeCPerSec].every(positive)));
}

function readValue({channel, heater}, value) {
  if (value == null) return null;
  if (channel === 'job') return states.has(value.state) ? {state: value.state} : null;
  if (channel === 'thermal') {
    const {actual, target, max} = heaters.get(heater);
    const actualC = value[actual], targetC = value[target];
    return Number.isFinite(actualC) && actualC >= -40 && actualC <= max &&
      Number.isFinite(targetC) && targetC >= 0 && targetC <= max ? {actualC, targetC} : null;
  }
  if (value.state === 'normal') return {state: 'normal'};
  if (value.state === 'anomalous' && id(value.label)) return {state: 'anomalous', label: value.label};
  return null;
}

function currentSignal(source, samples, now) {
  const details = {sourceId: source.id, channel: source.channel, evidenceGroup: source.evidenceGroup};
  const history = new Map();
  const timesById = new Map();
  for (const {at, sampleId, value, stale} of samples) {
    const normalized = readValue(source, value);
    const status = stale === true ? 'stale' : normalized ? 'current' : value == null ? 'unavailable' : 'invalid_value';
    const entry = {at, sampleId, status, value: normalized};
    const existing = history.get(at);
    if (existing && JSON.stringify(existing) !== JSON.stringify(entry)) {
      history.set(at, {at, status: 'conflicting_samples'});
    } else {
      history.set(at, entry);
    }
    if (!timesById.has(sampleId)) timesById.set(sampleId, new Set());
    timesById.get(sampleId).add(at);
  }

  const [latest, previous] = [...history.values()].sort((a, b) => b.at - a.at);
  const current = entry => {
    if (now - entry.at > source.maxAgeMs) return 'stale';
    if (timesById.get(entry.sampleId)?.size > 1) return 'conflicting_samples';
    return entry.status;
  };
  if (!latest) return {...details, status: 'missing'};
  const status = current(latest);
  const evidence = {...details, at: latest.at, sampleId: latest.sampleId, status};
  if (status !== 'current') return evidence;

  if (source.channel === 'job') return {...evidence, ...latest.value};
  if (source.channel !== 'thermal') {
    return {...evidence, findings: latest.value.state === 'anomalous' ? [latest.value.label] : []};
  }

  if (!previous || current(previous) !== 'current' || latest.at - previous.at > source.maxGapMs) {
    return {...evidence, status: 'insufficient_history'};
  }
  const {actualC, targetC} = latest.value;
  const thermal = {...evidence, previousAt: previous.at, previousSampleId: previous.sampleId, actualC, targetC};
  if (targetC <= 0 || targetC !== previous.value.targetC) {
    return {...thermal, status: 'setpoint_unstable'};
  }
  const deviationC = actualC - targetC;
  const rateCPerSec = (actualC - previous.value.actualC) * 1000 / (latest.at - previous.at);
  const findings = [];
  if (Math.abs(deviationC) >= source.deviationC) findings.push('temperature_deviation');
  if (Math.abs(rateCPerSec) >= source.spikeCPerSec) findings.push('temperature_spike');
  return {...thermal, findings, deviationC, rateCPerSec};
}

export function evaluateFusion(input) {
  const {run, now, sources, samples = [], coincidenceMs} = input ?? {};
  const result = {mode: 'shadow', action: null, printerId: run?.printerId, jobId: run?.jobId,
    startedAt: run?.startedAt, evaluatedAt: now, coverage: 'incomplete', signals: [], findings: [],
    coincidentPairs: [], rejected: {unmapped: 0, wrongRun: 0, invalid: 0, future: 0}};
  if (!id(run?.printerId) || !id(run?.jobId) || !timestamp(run?.startedAt) ||
      !timestamp(now) || run.startedAt > now || !positive(coincidenceMs) ||
      !Array.isArray(samples) || !Array.isArray(sources) ||
      !Array.from(sources).every(source => validSource(source, run.printerId)) ||
      sources.filter(source => source.channel === 'job').length !== 1 || sources.length < 2 ||
      new Set(sources.map(source => source.id)).size !== sources.length) {
    return {...result, decision: 'unavailable', reason: 'invalid_context'};
  }

  const bySource = new Map(sources.map(source => [source.id, []]));
  for (const sample of samples) {
    const bucket = bySource.get(sample?.sourceId);
    if (!bucket) result.rejected.unmapped++;
    else if (sample.printerId !== run.printerId || sample.jobId !== run.jobId ||
        sample.startedAt !== run.startedAt) result.rejected.wrongRun++;
    else if (!timestamp(sample.at) || !id(sample.sampleId)) result.rejected.invalid++;
    else if (sample.at < run.startedAt) result.rejected.wrongRun++;
    else if (sample.at > now) result.rejected.future++;
    else bucket.push(sample);
  }

  result.signals = sources.map(source => currentSignal(source, bySource.get(source.id), now));
  const job = result.signals.find(signal => signal.channel === 'job');
  if (job.status !== 'current' || job.state !== 'printing') {
    return {...result, decision: 'unavailable', reason: 'no_current_printing_run'};
  }

  if (result.signals.every(signal => signal.status === 'current')) result.coverage = 'complete';
  const flagged = result.signals.filter(signal => signal.findings?.length);
  result.findings = flagged.flatMap(({sourceId, channel, at, sampleId, findings}) =>
    findings.map(label => ({sourceId, channel, at, sampleId, label})));
  for (const [index, first] of flagged.entries()) {
    for (const second of flagged.slice(index + 1)) {
      if (first.channel !== second.channel && first.evidenceGroup !== second.evidenceGroup &&
          Math.abs(first.at - second.at) <= coincidenceMs) {
        result.coincidentPairs.push([first.sourceId, second.sourceId]);
      }
    }
  }

  if (result.coincidentPairs.length) return {...result, decision: 'review', reason: 'coincident_signals'};
  if (result.findings.length) return {...result, decision: 'review', reason: 'isolated_signals'};
  if (result.coverage === 'incomplete') return {...result, decision: 'unavailable', reason: 'incomplete_coverage'};
  return {...result, decision: 'observe', reason: 'no_findings_in_configured_sources'};
}
