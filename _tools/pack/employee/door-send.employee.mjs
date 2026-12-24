// Employee edition (21 Dec 2026, Claude orders-labels side session): replaces printer-cams/door-send.mjs in the employee
// pack only. Orchestrator 3 relayed: no real "Send to printer" in the employee app until Anthony says so, so the code
// that sends a job to Gabe's printer door is not in this build at all. These two names are what slicing/orca-slice.mjs
// imports; in Gabe's edition they open the send sheet, here they do nothing (practice prints stay in the twin).
export function openDoorSend() { return null; }
export function jobBar() {}
