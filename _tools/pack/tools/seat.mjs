import {chromium} from 'playwright';import {serve} from './server.mjs';
const s=await serve(process.argv[2],9487,false);const b=await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
try{const p=await b.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});await p.goto('http://127.0.0.1:9487/#printers');await p.waitForFunction(()=>window.__b19Screens?.entries?.size===7);await p.waitForTimeout(900);
console.log(JSON.stringify(await p.evaluate(()=>{const {THREE:T,scene}=__b19Screens.three;scene.updateMatrixWorld(true);const box=o=>new T.Box3().setFromObject(o,true);
 const g=__b19Screens.entries.get('godzilla-2').printer.group;let board;g.traverse(o=>{if(o.name.startsWith('Plywood top shelf'))board=box(o)});
 const r={boardTopY:+board.max.y.toFixed(4)};
 for(const id of ['vampire','werewolf','titan-1']){const a=__b19Screens.entries.get(id).printer.group;const feet=[];a.traverse(o=>{if(/^Damping foot|foot/i.test(o.name)&&o.isMesh)feet.push(box(o).min.y)});
  const bb=box(a);const c=bb.getCenter(new T.Vector3());
  r[id]={groupMinY:+bb.min.y.toFixed(4),gapToBoard_mm:+((bb.min.y-board.max.y)*1000).toFixed(1),feetMinY_gap_mm:feet.length?+((Math.min(...feet)-board.max.y)*1000).toFixed(1):null,feet:feet.length,
   centerInsideBoardXZ:c.x>board.min.x&&c.x<board.max.x&&c.z>board.min.z&&c.z<board.max.z,forward:a.getWorldDirection(new T.Vector3()).toArray().map(n=>+n.toFixed(3))}}
 return r})));}finally{await b.close();s.close()}
