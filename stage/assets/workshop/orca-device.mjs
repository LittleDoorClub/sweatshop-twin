import {PointLight} from 'three';

const icons='./orca-assets/';
export const orcaIcon=(key,alt='')=>'<img class="orca-icon" src="'+icons+key+(key.endsWith('.png')?'':'.svg')+'" alt="'+alt+'">';
const key=(action,label,content='',extra='')=>
  '<button type="button" data-action="'+action+'" aria-label="'+label+'" title="'+label+'" '+extra+'>'+(content||label)+'</button>';
const signed=value=>value>0?'+'+value:String(value);
const temp=number=>Number.isFinite(number)?Math.round(number):'—';
const axisDirection = [
  {name:'Y',axis:'y',sign:1,side:'north'},
  {name:'X',axis:'x',sign:1,side:'east'},
  {name:'−Y',axis:'y',sign:-1,side:'south'},
  {name:'−X',axis:'x',sign:-1,side:'west'}
];
const axisWheel=()=>'<div class="orca-wheel" aria-label="Move virtual X and Y">'+
  axisDirection.map(({name,axis,sign,side})=>[10,1].map(step=>
    key('orcaMove:'+axis+','+sign*step,'Move virtual '+axis.toUpperCase()+' '+signed(sign*step)+' mm',
      '<span>'+(step===10?name:signed(sign))+'</span>','class="orca-wheel-step '+side+' step-'+step+'"')).join('')).join('')+
  key('orcaMove:home','Home virtual axes',orcaIcon('monitor_axis_home'),'class="orca-wheel-home"')+'</div>';
const bedMoves=()=>'<div class="orca-bed-control" aria-label="Move virtual Z">'+
  [10,1,0,-1,-10].map(step=>step===0?'<span>Bed</span>':
    key('orcaMove:z,'+step,'Move virtual Z '+signed(step)+' mm',orcaIcon(step>0?'monitor_bed_up':'monitor_bed_down')+
      Math.abs(step))).join('')+'</div>';
const metric=(name,asset,id,max)=>'<label class="orca-temp">'+orcaIcon(asset)+
  '<span class="sr-only">'+name+' target temperature</span><strong id="orcaActual-'+id+'">—</strong>'+
  '<span>/</span><input type="number" data-orca-target="'+id+'" value="0" min="0" max="'+max+'" step="1"><span>°C</span></label>';

export function orcaSetup($){
  $('orcaTab').innerHTML=orcaIcon('tab_monitor_active')+'<span>Device</span>';
  $('orcaCamIcons').innerHTML=
    key('orcaCamera:switch','Switch Camera View',orcaIcon('camera_switch'))+
    key('orcaCamera:settings','Camera Setting',orcaIcon('camera_setting'),'aria-haspopup="dialog"');
  $('orcaPlayCamera').innerHTML=orcaIcon('monitor_play');
  $('orcaSignal').innerHTML=orcaIcon('monitor_signal_strong');
  $('orcaRig').innerHTML=
    '<div class="orca-title">Control<div class="orca-control-menu">'+
      key('orcaPopup:options','Print Options','','class="orca-pill"')+
      key('orcaPopup:calibration','Calibration','','class="orca-pill"')+'</div></div>'+
    '<div class="orca-rig-body">'+
      '<div class="orca-rig-grid">'+
        '<div class="orca-metrics">'+metric('Nozzle','monitor_nozzle_temp','nozzle',300)+
          metric('Bed','monitor_bed_temp','bed',80)+
          key('orcaPopup:fan','Fan',orcaIcon('monitor_fan_off')+'<span>Fan</span>','id="orcaFan" class="orca-fan"')+
          '<div class="orca-misc">'+
          key('orcaPopup:speed','Print speed',orcaIcon('monitor_speed')+'<span id="orcaSpeed">100%</span>')+
          key('orcaLamp:toggle','Lamp',orcaIcon('monitor_lamp_off')+'<span>Lamp</span>','id="orcaLamp" aria-pressed="false"')+
          '</div></div>'+
        '<div class="orca-motion">'+axisWheel()+bedMoves()+'</div>'+
        '<div class="orca-extruder">'+
          key('orcaMove:e,10','Feed virtual extruder',orcaIcon('monitor_extruder_up'))+
          '<span class="orca-filament-line" aria-hidden="true"></span>'+
          key('orcaMove:e,-10','Retract virtual extruder',orcaIcon('monitor_extruder_down.png'))+'<span>Extruder</span></div>'+
      '</div>'+
      '<div class="orca-ams"><div class="orca-ams-title">AMS lite</div><div class="orca-spools" aria-label="Virtual filament slots">'+
        ['A1','A2','A3','A4','Ext'].map((slot,i)=>
          key('orcaSpool:'+i,'Virtual filament '+slot,'<span>'+slot+'</span><b>'+(['PLA','PLA','—','—','—'][i])+'</b>',
            'class="orca-spool spool-'+i+'" aria-pressed="'+(i===0)+'"')).join('')+
      '</div><div class="orca-ams-actions">'+key('orcaMove:e,-10','Unload')+key('orcaMove:e,10','Load')+'</div></div>'+
      '<p id="orcaLocalStatus" class="sr-only" role="status"></p>'+
    '</div>';
}

