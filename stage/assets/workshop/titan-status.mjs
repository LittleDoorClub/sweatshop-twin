const phaseLabels={
  idle:'Idle', preparing:'Preparing', printing:'Printing', paused:'Paused',
  complete:'Complete', stopped:'Stopped', error:'Printer error', unknown:'Status unknown'
};
const displayNumber=(value,unit) => Number.isFinite(value)?Math.round(value)+unit:'—';
const doorPhase = {
  IDLE:'idle', READY:'idle', STANDBY:'idle', PREPARE:'preparing', SLICING:'preparing',
  PRINTING:'printing', RUNNING:'printing', PAUSED:'paused', PAUSE:'paused',
  FINISH:'complete', FINISHED:'complete', COMPLETE:'complete', STOPPED:'stopped', FAILED:'error', ERROR:'error'
};
const linkOwner = 'titan-2-status';

export function titanDoorObservation(link) {
  if (link.mode !== 'live') return {connection:link.mode === 'checking'?'loading':'disconnected'};
  const row = link.statusOf('Titan-2');
  if (!row || row.stale === true || /^STALE$/i.test(row.state ?? '')) return {connection:'stale'};
  const measuredAgo = Number.isFinite(row.age_s) && row.age_s >= 0 ? row.age_s * 1000 : 0;
  const readingTime = link.checkedAt - measuredAgo;
  return {
    connection:'receiving', observedAt:readingTime > 0 ? readingTime : null,
    phase:doorPhase[String(row.state ?? '').toUpperCase()] ?? 'unknown', job:row.subtask,
    progress:Number.isFinite(row.percent)?Math.max(0, Math.min(100,row.percent)):null,
    layer:row.layer_num ?? null, layers:row.total_layer_num ?? null,
    nozzleC:row.nozzle_temper ?? null, bedC:row.bed_temper ?? null, minutesRemaining:row.mc_remaining_time ?? null
  };
}

export function createTitanStatusPanel($, door = null){
  let opened=false;
  let timer=null;
  let request=null;
  let lastObservation=null, unsubscribe=null;
  const progress=$('titanProgress').querySelector('progress');

  function show({connection,mode,observedAt,phase,job,progress:percent,layer,layers,nozzleC,bedC,minutesRemaining}){
    $('titanLive').dataset.connection=connection;
    $('titanSource').textContent=mode==='fixture'?'Test data':'Read-only';
    const isObservation=Boolean(observedAt);
    const headline=({
      loading:'Checking status…',
      waiting:'Waiting for shop connection',
      disconnected:'Shop feed unavailable',
      stale:'No recent updates',
      receiving:phaseLabels[phase]??'Status unknown'
    })[connection];
    if($('titanConnection').textContent!==headline)$('titanConnection').textContent=headline;
    $('titanObservation').hidden=!isObservation;
    if(!isObservation){
      $('titanStatusDetail').textContent=connection==='loading'?'':'Use Simulation to run a virtual print while the shop feed is unavailable.';
      return;
    }
    const date=new Date(observedAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'});
    const lastReport=connection==='receiving'?'Last report':'Last known state';
    const phaseDetail=connection==='receiving'?'':' · '+(phaseLabels[phase]??'Unknown');
    $('titanStatusDetail').textContent=lastReport+' at '+date+phaseDetail;
    $('titanJob').textContent=job||'Job name unavailable';
    $('titanProgress').hidden=percent===null;
    progress.value=percent??0;
    $('titanPercent').textContent=displayNumber(percent,'%');
    $('titanLayer').textContent=layer===null?'—':String(layer)+(layers===null?'':' / '+layers);
    $('titanNozzle').textContent=displayNumber(nozzleC,' °C');
    $('titanBed').textContent=displayNumber(bedC,' °C');
    $('titanRemaining').textContent=displayNumber(minutesRemaining,' min');
  }

  async function poll(){
    const current=new AbortController();
    request=current;
    try{
      const response=await fetch('/api/titan-2/status',{signal:AbortSignal.any([current.signal,AbortSignal.timeout(3000)]),cache:'no-store'});
      if(!response.ok)throw new Error('Status unavailable');
      const data=await response.json();
      if(!opened||request!==current)return;
      if(!['waiting','disconnected','stale','receiving'].includes(data.connection))throw new Error('No printer status');
      if(data.observedAt)lastObservation=data;
      show(data.observedAt||!lastObservation?data:{...lastObservation,connection:'stale'});
    }catch{
      if(!opened||request!==current)return;
      show(lastObservation?{...lastObservation,connection:'stale'}:{connection:'disconnected'});
    }finally{
      if(opened&&request===current)timer=setTimeout(poll,4000);
    }
  }

  return {
    open(){
      if(opened)return;
      opened=true;
      show(lastObservation?{...lastObservation,connection:'stale'}:{connection:'loading'});
      if (door) {
        unsubscribe=door.subscribe(link=>{
          const data=titanDoorObservation(link);
          if(data.observedAt)lastObservation=data;
          show(data.observedAt||!lastObservation?data:{...lastObservation,connection:data.connection});
        });
        door.need(linkOwner,true);
      } else void poll();
    },
    close(){
      opened=false;
      unsubscribe?.();
      unsubscribe=null;
      door?.need(linkOwner,false);
      clearTimeout(timer);
      request?.abort();
      request=null;
    }
  };
}
