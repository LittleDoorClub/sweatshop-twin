// Gabe's home print farm: the 8 printers at his house, in the same format as ../machines.mjs (the shop's list).
// Names and spots: Anthony, 20 Dec 2026 (summary, relayed by orchestrator 3): Godzilla-1 is the TOP Giga, Godzilla-3 the
// bottom one; Caveman is the smaller printer on the bottom shelf with Titan-3 right above it; James is on the shelf above
// Shadow and the H2D, on the left, Terminator to its right; the H2D and Shadow (X1 Carbon) are below them; he called those
// two broken. Spots checked against his two room scans and their frames (3D-Builds/2026-12-20_claude_gabe-home-print-room).
// Names match the printer door's own list (b19/printer-door.mjs), so status, cameras and sending find the same printer;
// the door calls Shadow "Shadow X1C". No codes, addresses or serial numbers here.
// Room frame: scan 3FAF, x from the closet's far wall, Z from the window wall; the app's floor runs to -z, so z = Z - depth.
import {SCAN_ROOM} from './home-scan-room.mjs';

const D = SCAN_ROOM.size.d;
const at = (x, Z, y, yaw = 0) => ({x, z: Z - D, y, yaw});
const broken = 'Anthony called it broken (20 Dec 2026); the scan frames do not show the fault.';
// The home-farm preview squares the stack to the back wall.
export const STACK_TURN = 0;

export const HOME_MACHINES = [
  // Window shelf (frames 730, 1758, 2170; IMG_2840/2841): Caveman on the bottom board, Titan-3 on the board above.
  {id:'caveman',name:'Caveman',model:'A1',manufacturer:'Bambu Lab',...at(2.42,.35,.10),
    wasteBin:[-268,10,150,196,78], plate:'gold', site:'home',
    note:'A1 (full size: A1 badge and 256 x 256 plate in IMG_2840). Bottom board of the window shelf, under Titan-3. On hold in Gabe\'s list.'},
  {id:'titan-3',name:'Titan-3',model:'A2L',manufacturer:'Bambu Lab',...at(2.42,.35,.679),ams:true,
    amsMount:[-.36,.30,-.20], amsEuler:[0,Math.PI/2,Math.PI/2], tubeColor:'white', amsColors:['black','black','black','black'], plate:'gold', site:'home',
    note:'A2L with AMS Lite turned on its side on the shelf\'s left post (IMG_2841). Window shelf, right above Caveman.'},
  // Corner shelf by the end wall (2026 scan point cloud; frames 577, 664, 1775, 2170; IMG_2842/2843).
  {id:'james',name:'James',model:'A1',manufacturer:'Bambu Lab',...at(3.08,.35,1.38),ams:true,
    amsMount:[-.02,.792,-.12], amsEuler:[Math.PI,Math.PI/2,0], tubeColor:'white', amsColors:['black','black','black','black'], site:'home',
    note:'A1 with AMS Lite hung from the board above (IMG_2842). Pipe shelf, left, above Shadow.'},
  {id:'terminator',name:'Terminator',model:'A1',manufacturer:'Bambu Lab',...at(3.66,.35,1.38),ams:true,
    amsMount:[0,.792,-.12], amsEuler:[Math.PI,Math.PI/2,0], tubeColor:'white', amsSpools:['elegoo','elegoo','elegoo','elegoo'],
    amsColors:[0xd9c9a6,0xd9c9a6,0xd9c9a6,0xd9c9a6], site:'home',
    note:'A1 with AMS Lite hung from the board above; beige spool on a cardboard reel (IMG_2843). Pipe shelf, right of James. On hold in Gabe\'s list.'},
  {id:'shadow-x1c',name:'Shadow X1C',model:'X1C',manufacturer:'Bambu Lab',...at(3.08,.35,.58),amsOnTop:true, site:'home', broken,
    note:'X1 Carbon with a Bambu AMS on top (scan frames 1775, 2170). Low weathered board of the corner shelf, left. '+broken},
  {id:'h2d',name:'H2D',model:'H2D',manufacturer:'Bambu Lab',...at(3.66,.35,.58), site:'home', broken,
    note:'H2D, no AMS seen (scan frames 1775, 2170). Low weathered board of the corner shelf, right, overhanging its end. On hold in Gabe\'s list. '+broken},
  // ELEGOO OrangeStorm Gigas stacked at the end wall (scan box; IMG_2846/2847). Stock feet, Gabe's home heads, no spool arm.
  {id:'godzilla-3',name:'Godzilla-3',model:'Giga',manufacturer:'ELEGOO',...at(3.0927,2.0633,0,-Math.PI/2-STACK_TURN),
    gigaStock:true, gigaHeadStyle:'home', gigaSpoolArm:false, gigaHeads:2, site:'home',
    note:'OrangeStorm Giga, 2 heads, gray TRONXY PEI sheet (IMG_2846). Bottom of the stack.'},
  // On the plywood board on Godzilla-3: ELEGOO feet 57 + frame 1296 above the base, + 18 mm board (printers.mjs GIGA).
  {id:'godzilla-1',name:'Godzilla-1',model:'Giga',manufacturer:'ELEGOO',...at(3.0927,2.0633,1.371,-Math.PI/2-STACK_TURN),
    gigaStock:true, gigaHeadStyle:'home', gigaSpoolArm:false, gigaHeads:4, site:'home',
    note:'OrangeStorm Giga, 4 heads on the quad plate (IMG_2847). Top of the stack. On hold in Gabe\'s list.'},
];
