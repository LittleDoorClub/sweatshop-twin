import {evaluateFusion} from './monitor-fusion.mjs';

const COINCIDENCE_MS = 5000;
const MAX_SOURCE_AGE_MS = 75000;
const MAX_SOURCES = 16;
const MAX_SAMPLES = 128;
const printing = /^(RUNNING|PRINTING)$/i;
const paused = /^(PAUSE|PAUSED)$/i;
const unavailable = reason => ({
  mode: 'shadow', action: null, decision: 'unavailable', reason, coverage: 'incomplete',
  signals: [], findings: [], coincidentPairs: [],
});

export function fusionOptIn(edition, search) {
  const flags = new URLSearchParams(search).getAll('monitorFusion');
  return edition === 'gabe' && flags.length === 1 && flags[0] === '1';
}

// Read only from the paired inventory/status response. Display fallbacks never enter fusion.
export function fusionStatus(row, inventory, now, nameKey) {
  if (!row || row.stale) return unavailable('status_unavailable');
  const currentState = printing.test(row.state) ? 'printing' : paused.test(row.state) ? 'paused' : null;
  if (!currentState) return unavailable('no_current_printing_run');

  const data = row.monitor_fusion;
  if (data?.version !== 1) return unavailable('missing_provenance');

  const matches = inventory.filter(printer => typeof printer?.name === 'string' && nameKey(printer.name) === nameKey(row.name));
  const printerId = matches[0]?.printer_id;
  if (matches.length !== 1 || matches[0].name !== row.name || typeof printerId !== 'string' || !printerId.trim() ||
      inventory.filter(printer => printer?.printer_id === printerId).length !== 1 ||
      row.printer_id !== printerId || data.run?.printerId !== printerId) {
    return unavailable('printer_mapping_unavailable');
  }

  const {run, sources, samples} = data;
  if (!Array.isArray(sources) || sources.length > MAX_SOURCES ||
      sources.some(source => source?.maxAgeMs > MAX_SOURCE_AGE_MS) ||
      !Array.isArray(samples) || samples.length > MAX_SAMPLES) {
    return unavailable('invalid_provenance');
  }
  const result = evaluateFusion({run, sources, samples, now, coincidenceMs: COINCIDENCE_MS});
  if (result.reason === 'invalid_context' || Object.values(result.rejected).some(count => count > 0)) {
    return unavailable('invalid_provenance');
  }
  const job = result.signals.find(signal => signal.channel === 'job');
  if (job?.status === 'current' && job.state !== currentState) return unavailable('no_current_printing_run');
  return result;
}

const reasonText = {
  status_unavailable: 'No current printer status',
  no_current_printing_run: 'No verified active print run',
  missing_provenance: 'Source timestamps or run mapping unavailable',
  printer_mapping_unavailable: 'Printer mapping unavailable',
  invalid_provenance: 'Source or run provenance could not be verified',
  incomplete_coverage: 'Some sources are missing, stale, or unusable',
};

export function fusionStatusText(result) {
  const detail = result.decision === 'review'
    ? result.reason === 'coincident_signals' ? 'Coincident signals for review' : 'Isolated signals for review'
    : result.decision === 'observe' ? 'No findings in reports'
      : `Unavailable · ${reasonText[result.reason] ?? 'Insufficient evidence'}`;
  const partial = result.decision === 'review' && result.coverage === 'incomplete' ? ' · Partial coverage' : '';
  return `Shadow monitoring · Detector unvalidated · ${detail}${partial}`;
}
