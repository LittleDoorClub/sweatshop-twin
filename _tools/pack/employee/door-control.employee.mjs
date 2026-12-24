// Employee edition (21 Dec 2026, Claude remote-control kit): replaces printer-cams/door-control.mjs in the employee pack
// only. The employee app keeps printer cameras and status and has no printer controls (orchestrator 4, 21 Dec 2026, task
// brief: "The employee app keeps cameras and status only: no control buttons, no POST"), so none of that code is in this
// build. b19/screens.mjs imports this one name; it does nothing here.
export function mountDoorTwin() { return null; }
