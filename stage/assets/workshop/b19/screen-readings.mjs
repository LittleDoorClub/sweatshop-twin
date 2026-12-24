// Live job previews must identify exactly one plate for this printer.
export function reportedJob(jobs, report) {
  const title = report.subtask_name;
  const matches = typeof title === 'string' && title.trim()
    ? jobs.filter(job => job.title === title) : [];
  if (matches.length === 1) return matches[0];
  return report.twin_live ? null : jobs[0];
}

export const noCurrentReading = report => Boolean(report.twin_live &&
  (report.twin_live.offline || report.twin_live.stale || report.gcode_state === 'UNKNOWN'));

export const tempText = value => Number.isFinite(value) ? String(Math.round(value)) : '—';

export function layersText(report) {
  const {layer_num: layer, total_layer_num: total} = report;
  return Number.isInteger(layer) && Number.isInteger(total) && total > 0 && layer <= total
    ? layer + '/' + total : '';
}

export function paintUnknownBed(kit, x, y, width, height, {size = 14} = {}) {
  kit.rr(x, y, width, height, 6, '#eef1ef');
  kit.text('Bed unknown', x + width / 2, y + height / 2 - size * .6,
    {size, weight:600, align:'center', color:'#303838', max:width - 10});
  kit.text('Job preview unavailable', x + width / 2, y + height / 2 + size * .8,
    {size:size * .75, align:'center', color:'#4e5959', max:width - 10});
}
