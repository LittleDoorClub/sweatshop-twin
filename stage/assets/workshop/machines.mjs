// HOME FARM (21 Dec 2026): with ?site=home (home/site.mjs) the app's printers are Gabe's home farm (home/home-machines.mjs);
// the shop floor keeps these, and only these.
import {IS_HOME,ROOM} from './home/site.mjs'; // HOME SIGN-IN (21 Dec 2026): the home printers come with the room's file (signed in only)
const SHOP_MACHINES = [
  {id:'godzilla-2',name:'Godzilla-2',model:'Giga',manufacturer:'ELEGOO',x:3.51,z:-4.32,y:0,yaw:Math.PI/2,
    note:'Paired-head OrangeStorm Giga. The Aholo uprights and control panel set the frame pose. The X5 panorama confirms the enclosed footprint and the raised printer worktop.'},
  // 19 Dec 2026: Titan-1, Werewolf and Vampire stand on Godzilla-2's black plywood shelf (group.userData.topShelfY).
  // 21 Dec 2026: the shelf top is 1.545 m, not 1.504 (Aholo scan check, 21 Dec 2026 (corner-bins session, bench-wall/scan-check/SCAN-CHECK.md; heights above the leveled scan floor): shelf top 1.545, the printers' bases 1.542-1.551;
  // risers about 16-17 cm, printers.mjs GIGA.riser), so their starting y is 1.545.
  // standsOn (19 Dec 2026 fix): shop.mjs sets each one's lowest point onto the top face of Godzilla-2's shelf as built,
  // read from the model at load, so a remodel of Godzilla-2 or of these printers can never sink them into the shelf
  // (Anthony, 19 Dec 2026: the remodeled Godzilla-2 left the 3 printers on top not high enough to be visible).
  // y below is only the starting height.
  // 21 Dec 2026 scan check: Titan-1 at (3.184, -3.931) from its two tower posts (high confidence). Taken with Werewolf's turn,
  // since at the old spot Werewolf's waste bin touched Titan-1's screen (bench-wall kit placement check).
  {id:'titan-1',name:'Titan-1',model:'A2L',manufacturer:'Bambu Lab',x:3.184,z:-3.931,y:1.545,standsOn:'godzilla-2',yaw:.42,ams:true,
    amsMount:[.02,.513,-.126], amsTop:true, tubeColor:'white', amsSpools:['bambu','elegoo','elegoo','elegoo'], // 19 Dec 2026: AMS lite on a black saddle at mid-crossbar (spools clear the head at full height), white tubes (IMG_2670)
    note:'A2L with AMS Lite. The capture supports a left-hand gantry and elevated spool unit. The exact unit assignment is provisional.'},
  // 21 Dec 2026 scan check: Werewolf turned 41.7 deg (both tower posts), base at (3.795, -4.124) (medium confidence).
  {id:'werewolf',name:'Werewolf',model:'A1',manufacturer:'Bambu Lab',x:3.795,z:-4.124,y:1.545,standsOn:'godzilla-2',yaw:.73,
    extSpool:{at:[-.06,.57,-.092],kind:'bambu',color:'black',arm:true}, wasteBin:[-260,-5,180,150,110], // 19 Dec 2026: black spool on a white arm above the crossbar, black waste bin left of the base (review of the upper-worktop photo)
    note:'A1 open-frame printer. This gantry matches the center position on the captured upper worktop. The exact unit assignment is provisional.'},
  {id:'vampire',name:'Vampire',model:'A1',manufacturer:'Bambu Lab',x:3.83,z:-4.73,y:1.545,standsOn:'godzilla-2',yaw:Math.PI/2,
    extSpool:{wall:[3.86,2.09,-5.00],kind:'black5kg',color:'black',side:true}, // IMG_2666. Routing to the rear A1 is estimated. 21 Dec 2026 scan check: spool axis (3.86, 2.09, -5.00) along X, spindle to x 4.08 (was 2.30 high)
    note:'A1 open-frame printer. Rear machine faces the right aisle per Anthony’s 19 Dec 2026 arrow. Coordinates are estimated. The exact unit assignment and feeder are provisional.'},
  // 21 Dec 2026 scan check: the black rack's top shelf is 1.20 (Bones base 1.197, Hawk base 1.201), not 1.30; x and z match.
  // The wall spools over the rack hang on one rod along Z at x 4.58, h 2.10, 53 cm from the wall (to z -4.69); spools at
  // z -5.03 and -4.76. The scan does not show which spool feeds which printer, so the assignment stays as it was.
  {id:'bones',name:'Bones',model:'A1',manufacturer:'Bambu Lab',x:4.70,z:-4.81,y:1.20,
    extSpool:{wall:[4.58,2.10,-5.03],shaft:.34,kind:'black5kg',color:'black'}, sleeves:'voronoi', // 19 Dec 2026: black tube up through the crossbar tie to a wall spool near the ceiling; gray printed lattice tower covers (rack photo)
    note:'A1 on the left of the black steel rack. The machine base and uprights are visible in the Aholo capture and X5 panorama.'},
  {id:'hawk',name:'Hawk',model:'A1',manufacturer:'Bambu Lab',x:5.16,z:-4.81,y:1.20,
    extSpool:{wall:[4.58,2.10,-4.76],shared:true,kind:'black5kg',color:'black'}, sleeves:'voronoi', plate:'white', // 19 Dec 2026: tube runs up-left to the wall spools above Bones; light plate (rack photo)
    note:'A1 on the right of the black steel rack. The capture establishes the two adjacent bases. The exact left and right unit assignments are provisional.'},
  // 21 Dec 2026 scan check: the console worktop is 1.022 (Titan-2 base 1.036), not 1.07; x and z match.
  {id:'titan-2',name:'Titan-2',model:'A2L',manufacturer:'Bambu Lab',x:5.76,z:-4.71,y:1.02,yaw:.045,ams:true,
    amsMount:[-.10,.545,-.20], amsShelf:'wood', tubeColor:'gray', tubeTies:true, wasteBin:[-270,40,150,110,90], plate:'white', // 19 Dec 2026: AMS lite on the wooden wall shelf above the left tower, ELEGOO brown spools, gray tubes, white plate (console photo)
    note:'A2L with AMS Lite. The capture shows the unit on the left of the long black console, with its feeder high behind the gantry rather than on the console to its right.'},
  // 20 Dec 2026: Gabe (question page, ~5:10 PM, item 2): besides the 7, "There's titan 4" in the shop. Orchestrator 3 (relayed):
  // same model as Titan-1 and Titan-2, with AMS. TEMPORARY SPOT: no shop photo or video shows Titan-4 (the 19 Dec iPhone
  // panoramas IMG_2681/2683 show exactly 7 printers), so it stands in the one free corner of Godzilla-2's shelf (back left,
  // behind Titan-1, facing the aisle like Vampire) until Whale or Gabe says where it really is. Its AMS lite is set up like
  // Titan-1's (also unconfirmed). Change x/z/yaw here only. Whale, 20 Dec 2026 5:28 PM (relayed by orchestrator 3): Titan-4 is
  // confirmed at the shop, its wall/table, neighbor and AMS spot are unknown; show it as "in shop, placement unknown"
  // (placement:'temporary' adds those words to its screen and printer card; drop it once the real spot is in).
  {id:'titan-4',name:'Titan-4',model:'A2L',manufacturer:'Bambu Lab',x:3.16,z:-4.61,y:1.545,standsOn:'godzilla-2',yaw:Math.PI/2,ams:true,
    amsMount:[.02,.513,-.126], amsTop:true, tubeColor:'white', placement:'temporary',
    note:'A2L with AMS Lite, 0.8 nozzle (Gabe, 20 Dec 2026). In shop, placement unknown (Whale, 20 Dec 2026): this spot is temporary.'},
];
export const machines = IS_HOME ? ROOM.HOME_MACHINES : SHOP_MACHINES;
export {SHOP_MACHINES};
