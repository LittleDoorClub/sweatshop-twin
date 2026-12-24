// File › Export › Export Preset Bundle for the twin (20 Dec 2026, Claude printer-cams-slicing, asked by orchestrator 3).
// Builds the same files OrcaSlicer 2.5.4 writes (src/slic3r/GUI/CreatePresetsDialog.cpp, ExportConfigsDialog), so a download
// imports back into real OrcaSlicer:
//   "Printer presets.zip", "Filament presets.zip", "Process presets.zip": one "<preset name>.json" per preset, at the top of the zip.
//   "<printer preset>.orca_printer": a zip with bundle_structure.json plus printer/, filament/ and process/ folders.
// The presets come from Gabe's settings pack (his private slicer, GET settings/export). Printer-connection fields are left out.

export const EXPORT_TYPES = [   // labels exactly as OrcaSlicer 2.5.4 shows them (ExportConfigsDialog::ExportConfigsDialog)
  {key: 'preset_bundle', label: 'Printer config bundle(.orca_printer)', one: true},
  {key: 'filament_bundle', label: 'Filament bundle(.orca_filament)', soon: true},
  {key: 'printer_preset', label: 'Printer presets(.zip)'},
  {key: 'filament_preset', label: 'Filament presets(.zip)'},
  {key: 'process_preset', label: 'Process presets(.zip)'},
];
const HOST = /^(print_host|print_host_webui|printhost_)/;
export const fileSafe = s => String(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'preset';

// Presets of one kind from GET settings/export ({version, types: {t: {label, machine, processes, filaments}}, files}).
// kind: printer | filament | process. Same name twice (one filament used by several printer types) is listed once.
export function presetList(data, kind) {
  const seen = new Map();
  for (const [t, e] of Object.entries(data?.types || {})) {
    const items = kind === 'printer' ? [e.machine] : Object.values((kind === 'process' ? e.processes : e.filaments) || {});
    for (const p of items) {
      if (!p?.file || !data.files?.[p.file]) continue;
      const have = seen.get(p.name);
      if (have) { if (!have.types.includes(t)) have.types.push(t); continue; }
      seen.set(p.name, {name: p.name, file: p.file, types: [t], typeLabel: e.label || t});
    }
  }
  return [...seen.values()];
}

function presetJson(data, file) {
  const j = structuredClone(data.files[file]);
  for (const k of Object.keys(j)) if (HOST.test(k)) delete j[k];
  return JSON.stringify(j, null, 4);
}

// What one export makes: {name, bytes}. picks = preset names (or, for preset_bundle, one printer type key).
export function buildExport(data, typeKey, picks, now = new Date()) {
  const enc = new TextEncoder();
  if (typeKey === 'preset_bundle') {
    const t = picks[0], e = data.types?.[t];
    if (!e?.machine?.file) throw new Error('Pick a printer preset to export.');
    const entries = [], printer_config = [], filament_config = [], process_config = [];
    const add = (folder, p, list) => {
      if (!p?.file || !data.files?.[p.file]) return;
      const path = `${folder}/${fileSafe(p.name)}.json`;
      if (list.includes(path)) return;
      list.push(path); entries.push([path, enc.encode(presetJson(data, p.file))]);
    };
    add('printer', e.machine, printer_config);
    for (const p of Object.values(e.filaments || {})) add('filament', p, filament_config);
    for (const p of Object.values(e.processes || {})) add('process', p, process_config);
    const clock = now.toISOString().replace(/\D/g, '').slice(0, 14);
    const bundle = {version: '', bundle_id: `offline_${e.machine.name}_${clock}`, bundle_type: 'printer config bundle',
      printer_preset_name: e.machine.name, printer_config, filament_config, process_config};
    entries.push(['bundle_structure.json', enc.encode(JSON.stringify(bundle))]);
    return {name: fileSafe(e.machine.name) + '.orca_printer', bytes: zip(entries, now)};
  }
  const kind = {printer_preset: 'printer', filament_preset: 'filament', process_preset: 'process'}[typeKey];
  if (!kind) throw new Error('That export is coming soon in the twin.');
  const chosen = presetList(data, kind).filter(p => picks.includes(p.name));
  if (!chosen.length) throw new Error('Pick at least one preset to export.');
  const names = new Set(), entries = [];
  for (const p of chosen) {
    const path = fileSafe(p.name) + '.json';
    if (names.has(path)) continue;
    names.add(path); entries.push([path, enc.encode(presetJson(data, p.file))]);
  }
  const label = {printer: 'Printer', filament: 'Filament', process: 'Process'}[kind];
  return {name: `${label} presets.zip`, bytes: zip(entries, now)};
}

// A plain zip (stored, no compression): every zip reader opens it, OrcaSlicer's miniz included.
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
export function zip(entries, now = new Date()) {
  const enc = new TextEncoder(), parts = [], central = [];
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let offset = 0;
  for (const [path, data] of entries) {
    const name = enc.encode(path), crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);   // UTF-8 names
    local.setUint16(8, 0, true); local.setUint16(10, time, true); local.setUint16(12, date, true);
    local.setUint32(14, crc, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true); local.setUint16(28, 0, true);
    parts.push(new Uint8Array(local.buffer), name, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
    cen.setUint16(10, 0, true); cen.setUint16(12, time, true); cen.setUint16(14, date, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true);
    cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)], out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let at = 0; for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}