export function createOrcaControls({$,printer,inUse,announce,isLive=()=>false,send=()=>{}}){
  const speedChoices=[['Silent',50],['Standard',100],['Sport',124],['Ludicrous',166]];
  const target={nozzle:0,bed:0};
  let speed=100;
  let fan=0;
  let lamp=null;
  let lampOn=false;
  let filament=0;
  let loadedSlot=0, actual=null, showedLive=false;
  const clamp=(n,lo,hi)=>Math.max(lo, Math.min(hi,n));
  function refresh(phase){
    for(const button of $('orcaRig').querySelectorAll('[data-action^="orcaMove:"],[data-action^="orcaSpool:"]')){
      button.disabled=isLive()||inUse(phase)||!printer();
    }
  }
  const liveGcode = param => send({print:{command:'gcode_line', param}});
  function showReadings(data){
    const values={nozzle:data?.hotendC??data?.nozzleC,bed:data?.bedC};
    for(const id of ['nozzle','bed']){
      const node=$('orcaActual-'+id),label=temp(values[id]);
      if(node.textContent!==label)node.textContent=label;
    }
  }
  function showSetpoints(){
    const live=isLive();
    const knownFan=live?actual?.cooling_fan_speed:fan;
    const knownLamp=live?actual?.lights_report?.[0]?.mode==='on':lampOn;
    $('orcaSpeed').textContent=live?(Number.isFinite(actual?.spd_mag)?actual.spd_mag+'%':'—'):speed+'%';
    const fanButton=$('orcaFan'), lampButton=$('orcaLamp');
    fanButton.querySelector('span').textContent=live?(Number.isFinite(knownFan)?'Fan '+knownFan+'%':'Fan —'):(knownFan?'Fan '+knownFan+'%':'Fan');
    fanButton.querySelector('img').src=icons+'monitor_fan_'+(knownFan?'on':'off')+'.svg';
    lampButton.setAttribute('aria-pressed',String(knownLamp));
    lampButton.querySelector('img').src=icons+'monitor_lamp_'+(knownLamp?'on':'off')+'.svg';
    for(const field of $('orcaRig').querySelectorAll('[data-orca-target]')){
      if(field===document.activeElement)continue;
      const id=field.dataset.orcaTarget;
      field.value=live?actual?.[id+'_target_temper']??'':target[id];
    }
  }
  function jog(request){
    const rig=printer();
    if(!rig||inUse()||isLive())return;
    if(rig.machine.model==='Giga'){
      const [axis,amount]=request.split(',');
      window.__b19Screens?.entries.get(rig.machine.id)?.device.jogPractice?.(axis,Number(amount));
      return;
    }
    if(request==='home'){
      rig.home();filament=0;announce('Virtual axes homed');return;
    }
    const [axis,deltaText]=request.split(',');
    const delta=Number(deltaText);
    if(![1,10,-1,-10].includes(delta))return;
    if(axis==='e'){
      filament=clamp(filament+delta,0,1000);
      rig.feed?.(filament,loadedSlot);
      announce('Virtual extruder moved '+signed(delta)+' mm');
      return;
    }
    // 19 Dec 2026: each Bambu printer publishes its own jog limits (the A2L is bigger than the A1); old A1 values are the fallback.
    const own=rig.owner.userData.axisLimits?.[axis];
    const fallback={
      x:['Moving X printhead','x',-.159,.159,1],
      y:['Moving Y carriage','z',-.130,.158,-1],
      z:['Moving Z gantry','y',.180,.427,1]
    }[axis];
    const settings=own&&fallback?[...own,fallback[4]]:fallback;
    if(!settings)return;
    const [name,coordinate,min,max,direction]=settings;
    const part=rig.owner.getObjectByName(name);
    if(!part)return;
    const old=part.position[coordinate];
    part.position[coordinate]=clamp(old+delta*direction/1000,min,max);
    announce('Virtual '+axis.toUpperCase()+' moved '+signed(Math.round((part.position[coordinate]-old)*direction*1000))+' mm');
  }
  function showSetting(id){
    const panel=$('orcaOptions'), content=$('orcaOptionBody');
    const title={speed:'Print speed',fan:'Fan',options:'Print Options',calibration:'Calibration'}[id];
    if(!title)return;
    $('orcaOptionTitle').textContent=title;
    if(id==='speed'){
      const preset=isLive()?actual?.spd_mag:speed;
      content.innerHTML='<div class="orca-speed-list">'+speedChoices.map(([name,pct])=>
        key('orcaSpeed:'+pct,name+' '+pct+'%',name+' <strong>'+pct+'%</strong>','aria-pressed="'+(preset===pct)+'"')).join('')+'</div>';
    }else if(id==='fan'){
      const value=isLive()?actual?.cooling_fan_speed??'':fan;
      content.innerHTML='<label class="orca-fan-setting">Part cooling <output id="orcaFanOutput">'+
        (value===''?'—':value+'%')+'</output><input '+(isLive()?'type="number" placeholder="%"':'type="range"')+
        ' min="0" max="100" step="1" value="'+value+'" data-orca-fan aria-label="Part cooling fan percent"></label>';
    }else if(id==='calibration'){
      content.innerHTML=isLive()?'<p>Use the physical printer to calibrate while this connection has no calibration control.</p>'
        :'<p>Return the virtual printer to its modeled home position.</p>'+
          key('orcaMove:home','Home virtual axes','','class="orca-pill" '+(inUse()?'disabled':''));
    }else{
      content.innerHTML='<p>The saved simulation uses the job’s original slicer settings.</p>';
    }
    if(!panel.open)panel.showModal();
  }
  return {
    refresh,
    rate:()=>speed/100,
    report(data){ if(!isLive()&&data)showReadings(data); },
    reportLive(data){
      actual=data;
      const live=isLive();
      if(live)showReadings({nozzleC:data?.nozzle_temper,bedC:data?.bed_temper});
      else if(showedLive)showReadings(null);
      showedLive=live;
      showSetpoints();
    },
    handle(verb,arg){
      if(verb==='orcaMove')jog(arg);
      if(verb==='orcaPopup')showSetting(arg);
      if(verb==='orcaSpeed'){
        const pct=Number(arg);
        const level=speedChoices.findIndex(item=>item[1]===pct)+1;
        if(!level)return;
        $('orcaOptions').close();
        if(isLive()){send({print:{command:'print_speed',param:String(level)}});return;}
        speed=pct;$('orcaSpeed').textContent=pct+'%';
        announce('Simulation speed '+pct+'%');
      }
      if(verb==='orcaLamp'){
        if(isLive()){
          const mode=actual?.lights_report?.[0]?.mode;
          if(!mode){announce('Waiting for a real lamp reading.');return;}
          send({system:{command:'ledctrl',led_node:'chamber_light',led_mode:mode==='on'?'off':'on'}});
          return;
        }
        const rig=printer();
        if(!rig)return;
        if(!lamp){
          lamp=new PointLight(0xffecd6,0,.9,1.55);
          lamp.position.set(.122,.4,.195);
          rig.owner.add(lamp);
        }
        lampOn=!lampOn;lamp.intensity=lampOn?3.6:0;
        const button=$('orcaLamp');button.setAttribute('aria-pressed',String(lampOn));
        button.querySelector('img').src=icons+'monitor_lamp_'+(lampOn?'on':'off')+'.svg';
      }
      if(verb==='orcaSpool'){
        const slot=Number(arg);
        if(!Number.isInteger(slot)||slot<0||slot>4||inUse()||!printer()||isLive())return;
        loadedSlot=slot;
        for(const item of $('orcaRig').querySelectorAll('[data-action^="orcaSpool:"]')){
          item.setAttribute('aria-pressed',String(item.dataset.action==='orcaSpool:'+slot));
        }
      }
    },
    input(element,commit=true){
      if(isLive()){
        if(!commit||element.value==='')return;
        const value=Number(element.value);
        if(!Number.isInteger(value)||value<0)return;
        if(element.hasAttribute('data-orca-fan')&&value<=100){
          $('orcaOptions').close();
          liveGcode('M106 P1 S'+Math.round(value*255/100));
        }else if(element.dataset.orcaTarget==='nozzle'&&value<=300)liveGcode('M104 S'+value);
        else if(element.dataset.orcaTarget==='bed'&&value<=80)liveGcode('M140 S'+value);
        showSetpoints();
        return;
      }
      if(element.hasAttribute('data-orca-fan')){
        fan=clamp(Number(element.value)||0,0,100);
        $('orcaFanOutput').textContent=fan+'%';
        const button=$('orcaFan');
        button.querySelector('span').textContent=fan?'Fan '+fan+'%':'Fan';
        button.querySelector('img').src=icons+'monitor_fan_'+(fan?'on':'off')+'.svg';
      }else if(element.dataset.orcaTarget in target){
        const id=element.dataset.orcaTarget;
        target[id]=clamp(Number(element.value)||0,0,id==='nozzle'?300:80);
        element.value=target[id];
        announce('Virtual '+id+' setpoint '+target[id]+' °C');
      }
    }
  };
}
