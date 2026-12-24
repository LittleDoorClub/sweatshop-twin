export const printLabels = Object.freeze({
  ready:'Ready', loading:'Loading', printing:'Printing', paused:'Paused',
  cancelled:'Cancelled', complete:'Plate complete', error:'Saved plate unavailable'
});
export const printPhase = run => run?.phase ?? 'ready';

export function laneState(run) {
  return {
    phase:printPhase(run),
    progress:run?.result?.progress ?? 0,
    layer:run?.result?.layer ?? 0,
    totalLayers:run?.result?.totalLayers ?? 0
  };
}

export function displayPrintStatus({phase, percent}) {
  if (phase === 'complete') return 'Complete';
  if (phase === 'error') return 'Unavailable';
  if (phase === 'printing' || phase === 'paused') return printLabels[phase]+' '+percent+'%';
  return printLabels[phase];
}

// Only a print operator publishes replay status. A display can receive a
// snapshot, but cannot start, cancel, pause, or advance another tab's jobs.
export const printSnapshotKey = 'sweatshop-roku-replay-snapshot-v1';
export const replayPrinters = [
  {id:'bones',name:'Bones'}, {id:'titan-1',name:'Titan-1'}, {id:'titan-2',name:'Titan-2'}
];

export function validPrintSnapshot(data) {
  return data?.version === 1 && data.type === 'print-snapshot' && data.mode === 'SIM_REPLAY' &&
    typeof data.source === 'string' && Number.isSafeInteger(data.seq) &&
    Number.isFinite(data.updatedAt) && Array.isArray(data.rows) &&
    data.rows.every(row => row && typeof row.printerId === 'string' &&
      Object.hasOwn(printLabels,row.phase) && Number.isInteger(row.percent) &&
      row.percent >= 0 && row.percent <= 100);
}

export function syncPrintDisplay(onUpdate) {
  let source = null;
  let latestLocal = null;
  let latestRemote = null;
  const channel = typeof BroadcastChannel === 'function'
    ? new BroadcastChannel('sweatshop-xdt-sync') : null;

  channel?.addEventListener('message', ({data}) => {
    if (data?.version !== 1) return;
    if (data.type === 'request-print-snapshot') {
      if (latestLocal) channel.postMessage(latestLocal);
      return;
    }
    if (!validPrintSnapshot(data)) return;
    if (latestRemote && (data.updatedAt < latestRemote.updatedAt ||
        (data.source === latestRemote.source && data.seq <= latestRemote.seq))) return;
    latestRemote = data;
    onUpdate(data);
  });
  channel?.postMessage({version:1, type:'request-print-snapshot'});

  return {
    publish(rows) {
      if (!latestLocal && rows.every(row => row.phase === 'ready')) return;
      source ??= crypto.randomUUID();
      latestLocal = {version:1, type:'print-snapshot', mode:'SIM_REPLAY', source,
        seq:(latestLocal?.seq ?? 0)+1, updatedAt:Date.now(), rows};
      channel?.postMessage(latestLocal);
      try { localStorage.setItem(printSnapshotKey,JSON.stringify(latestLocal)); } catch {}
    },
    rows() { return latestRemote?.rows ?? []; }
  };
}
