import {machines} from './machines.mjs';
import {attachSimulation} from './simulation.mjs';
import {REAL_PLATES} from './real-plates.mjs';

// 20 Dec 2026: every printer's job list is the plates Gabe really prints on it (real-plates.mjs, from his own files),
// the same in both editions. The three print lanes keep the same printers as before (Bones, Titan-1, Titan-2:
// shop.mjs printGroupIds and simulation-state.mjs) and start each one's first real plate. Every replay is checked
// against its saved fingerprint before it runs. Nothing here contacts a printer.
const laneFor=(machine,plate)=>Object.freeze({
  printerId:machine.id,printerName:machine.name,model:machine.model,title:plate.title,count:plate.count,
  key:plate.key,folder:plate.folder,plate:1,seconds:plate.seconds,grams:plate.grams,
  profileNote:plate.profileNote,dataSHA256:plate.dataSHA256
});

export function jobsForPrinter(printerId){
  const machine=machines.find(m=>m.id===printerId);
  if(!machine)return [];
  return (REAL_PLATES[printerId]??[]).map(plate=>laneFor(machine,plate));
}

export const mobilePrintLanes=Object.freeze(['bones','titan-1','titan-2'].map(id=>jobsForPrinter(id)[0]).filter(Boolean));

export function createLaneDriver(printer,lane){
  const selected=jobsForPrinter(lane.printerId).find(job=>job.key===lane.key);
  if(!selected||printer?.machine?.id!==selected.printerId||printer.machine.model!==selected.model){
    throw new Error('This saved job is not assigned to that printer.');
  }
  const replay=attachSimulation(printer);
  return {
    async prepare(){
      const source=await replay.prepare(selected.key);
      if(source.dataSHA256!==selected.dataSHA256){
        replay.stop();
        throw new Error('The saved replay does not match the selected job.');
      }
      return source;
    },
    at(elapsed,options={}){
      return replay.at(elapsed,{...options,solvedPose:false});
    },
    stop:replay.stop
  };
}
