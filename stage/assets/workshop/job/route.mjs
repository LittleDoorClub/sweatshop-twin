// Build 07 registered meters: +X toward the glass doors, +Y up, −Z toward the printer wall.
// Object anchors, walk positions and inspection cameras are deliberately independent.
export const sceneId = 'sweatshop-build-07';

export const stationEvidence = Object.freeze({
  printer: 'Build 07 machines.mjs, Titan-2 pose; archived A2L Plate 1; F34D and X5 printer-wall photos',
  hutch: 'F34D frame_001026.jpg; IMG_2666; X5 068; prior photo-registered parts hutch and bin-3-4',
  frameStock: 'IMG_2671 fronts; IMG_2672 backing tray; F34D 000800 and 000875',
  doorway: 'Build 07 shell.json, Right exterior glazing; IMG_2671 faces yard-facing French doors',
  labeler: 'F34D 000061; labelers-A-and-B.jpg; private label-console-a position',
  pack: 'IMG_2672 / F34D 000800 and 000875 verify white table; F34D 000675 and X5 070 show nearby supplies',
});

export const outdoorBoundary = Object.freeze({
  planeX: 8.4,
  approach: [8.12, -3.68],
  passage: [8.4, -3.68],
  crossing: [8.67, -3.68],
  widthBoundsZ: [-3.98, -3.39],
  floorY: 0,
  confidence: 'hypothesis',
  note: 'Rehearsal uses the yard-facing leaf. Actual work door, outside table and drying spot need one shop observation.',
});

export const fixturePlacements = Object.freeze({
  hutch: {assetId:'parts-hutch', origin:[7.51,0,-5], yaw:0, confidence:'photo estimate'},
  bin: {assetId:'bin-3-4', origin:[7.62,1.368,-5.029], size:[.17,.16,.25], address:'3.4',
    front:'Werewolf M028, visual match', stock:'Graboid rehearsal deposit only', confidence:'photo estimate'},
  frameStock: {assetId:'white-gallery-workbench', origin:[7.97,0,-1.15], yaw:-Math.PI/2},
  worktop: {assetId:'white-gallery-workbench', y:.72, center:[7.97,.72,-1.15], widthX:.56, depthZ:1.34,
    workingPoint:[7.78,.726,-1.31], confidence:'photo estimate'},
  // 21 Dec 2026 (hutch-and-bench-wall session): the console worktop is 1.02 m in the floor-leveled Aholo scan (was 1.07).
  labels: {assetId:'label-console-a', origin:[6.245,1.02,-4.871], yaw:0, outletDirection:[0,0,1],
    confidence:'private model pose estimate'},
  paint: {assetId:'outdoor-paint-table', center:[9.02,.88,-3.85], size:[.48,.88,.66], confidence:'hypothesis'},
  dry: {assetId:'outdoor-dry-rack', center:[9.02,.88,-3.32], size:[.48,.88,.38], confidence:'hypothesis'},
  floorRoll: {assetId:'wrap-stock', center:[6.04,.169,-1], axis:[0,1,0], radius:.185, length:.338,
    confidence:'standing roll observed; dimensions and anchor estimated'},
  ceilingRoll: {assetId:'planned-wrap', center:[6.59,2.138,-.58], axis:[1,0,0], radius:.161, length:.641,
    confidence:'proposed mounting concept'},
});

const camera = (eye, target, fov, mobileFov = fov + 12) => ({eye, target, fov, mobileFov});
const station = (id, label, assetId, anchor, walk, camera, alternateCamera, confidence, evidence, note) =>
  Object.freeze({id, label, assetId, anchor, walk, camera, alternateCamera, confidence, evidence, note});

