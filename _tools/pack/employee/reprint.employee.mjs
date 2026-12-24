// Reprint, the one printer button employees will get later (21 Dec 2026, Claude orders-labels session, employee app only).
// Orchestrator 3 relaying Anthony, 21 Dec 2026 (summary): later, employees will only be able to press Reprint. Nothing
// works in real life for now, but build it so Reprint can be switched on later; after they clear the printer, one
// button reprints, so they never have to find settings; put the hook in now, switched off, with nothing that can send.
//
// This file is that hook. REPRINT_ON is false, so no button is drawn. Even when it is turned on, this file has no way
// to send anything: it has no network call, and its button only says Reprint is not connected yet. Connecting it later
// means one call through Gabe's printer door that reprints the file that just finished on that printer.
//
// 21 Dec 2026, Claude a1-reprint kit (orchestrator 4: in the employee app, when an A1 has finished or failed, a plain
// step in place of a button, text only): while REPRINT_ON is false, the camera view of a finished or failed A1 shows
// "Clear the plate, then tap Reprint on the A1's own screen." It has no button and nothing that can send.
export const REPRINT_ON = false;
export const STEP = "Clear the plate, then tap Reprint on the A1's own screen.";

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

// Whether a printer is ready for Reprint: the door must say the print finished and the plate was cleared. The door has
// no plate-cleared signal yet, so this is false until one is wired in.
export function readyToReprint(row) {
  return false && Boolean(row);
}

// The plain step for a finished or failed A1, shown while REPRINT_ON is false. No button, nothing that can send.
const isA1 = p => /^A1$/i.test(String(p?.family || p?.model || ''));
const finished = row => !!row && row.stale !== true && /^(FINISH|FINISHED|COMPLETE|FAILED|ERROR)$/i.test(String(row.state || ''));
const showStep = (p, row) => isA1(p) && finished(row);
function stepHtml(p, row) {
  return `<p class="door-step" data-reprint-step${showStep(p, row) ? '' : ' hidden'} style="margin:8px 10px;padding:10px 12px;border-radius:12px;` +
    `border:1px solid #6b5a12;background:#2b2610;color:#f5e6a8;font:600 14px/1.35 system-ui,-apple-system,sans-serif">${esc(STEP)}</p>`;
}
// Keeps the step in one open camera view in line with the door's status.
function followStep(root, p, link) {
  const step = root?.querySelector?.('[data-reprint-step]');
  if (!step || !link?.subscribe) return;
  let off = null;
  off = link.subscribe(l => {
    if (!root.isConnected && off) { off(); return; }
    step.hidden = !showStep(p, l.mode === 'live' ? l.statusOf(p.name) : null);
  });
}

// The button's place in a printer's camera view. While switched off: the plain step (A1, finished or failed) or nothing.
export function reprintSlot(printerName, row, printer) {
  if (!REPRINT_ON) return printer ? stepHtml(printer, row) : '';
  const ready = readyToReprint(row);
  return `<div class="door-reprint"><button type="button" data-reprint="${esc(printerName)}"${ready ? '' : ' disabled'}>Reprint</button>` +
    `<small role="status">${ready ? '' : 'Clear the printer first.'}</small></div>`;
}

// Wires the button inside one camera view. It never sends: it only says Reprint is not connected yet.
export function wireReprint(root, printer, link) {
  if (!REPRINT_ON) { followStep(root, printer, link); return; }
  if (!root) return;
  root.querySelector('[data-reprint]')?.addEventListener('click', () => {
    const note = root.querySelector('.door-reprint small');
    if (note) note.textContent = "Reprint isn't connected to the printers yet.";
  });
}
