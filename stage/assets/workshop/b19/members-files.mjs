// Which site files are Gabe's own designs and real print plates: served only to signed-in people.
// Anthony, 20 Dec 2026: "i want me gabe the employees to all have those models i mean i do not want them to be
// publicly available but i want them to be available to anyone who signed in".
// Paths are relative to the site root (workshop/). Plain data with no side effects, so the pack step
// (pack.mjs, Node) and the page (b19/members.mjs, mobile-assets.mjs) read the same list.
// The public Worker (web-deploy/public-worker.mjs, MEMBERS_ONLY) and its wrangler.jsonc run_worker_first list
// say the same thing in their own form; tools/test-members-gate.mjs checks that all three agree.
//   real-jobs, jobs, batch-jobs, gabe-jobs : his sliced print plates (replays and their data)
//   wall-models, white-wall-models          : his wall products and frames (meshes from his STLs)
//   rehearsal/assets                        : catalog meshes and the keyed Graboid kit
//   logos                                   : the printer-head emblems made from his STLs
//   thumbs (except device-*, practice-*)    : pictures of his plates and emblems
//   home                                    : Gabe's home print room (its file, data and printer pictures). Orchestrator 3
//                                             relaying Anthony, 21 Dec 2026 (summary): behind the sign-in each person already has.
//   corner_shelves, solid Cozy backing, paint_area (its paint table holds four of his prints)
export const MEMBERS_ONLY = /^(?:(?:real-jobs|jobs|batch-jobs|gabe-jobs|wall-models|white-wall-models|rehearsal\/assets|logos|home)\/|thumbs\/(?!device-|practice-)|corner-shelves\/corner_shelves\.glb$|assets\/graboid-solid-cozy-backing\.glb$|assets\/paint-area\/paint_area\.glb$)/;

// Signed-out visitors get these public stand-ins instead (made by tools/make-standins.mjs):
// the same file under standins/ (every mesh swapped for a plain box of the same size and place).
export const standinPath = file => 'standins/' + file;

// Practice print plates for signed-out visitors (made-up coasters, not a shop product).
export const PRACTICE_FOLDER = 'practice-jobs';