export const stations = Object.freeze({
  'titan-2': station('titan-2','Titan-2 · saved sculpture plate','titan-2',[5.76,1.11,-4.63],
    [5.74,-4.13],camera([5.40,1.61,-3.87],[5.76,1.25,-4.68],50),
    camera([6.32,1.53,-4.07],[5.76,1.18,-4.70],47),
    'archived replay and registered machine pose',stationEvidence.printer,
    'Saved PLA 0.8 mm nozzle, 0.40 mm layers. One tagged sculpture is carried from the four-sculpture plate.'),
  'paint-outside': station('paint-outside','Outside · paint table','outdoor-paint-table',
    [9.02,.88,-3.85],[8.69,-3.85],camera([9.66,1.54,-3.16],[8.95,.96,-3.77],63),
    camera([9.64,1.48,-4.24],[8.94,.95,-3.74],62),'hypothesis',stationEvidence.doorway,
    'Outside paint is confirmed as a process; the table and used leaf still need a matched photo.'),
  'dry-outside': station('dry-outside','Outside · dry and inspect','outdoor-dry-rack',
    [9.02,.88,-3.32],[8.69,-3.32],camera([9.67,1.48,-2.83],[8.95,.96,-3.36],63),
    camera([9.62,1.53,-4.09],[8.98,.96,-3.38],62),'hypothesis',stationEvidence.doorway,
    'The location, duration and ready-to-handle check are adjustable until a shop run is measured.'),
  'stock-bins': station('stock-bins','Parts hutch · practice bin 3.4','bin-3-4',
    [7.62,1.478,-4.925],[7.57,-4.17],camera([7.42,1.63,-3.88],[7.62,1.43,-4.91],48),
    camera([7.96,1.62,-4.13],[7.62,1.42,-4.90],55),'visible bin and front verified; Graboid assignment unverified',
    stationEvidence.hutch,'Pink 3.4 has a Werewolf M028 front example. This run deposits and retrieves its own tagged Graboid from this demonstration address.'),
  'frame-stock': station('frame-stock','Frame wall · backing tray','white-gallery-workbench',
    [7.90,.80,-1.43],[7.41,-1.39],camera([6.55,1.57,-1.76],[7.89,1.14,-1.31],56),
    camera([7.03,1.50,-2.02],[7.86,.97,-1.42],54),'wall and tray visible; Graboid stock assignment unverified',
    stationEvidence.frameStock,'Stocked frame M001 and backing M002 are exact archived assets assigned to the fixture. Their photographed shelf slots remain open.'),
  'assembly-bench': station('assembly-bench','White worktable · assemble','white-gallery-workbench',
    fixturePlacements.worktop.workingPoint,[7.41,-1.27],camera([7.07,1.37,-1.78],[7.78,.82,-1.30],49),
    camera([7.12,1.28,-.92],[7.78,.80,-1.31],50),'table pose estimated from photo; use here is a rehearsal choice',
    stationEvidence.frameStock,'Same white worktop is used for assembly and final packing.'),
  'label-console': station('label-console','Titan console · MUNBYN label pickup','label-console-a',
    [6.245,1.101,-4.76],[6.24,-4.36],camera([6.06,1.44,-4.03],[6.25,1.12,-4.85],51),
    camera([6.92,1.44,-4.29],[6.25,1.12,-4.85],50),'model matched by equipment evidence; install pose estimated',
    stationEvidence.labeler,'Paper enters from the rear and exits at the front. Label pickup is a separate short trip to the installed device.'),
  'pack-bench': station('pack-bench','White worktable · final packing','white-gallery-workbench',
    fixturePlacements.worktop.workingPoint,[7.41,-1.27],camera([7.00,1.46,-1.80],[7.79,.81,-1.30],48),
    camera([7.20,1.35,-.84],[7.79,.81,-1.30],48),'table pose estimated from photo; use here is a rehearsal choice',
    stationEvidence.pack,'Apply the void label, fold the insert, wrap, bag and seal at the assembly worktop.'),
});

export const jobRoute = Object.freeze([
  'titan-2','paint-outside','dry-outside','stock-bins','frame-stock','assembly-bench','label-console','pack-bench',
]);
const insideDoor = outdoorBoundary.approach;
const throughDoor = outdoorBoundary.passage;
const outsideDoor = outdoorBoundary.crossing;
const eastAisle = [7.53,-3.25];
const consoleBypass = [[7.25,-4.34],[6.84,-4.38]];
const legs = [
  ['titan-2','paint-outside',[[5.74,-3.24],eastAisle,insideDoor,throughDoor,outsideDoor], 'hypothesis · doorway and exterior'],
  ['paint-outside','dry-outside',[], 'hypothesis · exterior'],
  ['dry-outside','stock-bins',[outsideDoor,throughDoor,insideDoor,[7.78,-3.79]],'hypothesis · doorway and exterior'],
  ['stock-bins','frame-stock',[[7.54,-3.43],eastAisle,[7.35,-2.04]]],
  ['frame-stock','assembly-bench',[]],
  ['assembly-bench','label-console',[[7.35,-2.04],eastAisle,...consoleBypass]],
  ['label-console','pack-bench',[consoleBypass[1],consoleBypass[0],eastAisle,[7.35,-2.04]]],
];

const byDistance = points => points.reduce((sum,point,index) =>
  index ? sum + Math.hypot(point[0]-points[index-1][0],point[1]-points[index-1][1]) : sum,0);

export const routes = Object.freeze(Object.fromEntries(legs.map(([from,to,via,confidence]) => {
  const points = [stations[from].walk,...via,stations[to].walk];
  return [`${from}>${to}`,Object.freeze({from,to,points,meters:byDistance(points),
    confidence:confidence ?? 'modeled in-room route'})];
})));

export function routeBetween(from,to) {
  const direct = routes[`${from}>${to}`];
  if(direct) return direct;
  const reverse = routes[`${to}>${from}`];
  if(reverse) return {...reverse,from,to,points:[...reverse.points].reverse()};
  if(!stations[from] || !stations[to]) return null;
  const start = jobRoute.indexOf(from);
  const end = jobRoute.indexOf(to);
  if(start === end) return {from,to,points:[stations[from].walk],meters:0,confidence:'same station'};
  const direction = Math.sign(end-start);
  const points = [stations[from].walk];
  let assumedExterior = false;
  for(let at=start;at!==end;at+=direction) {
    const link = routeBetween(jobRoute[at],jobRoute[at+direction]);
    points.push(...link.points.slice(1));
    assumedExterior ||= link.confidence.startsWith('hypothesis');
  }
  return {from,to,points,meters:byDistance(points),
    confidence:assumedExterior ? 'hypothesis · includes exterior' : 'modeled in-room route'};
}

export function routePoint(route, fraction, height = 1.05) {
  const {points,meters} = route;
  let remaining = Math.max(0,Math.min(1,fraction))*meters;
  for(let index=1;index<points.length;index++) {
    const [x,z] = points[index-1];
    const [toX,toZ] = points[index];
    const distance = Math.hypot(toX-x,toZ-z);
    if(distance && remaining <= distance) {
      const mix = remaining/distance;
      return [x+(toX-x)*mix,height,z+(toZ-z)*mix];
    }
    remaining -= distance;
  }
  const [x,z] = points.at(-1);
  return [x,height,z];
}
