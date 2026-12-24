// Employee edition (21 Dec 2026, Claude a1-reprint kit): replaces printer-cams/door-reprint.mjs in the employee pack only.
// Orchestrator 4, 21 Dec 2026 (relaying the A1 Reprint work): the real Reprint button lives in Gabe's app only for now; in
// the employee app, when an A1 has finished or failed, a plain step shows in place of the button, text only, with nothing
// that can send. So this file has no network call and no printer command: its offer is the step, and a tap does nothing.
// b19/bambu-a-screen.mjs imports this one name.
import {bus, topic} from '../b19/uns.mjs';

export const STEP = "Clear the plate, then tap Reprint on the A1's own screen.";

export function reprintFor({id}) {
  return {
    offer() { const s = bus.get(topic.report(id))?.gcode_state; return s === 'FINISH' || s === 'FAILED' ? {kind: 'step', label: STEP} : null; },
    tap() { return null; },
  };
}
