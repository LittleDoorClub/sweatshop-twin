import {staticURL} from './mobile-assets.mjs';
import {MEMBERS} from './b19/members.mjs';
// Signed out on the public copy: a chip and a stand-in card say that signing in shows Gabe's real products (20 Dec 2026).
import {mountSigninHint, standinTapped, connectSigninHint} from './b19/signin-hint.mjs';
mountSigninHint();
import {createCameraPair} from './wyze/camera-pair.mjs';
import {machines} from './machines.mjs';
import {authorCaptureEnabled} from './review-data.mjs';
import {orders, products, statusFor as sampleStatus, storeKey} from './sample-orders.mjs';
import {attachTvRemote} from './tv-remote.mjs';
import {icon} from './icons.mjs';
import {mountLiveOrders} from './orders-live/orders-live.mjs';
// Assembly guide (20 Dec 2026, Claude assembly-preview). Anthony, 20 Dec 2026 (summary, relayed): bring back the older
// version's instructions for which frames and sculpture pieces go together and how to assemble each product, with
// assembly help inside Orders ("How to put this together" on every order line).
import {mountAssemblyGuide,guideButton} from './assembly-guide/guide.mjs';
// Only Gabe controls the REAL printers in Gabe's copy (Anthony, 19 Dec 2026, relayed); the practice copy is unchanged.
import {allowControl, watchNoteHtml, controlReady} from './b19/control-gate.mjs';
// Simulation | Real printers, and Anthony's "Safety: simulate prints" menu switch (21 Dec 2026, Claude safety-switch kit).
import {printerMode, setPrinterMode, modeNoteHtml, safetyMenuItem, onGateChange} from './b19/control-gate.mjs';
import {HAS_LIVE_CONTROLS, IS_GABE} from './b19/edition.mjs';
import {bus,topic} from './b19/uns.mjs';
import './print-agent/print-requests.mjs'; // agent print requests, Gabe's edition only (20 Dec 2026, Claude agent-print-tool)
// Printer cameras (20 Dec 2026, Claude). Anthony, 20 Dec 2026 (relayed): "yes add the cameras and slice tab to both apps".
// Slicing lives in OrcaSlicer → Prepare / Preview (Anthony, 20 Dec 2026, relayed: it belongs under Printers, not in a bottom tab).
import {openNativeOrca} from './slicing/native-orca-workspace.mjs';
import {mountOrcaSlice} from './slicing/orca-slice.mjs';
// Big round X on a printer's Touchscreen view, like Codex's Printers C build (Anthony, 20 Dec 2026, relayed).
import {mountExitX} from './exit-x/exit-x.mjs';
import {mountCameraSwitch} from './printer-cams/camera-switch.mjs';
// Gabe's printer door (20 Dec 2026, Claude): his house printers on the Printers screen, real status once the door allows it.
import {doorLink,twinId} from './printer-cams/door-link.mjs';
import {doorStripHtml,doorRealLine} from './printer-cams/door-cams.mjs';
import {closePrinterLive,openPrinterLive,configureLive} from './printer-cams/printer-live.mjs';
import {mountBedAlerts} from './printer-cams/bed-alerts.mjs';
// Live orders (19 Dec 2026, Anthony: "this app should have that information"): real open orders when signed in; the practice queue stays behind a button.
let liveOrders=null,showPractice=null,lastLive='';
import {orcaIcon,orcaSetup,createOrcaControls} from './orca-device.mjs';
import {createTitanStatusPanel} from './titan-status.mjs';
import {benchAssemblySteps as assembly} from './bench-assembly.mjs';
import {displayPrintStatus,laneState,printLabels,printPhase,syncPrintDisplay} from './simulation-state.mjs';
// HOME FARM (21 Dec 2026): Shop | Home switch; with ?site=home the app shows Gabe's home print farm (home/site.mjs).
import {IS_PAINT,IS_HOME,ROOM,HOME_ALLOWED,switchSite} from './home/site.mjs';
import {mountSiteSwitch,siteTabs} from './home/home-switch.mjs';
const HOME_TEXT=ROOM?.HOME_TEXT??{}; // HOME SIGN-IN (21 Dec 2026): the home floor's words come with the room's file (signed in only)

const $=id=>document.getElementById(id);
const app=$('workshop');
const printerLayout = new URLSearchParams(location.search).get('layout');
app.dataset.layout = ['a','b','c'].includes(printerLayout) ? printerLayout : 'c';
// Existing artwork and provenance in logos/logos.json. Fall back to the named machine render.
// The emblems come from Gabe's own files, so signed out (b19/members.mjs) every printer shows its machine render.
const printerMarks = new Set(MEMBERS ? ['vampire','werewolf','bones','hawk'] : []);
function printerImage(id){
  const machine=IS_HOME?ROOM.pictureURL(id):staticURL(new URL('./thumbs/device-'+id+'.webp',import.meta.url)); // HOME SIGN-IN: home pictures, signed in only
  const logo=printerMarks.has(id)?staticURL(new URL('./thumbs/mark-'+id+'.webp',import.meta.url)):null;
  return '<span class="machine-art"><img class="machine-icon" alt="" src="'+machine+'">'+
    (logo?'<img class="machine-logo" alt="" src="'+logo+'">':'')+'</span>';
}
app.addEventListener('error',event=>{
  if(event.target?.classList?.contains('machine-logo'))event.target.remove();
},true);
const titanStatus=createTitanStatusPanel($, HAS_LIVE_CONTROLS ? doorLink() : null);
let deviceMode=null,deviceReturn=null,screensReady,makeCamera;
let orcaCameraOn=true;
const packingLayout='proposed';
const screens=[['shop',IS_HOME?HOME_TEXT.tab:'Workshop','map'],['orders','Orders','tv'],['printers','Printers','printer'],['cameras','Cameras','camera']];
const captureMode=authorCaptureEnabled&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).get('capture')==='1';
const feltGuide = [
  ['setup', 'Start with the felt backing paper facing up', 'plug', 1700],
  ['unroll', 'Unroll enough felt for the backing', 'plug', 2400],
  ['stack-felt', 'Set the folded felt on the bench, liner facing up', 'plug', 2400],
  ['lay-backing', 'Set the frame backing key-side up', 'plug', 1900],
  ['trim', 'Use the backing as a guide and cut around the edge', 'plug', 6200],
];
const captureAssembly=assembly.flatMap(step=>step[0]==='transfer'
  ?[['precut','Proposed · Precut felt seats flat','plug',3000],step]:[step]);
let guideDismissed=false;
const parts=[
  {id:'Frame',image:'frame',location:'Assembly bench'},
  {id:'Backing',image:'backing',location:'Assembly bench'},
  {id:'Felt',image:'felt',location:'Felt workbench'},
  {id:'Sculpture',image:'sculpture',location:'Sculpture bin'}
];
const packing=[
  {phase:'label',view:'label',picture:'print-label',tile:'Print label',title:'Print label',ms:1400},
  {phase:'apply-label',view:'apply-label',picture:'label-on-mailer',tile:'Label back',title:'Label back of bag',ms:2050},
  {phase:'stickers',view:'stage',picture:'sticker',tile:'Fragile stickers',title:'Add fragile stickers',ms:1700},
  {phase:'wrap',view:'ceiling',picture:'wrap',tile:'Bubble wrap',title:'Bubble wrap',ms:2300},
  {phase:'bag',view:'bag',picture:'mailer',tile:'Bag',title:'Bag and seal',ms:2950}
];
const previousStoreKey='sweatshop-mobile-samples-v3';
function buildJob(order){
  const units=order.lines.flatMap(({sku,quantity})=>Array.from({length:quantity},(_,index)=>({
    product:products[sku],ordinal:index+1,quantity,checked:new Set(),pose:'none',stickersPresent:false
  })));
  return {order,units,packed:0,picked:new Set(),assembled:false,log:[]};
}
const jobs=new Map(orders.map(order=>[order.id,buildJob(order)]));
// Replays use the exact toolpaths, with independently accelerated clocks for the short demo.
const demoPlateSeconds={'titan-1':4.35,'titan-2':5.65,bones:6.95};
const demoZoomLead=.35;
let shop=null,shopLoading=null,sceneRequest=0,plateModule=null,titanCamera=null,batchStarting=false;
const selectedPrintJobs=new Map();
const laneByPrinter=new Map();
let displaySignature='';
let localPrintRows=[];
const printDisplay=syncPrintDisplay(paintOrderBoard);
// TV remote (Anthony, 20 Dec 2026, summary): tapping TV remote, from any tab, switches to the Workshop part of the app with
// the camera centered right on the TV and nothing behind the remote (it used to switch to Orders, whose text stayed
// behind the remote). Closing the remote returns to normal: the same tab as before (and the Gabe panel, if it was open),
// and on the Workshop the same camera spot and Walk / Orbit mode.
let remoteReturn=null;
const tvRemote=attachTvRemote($('tvRemote'),$('openTvRemote'),paintOrderBoard,{beforeOpen(){
  const gabe=$('workflow').querySelector('.tab-gabe[aria-expanded="true"]');
  remoteReturn={screen:state.screen,gabe:Boolean(gabe),view:state.screen==='shop'?shop?.viewSnapshot?.()??null:null};
  // The Workshop tab, as if tapped: it also closes the Gabe panel.
  if(state.screen!=='shop'||gabe)$('workflow').querySelector('[data-action="open:shop"]')?.click();
}});
// Runs after the remote is open. The TV view is an Orbit view (from Walk the camera first stays where you stand), and it
// is centered in the part of the 3D view the remote leaves free.
$('openTvRemote').addEventListener('click',()=>{if($('tvRemote').open)void sceneAction(scene=>{
  if(scene.cameraRig?.mode==='walk')scene.cameraRig.setMode('orbit');
  scene.focusFixture('workflow-tv',{inset:remoteInset()});
});});
$('tvRemote').addEventListener('close',()=>{
  const back=remoteReturn;remoteReturn=null;
  if(!back||state.demo)return;
  if(back.screen!=='shop')openScreen(back.screen);
  else void sceneAction(scene=>back.view?scene.restoreView(back.view):scene.home());
  if(back.gabe)$('workflow').querySelector('.tab-gabe[aria-expanded="false"]')?.click();
});
// The part of the 3D view the open remote covers, as shares of the view: a strip along the bottom on phones; on wide
// screens, where the remote sits in the bottom-right corner, the strip to its right (the TV is then centered left of it).
// Escape closes the remote like its X does, and nothing else: cards hidden behind it (corner shelves, paint area) stay.
$('tvRemote').addEventListener('keydown',event=>{if(event.key==='Escape')event.stopPropagation();});
function remoteInset(){
  const view=$('scene').getBoundingClientRect(),box=$('tvRemote').getBoundingClientRect();
  if(!view.width||!view.height||!box.width||!box.height)return null;
  const share=v=>Math.min(.85,Math.max(0,v)); // the free strip beside or above the remote can be narrow on a landscape phone
  const above=(box.top-view.top)*view.width,beside=(box.left-view.left)*view.height;
  return beside>above?{top:0,bottom:0,left:0,right:share((view.right-box.left)/view.width)}
    :{top:0,bottom:share((view.bottom-box.top)/view.height),left:0,right:0};
}
// Blue shop lights key on the TV remote (the ceiling LED strip in room.mjs, feature 'shop-leds').
// Anthony, 20 Dec 2026 (summary): the blue lights used to go on and off from the TV remote, and that stopped working.
{const key=$('remoteLights');
  if(key){
    const paint=on=>{key.setAttribute('aria-pressed',String(on));key.title='Blue shop lights: '+(on?'on':'off');};
    // On the dialog, after tv-remote.mjs's own click handler, so a drag or multi-touch the remote rejects does not toggle the lights.
    $('tvRemote').addEventListener('click',async event=>{
      if(event.defaultPrevented||!event.target.closest('#remoteLights'))return;
      const opened=await ensureShop(),leds=opened?.roomFeature?.('shop-leds');
      if(!leds?.toggle)return;
      leds.toggle();const on=leds.label()==='Turn LEDs off';paint(on);
      const say=$('remoteAnnounce');if(say)say.textContent='Blue shop lights '+(on?'on':'off');
    });
  }}
const state={screen:'shop',orderId:orders[0].id,chosen:false,part:null,inspection:null,motion:null,
  packPreview:null,completionAt:0,printer:null,prints:new Map(),demo:null,viewMode:'orbit',
  cameraAngle:'oblique',cameraInspect:false};
const job=()=>state.demo?.job??jobs.get(state.orderId);
const unit=()=>job().units[Math.min(job().packed,job().units.length-1)];
const packed=()=>job().packed===job().units.length;
const product=()=>unit().product;
const nextCheck=()=>packing.findIndex(({phase})=>!unit().checked.has(phase));
function restoreJobs(){
  try{
    const present=localStorage.getItem(storeKey);
    const previous=present?null:JSON.parse(localStorage.getItem(previousStoreKey));
    const saved=present?JSON.parse(present):{S102:previous?.S102};
    for(const [id,run] of jobs){
      const savedJob=saved?.[id];
      if(!savedJob)continue;
      if(Array.isArray(savedJob.log))run.log=savedJob.log.filter(event=>event?.order===id).slice(-100);
      run.assembled=savedJob.assembled===true;
      if(Number.isInteger(savedJob.packed)&&savedJob.packed>=0&&savedJob.packed<=run.units.length)run.packed=savedJob.packed;
      for(const [index,item] of run.units.entries()){
        const savedUnit=savedJob.units?.[index];
        if(!savedUnit)continue;
        item.checked=new Set(packing.map(({phase})=>phase).filter(phase=>savedUnit.checked?.includes(phase)));
        if(['none','seal',...packing.map(({phase})=>phase)].includes(savedUnit.pose))item.pose=savedUnit.pose;
        item.stickersPresent=savedUnit.stickersPresent===true;
      }
    }
  }catch{}
}
function saveJobs(){
  if(state.demo)return;
  try{
    const saved=Object.fromEntries([...jobs].map(([id,run])=>[id,{packed:run.packed,assembled:run.assembled,log:run.log.slice(-100),units:run.units.map(item=>({
      checked:[...item.checked],pose:item.pose,stickersPresent:item.stickersPresent
    }))}]));
    localStorage.setItem(storeKey,JSON.stringify({...saved,updatedAt:Date.now()}));
  }catch{}
}
restoreJobs();
const note=(event,asset=state.orderId)=>job().log.push({
  event,asset,atMs:Math.round(performance.now()),order:state.orderId,item:Math.min(job().packed+1,job().units.length)
});
const picture=(name,art=false,photo='')=>{
  const local='./'+(art?'assets/art':'images')+'/'+name+'.webp';
  // Store photo first (Gabe's real listing picture); the local picture if the store photo can't load.
  return photo&&!['127.0.0.1','localhost'].includes(location.hostname)?'<img draggable="false" alt="" referrerpolicy="no-referrer" src="'+photo+'" onerror="this.onerror=null;this.src=\''+local+'\'">'
    :'<img draggable="false" alt="" src="'+local+'">';
};
const text=value=>'<span class="word">'+value+'</span>';
const tag=(glyph,label)=>icon(glyph)+text(label);
const button=(action,content,attrs='')=>'<button type="button" data-action="'+action+'" '+attrs+'>'+content+'</button>';
function ensureShop(){
  if(shopLoading)return shopLoading;
  const startup=$('startup');
  startup.textContent=IS_HOME?HOME_TEXT.opening:'Opening the 3D shop…';
  startup.hidden=false;
  // Load the outdoor models only when opening the Spray area.
  let openDetails;const detailsGate=new Promise(resolve=>{openDetails=resolve;});
  shopLoading=Promise.all([import('./shop.mjs'),import('./mobile-print-lanes.mjs'),import('./mobile-cameras.mjs')])
    .then(async ([scene,plates,cameras])=>{
      const opened=await scene.openShop($('scene'),$('viewport'),{spotlight:true,lean:true,navigation:true,packingLayout,detailsGate,viewInsets,controls:$('controls')});
      plateModule=plates;
      for(const lane of plates.mobilePrintLanes)laneByPrinter.set(lane.printerId,lane);
      makeCamera=id=>cameras.createTitanCamera(opened.printers.get(id),$('scene'));
      shop=opened;connectShop(opened);wireCameraMenu(opened);
      // Build 19: a working touchscreen on every printer (practice simulation in this build).
      screensReady=import('./b19/screens.mjs').then(b19=>b19.mountScreens(opened,{lanes:plates,onOpen:selectPrinter,onExit:leaveDevice,
        appRun:id=>{const run=state.prints.get(id);return run?{key:run.lane.key,position:run.result?.telemetry?.commandedMm,phase:run.phase,progress:run.result?.progress??0,layer:run.result?.layer,totalLayers:run.result?.totalLayers}:null;},
        appToggle:(id,key)=>{
          if(!allowControl())return; // Gabe-only real-printer control (Anthony, 19 Dec 2026, relayed)
          if(key&&plates.jobsForPrinter(id).some(lane=>lane.key===key))selectedPrintJobs.set(id,key);
          void togglePrint(id,Boolean(key));
        },appCancel:id=>{if(allowControl())cancelPrint(id);}})).catch(error=>console.error('Build 19 screens:',error));
      const loadOutside = IS_PAINT;
      let outside = Promise.resolve([]);
      if (loadOutside) {
        const loading = document.createElement('button');
        loading.id = 'paintPending'; loading.type = 'button'; loading.textContent = 'Loading spray area…';
        loading.disabled = true;
        $('viewport').append(loading);
        const showPaint = async () => {
          try {
            const paint = await importAgain(attempt => import('./paint-area.mjs' + (attempt ? '?retry=' + attempt : '')));
            const area = await paint.mountPaintArea(opened, {app, viewport:$('viewport')});
            loading.remove();
            if (IS_PAINT && state.screen === 'shop' && !opened.screenFocused()) area.view();
          } catch (error) {
            loading.textContent = 'Retry spray area'; loading.disabled = false;
            loading.onclick = () => { loading.disabled = true; loading.textContent = 'Loading…'; void showPaint(); };
            console.warn('Paint area unavailable', error.message);
          }
        };
        outside = Promise.allSettled([showPaint(),
          importAgain(attempt=>import('./exterior/shop-mount.mjs'+(attempt?'?retry='+attempt:''))).then(ext=>ext.mountBuildingExterior(opened))]);
      }
      // Gabe's Wyze Bulb Cam (SkyView 1, simulation) and the closet breaker panel also load after the first view.
      // Let input and the first room frame through before building optional internals.
      const extraFrame=()=>IS_HOME?new Promise(()=>{}):new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0))); // HOME FARM: never at home
      extraFrame().then(()=>import('./wyze/shop-mount.mjs')).then(cam=>cam.mountBulbCamInShop(opened,{app}))
        .catch(error=>console.error('Bulb Cam:',error));
      extraFrame().then(()=>import('./breaker-panel/shop-mount.mjs')).then(box=>box.mountBreakerPanel(opened,{app}))
        .catch(error=>console.error('Breaker panel:',error));
      import('./ask-gabe/mount.mjs').then(gabe=>gabe.mountAskGabeIfSignedIn()).catch(error=>console.error('Ask Gabe:',error));
      // The white corner shelves by the TV (78 items, matched to Gabe's print files where found) replace the old hutch and bins.
      outside.then(async()=>{
        // Keep a burst of gallery parses out of the first interaction with the patio.
        await new Promise(resolve=>setTimeout(resolve,950));
        openDetails();
        if(!IS_HOME)importAgain(attempt=>import('./corner-shelves/shop-mount.mjs'+(attempt?'?retry='+attempt:''))).then(shelf=>shelf.mountCornerShelves(opened,{app,viewport:$('viewport')}))
          .catch(error=>console.error('Corner shelves:',error));
      });
      // The Color button beside Recenter picks the selection tint (Color tint + Lift, selection-look.mjs).
      import('./selection-color.mjs').then(tint=>{tint.mountSelectionColor(opened.selectionLook,{viewport:$('viewport'),before:$('recent')});
        if($('tintColor')&&opened.cameraRig?.addMenuItem)opened.cameraRig.addMenuItem($('tintColor'),{order:10});})
        .catch(error=>console.error('Selection color:',error));
      app.dataset.modelReady='true';
      $('scenePoster').hidden=true;startup.hidden=true;
      render();
      return opened;
    }).catch(error=>{
      shopLoading=null;
      startup.textContent='Could not open the 3D shop. Tap a shop action to retry.';
      startup.hidden=false;
      console.error(error);
      return null;
    });
  return shopLoading;
}
// A module that failed to download is asked for again (a fresh address, so the browser does not reuse the failure).
async function importAgain(load,tries=5){
  for(let attempt=0;;attempt++){
    try{return await load(attempt);}
    catch(error){
      if(attempt>=tries)throw error;
      await new Promise(resolve=>setTimeout(resolve,Math.min(8000,700*2**attempt)));
    }
  }
}
// Camera Menu (Anthony, 20 Dec 2026): Color and Paint area live in the camera row's Menu instead of being separate
// buttons, and the Menu holds whatever is added later. selection-color.mjs and paint-area.mjs are unchanged: the Color
// button itself moves into the Menu; the Menu's Paint area item presses the paint area's own (hidden) button.
const CAMERA_MENU_STYLE=`#paintArea .paint-chip{display:none!important}
#paintPending{position:absolute;top:12px;left:50%;transform:translateX(-50%);z-index:8;padding:8px 12px}
#fitPractice{position:absolute;left:12px;top:12px;z-index:8;width:min(336px,calc(100% - 24px));background:#fcfdfb;color:#20362a;
  border:1px solid #abbfb1;border-radius:10px;padding:10px;box-shadow:0 3px 14px #0b1d1840}
#fitPractice header{display:flex;align-items:center;justify-content:space-between;gap:8px}
#fitPractice p{margin:5px 0 8px}
#fitPractice .fit-choices{display:flex;gap:6px}
#fitPractice button{min-height:38px;background:#e5eee6;color:#153324;border:1px solid #aec2b3;border-radius:6px;padding:4px 8px;font:inherit;cursor:pointer}
#fitPractice button[data-fit="graboid"]{flex:1}
#tintMenu{z-index:7;bottom:calc(var(--rig-controls-h,44px) + 18px)!important;max-height:calc(100% - var(--rig-controls-h,44px) - 30px);overflow:auto}
@media (max-height:500px){#tintMenu{grid-template-columns:repeat(4,auto)}}
`;
/* Anthony, 20 Dec 2026 (summary): no empty band between the bottom tabs and the browser's own bottom bar. The strip under
   the app (behind mobile Safari's floating bar, or the home-indicator strip) gets the tab bar's own color, so the tab bar
   runs to the bottom edge instead of leaving a differently colored band. Set at load, on every screen. */
{const style=document.createElement('style');style.id='bottomStripStyle';style.textContent=':root:root{background:#17261e}'
  /* Anthony, 20 Dec 2026 (summary): the strip between the tabs and Safari's bar is "just blank space". In a browser tab the
     browser's own bar sits under the page, so the tabs keep only a thin edge; the full home-indicator clearance stays for the
     installed app. (Safari draws its own glass bar below the page; the strip it leaves is filled with the tab color above.) */
  +'@media (orientation:portrait){#workshop.mobile-flow #workflow{padding-bottom:max(4px,calc(env(safe-area-inset-bottom) - 20px))}}'
  +'@media (display-mode:standalone),(display-mode:fullscreen){#workshop.mobile-flow #workflow{padding-bottom:max(6px,env(safe-area-inset-bottom))}}';
  document.head.append(style);}
const PAINT_ICON='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">'
  +'<rect x="7" y="8" width="9" height="13" rx="2"/><path d="M9 8V5.5h5V8M13 3.5h3M18 4.5l2-1M18 7l2.2.4"/></svg>';
function wireCameraMenu(opened){
  const rig=opened.cameraRig;if(!rig?.addMenuItem)return;
  if(!document.getElementById('cameraMenuStyle')){const style=document.createElement('style');style.id='cameraMenuStyle';style.textContent=CAMERA_MENU_STYLE;document.head.append(style);}
  const paint=document.createElement('button');
  paint.type='button';paint.id='menuPaintArea';paint.className='rig-menu-item';paint.dataset.rigOwned='';
  paint.innerHTML=PAINT_ICON+'<span>Paint area</span>';
  paint.querySelector('svg').style.cssText='width:16px;height:16px;flex:none';
  paint.onclick=()=>{
    if (!IS_PAINT) { switchSite('paint', ''); return; }
    const chip=document.querySelector('#paintArea .paint-chip');if(chip)chip.click();else $('paintPending')?.click();
  };
  rig.menuElement.addEventListener('rigmenuopen',()=>{
    const holder=$('paintArea'),pending=$('paintPending');
    paint.hidden=IS_HOME || IS_PAINT && (holder?holder.hidden:!pending);
    paint.querySelector('span').textContent=holder?'Paint area':pending?.textContent||'Paint area';
  });
  rig.addMenuItem(paint,{order:20});
  // Anthony's safety switch: only for a login the server marks safety:true, first in the Menu, ON by default.
  controlReady.then(()=>{const safety=safetyMenuItem();if(safety&&!rig.menuElement?.contains(safety))rig.addMenuItem(safety,{order:5});}).catch(()=>{});
}
// The part of the 3D view covered by the Move / Height / Recenter / Look row (19 Dec 2026 framing fix): the shop's
// whole-shop view is fitted above it.
function viewInsets(){
  const view=$('scene').getBoundingClientRect(),row=$('controls');
  const top=state.screen==='shop'?55:state.screen==='printers'?34:0;
  if(row.hidden||!view.height)return {top,bottom:state.screen==='shop'?60:0};
  const box=row.getBoundingClientRect();
  if(!box.height||box.top>=view.bottom||box.bottom<=view.top)return {top:0,bottom:0};
  return {top,bottom:Math.max(0,view.bottom-box.top)};
}
async function sceneAction(callback,{parts=false}={}){
  const request=++sceneRequest,opened=await ensureShop();
  if(!opened||request!==sceneRequest)return;
  if(parts&&!opened.kit){
    $('startup').textContent='Opening the Graboid model…';
    $('startup').hidden=false;
    app.dataset.partsLoading='true';
    try{await opened.readyForParts();}
    catch(error){
      $('startup').textContent='Could not open the Graboid model. Tap to retry.';
      console.error(error);return;
    }finally{delete app.dataset.partsLoading;}
    if(request!==sceneRequest)return;
    $('startup').hidden=true;
  }
  callback(opened);
}

$('recent').textContent='Recenter';

function highlight(glyph,message){
  const cue=$('motionCue');
  cue.hidden=!glyph;
  cue.innerHTML=glyph?tag(glyph,message):'';
}
function action(key,label,art='',extra=''){
  return button(key,art+text(label),'class="mobile-action" '+extra);
}
function statusFor(run){
  return sampleStatus({
    packed:run.packed, quantity:run.units.length, stage:run.order.stage,
    assembled:run.assembled, packingStarted:run.units.some(item=>item.checked.size>0)
  });
}
function orderTickets(){
  return orders.map(order=>{
    const run=state.demo?.job.order.id===order.id?state.demo.job:jobs.get(order.id);
    return {id:order.id,title:run.units[0].product.name,quantity:run.units.length,status:statusFor(run)};
  });
}
function orderPanel(){
  if(!state.chosen){
    const practiceOpen=showPractice??(liveOrders?.state()!=='live');
    // Compact Orders layout (21 Dec 2026, Claude orders-labels): short labels; orders-live.mjs puts these two in one row with Refresh.
    return '<div id="liveOrdersSlot"></div>'+guideButton({all:true,label:'Assemble'}).replace('<button ','<button data-orders-tool title="How to put products together" ')+
      button('practiceOrders',text('Practice pack'),'class="mobile-secondary" data-orders-tool title="Practice packing (simulation)" aria-expanded="'+practiceOpen+'"')+
      '<div class="tv-print-summary" data-orders-extra aria-label="Simulated print status" hidden>'+
      [...laneByPrinter.values()].map(({printerId,printerName})=>'<span><strong>'+printerName+
        '</strong><small data-tv-print="'+printerId+'"></small></span>').join('')+'</div>'+
      (practiceOpen?'<div class="mobile-orders" data-orders-extra aria-label="Sample orders">'+orderTickets().map(({id,title,quantity,status})=>{
        const item=jobs.get(id).units[0].product,qtyId='order-quantity-'+id;
        return '<div class="order-line">'+button('order:'+id,picture(item.image,item.art,item.photo)+
          '<div><strong>'+title+'</strong><small>#'+id+' · '+status+'</small></div>'+
          '<span id="'+qtyId+'" class="order-quantity" data-quantity="'+quantity+'"><span>Qty</span><strong>×'+quantity+'</strong></span>',
          'class="mobile-order '+(item===products.magnet?'magnet-order':'')+
          '" aria-label="Open order '+id+' '+title+'" aria-describedby="'+qtyId+'"')+
          guideButton({title,from:'Order #'+id+(item.finish?' · '+item.finish:'')+' · ×'+quantity,label:'How to put this together'}).replace('class="guide-entry"','class="guide-entry guide-side"')+'</div>';
      }).join('')+'</div>':'');
  }
  const run=job(),item=product();
  const back=button('ordersList',tag('back','All orders'),'class="tv-back"');
  const header='<div class="selected-order">'+picture(item.image,item.art,item.photo)+'<div><strong>'+item.name+'</strong>'+
    '<small>#'+state.orderId+' · '+item.finish+' · '+statusFor(run)+'</small></div>'+
    '<span class="order-quantity" data-quantity="'+run.units.length+'"><span>Qty</span><strong>×'+run.units.length+'</strong></span></div>';
  if(packed())return back+header+action('reset','Run order again',icon('tick'));
  return back+header+'<div class="mobile-two-actions">'+
    (item.kit?action('open:kit','Parts & Assembly',icon('assembly')):
      guideButton({title:item.name,from:'Order #'+state.orderId+' · '+item.finish+' · ×'+run.units.length,label:'How to put this together'})
        .replace('class="guide-entry"','class="guide-entry guide-action"'))+
    action('open:packing','Packing',icon('packing'))+'</div>';
}
function kitPanel(){
  const item=product();
  if(!item.kit)return '<div class="packing-unit"><strong>'+item.name+'</strong><span>#'+state.orderId+'</span></div>'+
    action('open:packing','Pack order',icon('packing'));
  const tiles=parts.map(({id,image})=>button('locate:'+id,picture(image)+text(id)+
    (job().picked.has(id)?'<span class="badge">'+icon('tick')+'</span>':''),
    'class="object-card" aria-pressed="'+(state.part===id)+'"')).join('');
  const part=parts.find(({id})=>id===state.part);
  const picked=part&&job().picked.has(part.id);
  const location=part?'<div class="mobile-location">'+tag('map',part.location)+
    button('confirmPart',tag(picked?'tick':'plus','Got it'),'aria-pressed="'+picked+'"')+'</div>':'';
  const assembling=state.motion?.kind==='assembly';
  const label=assembling?(state.motion.pausedAt!==undefined?'Resume assembly':'Pause assembly'):
    job().assembled?'Replay assembly':'Show assembly';
  const cutting=state.motion?.tutorial;
  const show=cutting?'':action('assembly',label,picture('assembled-model',true));
  const feltLabel=cutting?(state.motion.pausedAt===undefined?'Pause felt tutorial':'Resume felt tutorial'):'Cut felt by hand';
  return '<div class="part-row">'+tiles+'</div>'+location+
    '<div class="mobile-two-actions">'+show+button('open:packing',tag('packing','Go to packing'),'class="mobile-secondary"')+'</div>'+
    button('feltTutorial', tag('plug',feltLabel), 'class="mobile-secondary"')+
    guideButton({title:item.name,from:'Order #'+state.orderId+' · '+item.finish+' · ×'+job().units.length,label:'Step by step for this product'})
      .replace('class="guide-entry"','class="guide-entry guide-all guide-slim"');
}
function packingPanel(){
  const current=unit(),run=job(),shown=Boolean(state.motion),next=nextCheck();
  const strip=packing.map((step,index)=>{
    const checked=current.checked.has(step.phase);
    return button('packingTile:'+index,picture(step.picture,step.phase==='label')+text(step.tile)+
      (checked?'<span class="badge">'+icon('tick')+'</span>':''),
      'class="object-card pack-step" data-pack-phase="'+step.phase+'" data-active="'+(!packed()&&index===next)+
      '" data-preview="'+(state.packPreview===index)+'" aria-label="Packing step: '+step.tile+'" aria-pressed="'+checked+'"'+
      (shown||packed()?' disabled':''));
  }).join('');
  const title=packed()?'Order packed':current.product.name+' · Item '+(run.packed+1)+' of '+run.units.length;
  const count='<div class="packed-count"><strong>'+run.packed+' / '+run.units.length+'</strong><small>packed</small></div>';
  const complete=packed()?action('open:orders','Back to orders',icon('tick')):
    action('markPacked',run.packed===run.units.length-1?'Complete order':'Mark item '+(run.packed+1)+' packed',icon('tick'));
  const already=!packed()&&!current.checked.has('stickers')&&next===2?
    button('stickersPresent',text('Already on bag'),'class="mobile-secondary" '+(shown?'disabled':'')):'';
  return '<div class="packing-unit"><strong>'+title+'</strong><span>#'+state.orderId+'</span></div>'+
    '<div class="mobile-packing-strip" role="group" aria-label="Packing steps">'+strip+'</div>'+
    '<div class="mobile-pack-actions">'+count+already+complete+'</div>';
}
// Keep each machine's virtual controls, input values and camera settings together.
const sessions=new Map();
let currentSession=null,virtualControl;
function refreshOrcaReport(report){
  if(state.screen==='titan'&&virtualControl)virtualControl.reportLive(report?.twin_live?report:null);
}
function bindPrinter(id){
  if(currentSession?.id===id)return;
  const rig=$('orcaRig');
  if(currentSession)Object.assign(currentSession,{nodes:[...rig.childNodes],angle:state.cameraAngle,inspect:state.cameraInspect,on:orcaCameraOn});
  let session=sessions.get(id);
  const machine=machines.find(m=>m.id===id);
  if(!session){
    orcaSetup($);
    rig.querySelector('.orca-ams').hidden=!machine.ams;
    session={id,angle:'oblique',inspect:false,on:true,scroll:0,camera:makeCamera(id),control:createOrcaControls({
      $,printer:()=>shop?.printers.get(id),
      isLive:()=>HAS_LIVE_CONTROLS && printerMode()==='real',
      send:payload=>{if(allowControl()) window.__b19Screens?.command(id,payload);},
      inUse:(phase=printPhase(state.prints.get(id)))=>['loading','printing','paused'].includes(phase)||state.cameraInspect,
      announce:message=>{ $('orcaLocalStatus').textContent=message; }
    })};
    if (HAS_LIVE_CONTROLS) bus.subscribe(topic.report(id), message=>{
      if (currentSession?.id===id && printerMode()==='real') refreshOrcaReport(message.value);
    }, {replay:false});
    sessions.set(id,session);
  }else rig.replaceChildren(...session.nodes);
  currentSession=session;
  virtualControl=session.control;titanCamera=session.camera;
  const device=bus.get(topic.report(id));
  virtualControl.reportLive(device?.twin_live ? device : null);
  state.cameraAngle=session.angle==='orbit'?'oblique':session.angle;state.cameraInspect=session.angle==='orbit'?false:session.inspect;orcaCameraOn=session.on;
  const giga=machine.model==='Giga';
  $('printerModes').dataset.maker=giga?'elegoo':'bambu';
  const asset=(printerMarks.has(id)?'mark-':'device-')+id;
  const mark=IS_HOME?ROOM.pictureURL(id):staticURL(new URL('./thumbs/'+asset+'.webp',import.meta.url)); // HOME SIGN-IN
  $('orcaPrinterMark').innerHTML='<img alt="" src="'+mark.href+'" class="mark-'+id+'">';
  $('machineName').innerHTML=machine.name+' <small>'+machine.model+(machine.placement==='temporary'?' · in shop, placement unknown':'')+'</small>';
}
const printName=lane=>lane.title+(lane.count?' ×'+lane.count:'');
const selectedLane=id=>{
  const options=plateModule.jobsForPrinter(id);
  return options.find(lane=>lane.key===selectedPrintJobs.get(id))??options[0];
};
function printMeter(run,id){
  return '<div class="print-readout"><progress data-print-meter="'+id+'" max="1" value="'+
    laneState(run).progress+'" aria-label="Print progress"></progress><span data-print-detail="'+id+'">'+
    printDetail(run)+'</span></div>';
}
function printDetail(run){
  const {progress,layer,totalLayers}=laneState(run);
  if(!totalLayers)return '0% · Layer —';
  return Math.floor(progress*100)+'% · Layer '+layer+' / '+totalLayers;
}
function printControls(run,id,{all='',scoped=false}={}){
  const phase=printPhase(run);
  const label={ready:'Start simulation',loading:'Loading…',printing:'Pause',
    paused:'Resume',cancelled:scoped?'Replay':'Start again',complete:'Replay',error:'Retry'}[phase];
  const suffix=scoped?':'+id:'';
  const watch=watchNoteHtml();if(watch)return watch;
  const stop=['loading','printing','paused'].includes(phase)
    ?button('cancelPrint'+suffix,tag('stop','Stop'),'class="mobile-secondary console-stop" aria-label="Stop simulated print"'):'';
  return '<div class="print-actions">'+action('print'+suffix,label,icon(phase==='printing'?'pause':'play'),
    phase==='loading'?'aria-disabled="true"':'')+stop+all+'</div>';
}
function printHeading(lane,run){
  const phase=printPhase(run);
  return '<div class="console-job-title"><strong>'+lane.printerName+' <small>'+lane.model+'</small></strong>'+
    '<span class="console-status" data-phase="'+phase+'"><span class="phase-dot" aria-hidden="true"></span>'+printLabels[phase]+'</span></div>';
}
function printersPanel(){
  const nav='';
  if(!plateModule)return nav+'<div class="packing-unit" role="status">Opening printer view…</div>';
  const lane=state.printer?selectedLane(state.printer):null;
  const replay=state.prints.get(state.printer);
  if(state.demo?.phase==='printing'){
    const shown=replay?.lane??lane;
    const caption=shown?printName(shown)+(replay.phase==='complete'?' finished':' printing'):'All three plates printing';
    return '<div class="mobile-action demo-stage">'+tag(replay?.phase==='complete'?'tick':'play',caption)+'</div>'+
      (shown?printMeter(replay,replay.id):'');
  }
  const real = HAS_LIVE_CONTROLS && printerMode()==='real';
  const tiles=siteTabs()+'<div class="console-printers" role="group" aria-label="All eight printers">'+
    (IS_HOME?machines.map(m=>m.id):app.dataset.layout==='c' ? ['vampire','werewolf','bones','hawk','titan-1','titan-2','titan-4','godzilla-2']
      : ['vampire','titan-1','werewolf','titan-2','bones','hawk','titan-4','godzilla-2']).map(id=>{
    const item=selectedLane(id);
    const {phase,progress}=laneState(state.prints.get(item.printerId));
    const shortStatus=phase==='ready'?item.model+' · Ready':phase==='complete'?'Complete':phase==='error'?'Unavailable':printLabels[phase];
    const reading = real ? '<span class="lane-state">'+item.model+'</span>'+doorRealLine(id)
      : '<span class="lane-state"><span class="phase-dot" aria-hidden="true"></span>'+shortStatus+
        ' <span data-lane-percent="'+item.printerId+'">'+Math.floor(progress*100)+'%</span></span>'+
        '<progress aria-hidden="true" tabindex="-1" data-lane-meter="'+item.printerId+'" max="1" value="'+progress+'"></progress>';
    return button('printer:'+item.printerId,printerImage(id)+
      '<span class="lane-name"><strong>'+item.printerName+'</strong><small>'+item.model+'</small></span>'+reading,
      'class="console-printer" data-phase="'+(real?'live':phase)+'" aria-pressed="'+(item.printerId===state.printer)+'"');
  }).join('')+'</div>'+(IS_HOME?'':doorStripHtml(undefined,{homePrinters:!HOME_ALLOWED})); // HOME SIGN-IN: home printers are on the Home tab
  const runs=plateModule.mobilePrintLanes.map(item=>state.prints.get(item.printerId));
  const allComplete=runs.every(run=>run?.phase==='complete');
  const allBusy=runs.every(run=>['loading','printing','complete'].includes(printPhase(run)))&&!allComplete;
  const all=button('startAll',tag('play',allComplete?'Replay 3 jobs':'Start 3 jobs'),
    'class="mobile-secondary console-start-all" '+(batchStarting||allBusy?'disabled':''));
  if(!lane){
    const active=runs.filter(run=>run?.phase==='printing').length;
    if(IS_HOME)return tiles+'<div class="console-summary"><div><strong>'+machines.length+' printers</strong><small>'+HOME_TEXT.summary+'</small></div></div>';
    if(real)return tiles+'<div class="console-summary"><div><strong>'+machines.length+' printers</strong></div></div>';
    return tiles+'<div class="console-summary"><div><strong>8 printers</strong><small>'+
      (active?active+' of 3 batch jobs running':'3 batch jobs')+'</small></div>'+all+'</div>';
  }
  const phase=printPhase(replay),busy=['loading','printing','paused'].includes(phase);
  const jobs=plateModule.jobsForPrinter(state.printer);
  const select='<label class="saved-print">Replay job<select id="savedJob"'+(busy?' disabled':'')+'>'+
    jobs.map(item=>'<option value="'+item.key+'"'+(item.key===lane.key?' selected':'')+'>'+printName(item)+'</option>').join('')+
    '</select></label>';
  const minutes=lane.seconds?Math.round(lane.seconds/60):0;
  const detail=minutes?'<span>Slicer estimate</span><span>'+Math.floor(minutes/60)+' h '+minutes%60+' m · '+lane.grams+' g</span>':'';
  const estimate=detail?'<div class="console-estimate" title="'+lane.profileNote+'">'+detail+'</div>':
    '<small class="print-profile">'+lane.profileNote+'</small>';
  return '<section class="console-job" aria-label="Selected print job">'+printHeading(lane,replay)+select+
    printMeter(replay,lane.printerId)+estimate+printControls(replay,lane.printerId)+'</section>';
}
function camerasPanel(){
  const title='';
  if(!plateModule)return title+'<div class="orca-task" role="status">Opening simulation…</div>';
  const id=state.printer,run=state.prints.get(id),lane=run?.lane??selectedLane(id);
  const phase=printPhase(run),active=phase==='printing'||phase==='paused';
  const label=phase==='printing'?'Pause':phase==='paused'?'Resume':phase==='loading'?'Loading…':
    phase==='complete'||phase==='cancelled'?'Replay':phase==='error'?'Retry':'Start simulation';
  const asset=phase==='printing'?'print_control_pause':'print_control_resume';
  const main=button('print:'+id,orcaIcon(asset)+(active?'':text(label)),
    'class="orca-task-action '+(active?'':'orca-pill')+'" aria-label="'+label+'" title="'+label+'" '+(phase==='loading'?'disabled':''));
  const stop=button('cancelPrint:'+id,orcaIcon('print_control_stop'),
    'class="orca-task-action" aria-label="Stop" title="Stop" '+(active||phase==='loading'?'':'disabled'));
  const inspect=phase==='complete'&&lane.model!=='Giga'?button('cameraInspect',text(state.cameraInspect?'Camera view':'Inspect plate'),
    'class="orca-pill" aria-pressed="'+state.cameraInspect+'"'):'';
  const art='<img src="'+staticURL(new URL('./thumbs/'+lane.key+'.png',import.meta.url)).href+'" alt="">';
  const progress=Math.floor(laneState(run).progress*100);
  return title+'<section class="orca-task" aria-label="'+lane.printerName+' saved replay">'+
    '<div class="orca-thumbnail">'+art+'</div><div class="orca-task-data">'+
    '<div class="orca-task-name">Simulation · '+printName(lane)+'</div>'+
    '<div class="orca-task-values"><strong><span data-lane-percent="'+id+'">'+progress+'</span><small>%</small></strong>'+
    '<span data-print-detail="'+id+'">'+orcaLayer(run)+'</span>'+
    '<span data-orca-time>'+orcaTime(run,lane)+'</span></div>'+
    '<progress aria-label="Simulated print progress" data-print-meter="'+id+'" max="1" value="'+laneState(run).progress+'"></progress>'+
    '<div class="orca-task-phase" data-orca-phase="'+phase+'">'+printLabels[phase]+'</div></div>'+
    '<div class="orca-task-buttons">'+main+stop+inspect+'</div></section>';
}
function orcaLayer(run){
  const {layer,totalLayers}=laneState(run);
  return totalLayers?'Layer: '+layer+'/'+totalLayers:'Layer: N/A';
}
function orcaTime(run,lane){
  if(!lane.seconds)return '';
  return '~'+Math.max(0,Math.ceil(lane.seconds*(1-laneState(run).progress)/60))+'m';
}
const pair=createCameraPair(app,()=>openScreen('bulb'));
const camSwitch=mountCameraSwitch(app);
const door=doorLink();
let doorFirst=true;   // the first call comes during start-up, before render() can run
door?.subscribe(()=>{if(doorFirst){doorFirst=false;return;}if(state.screen==='printers'&&!state.printer&&!state.demo)render();});
const panels={cameras:()=>'',bulb:()=>'',live:()=>'',shop:()=>'',orders:orderPanel,kit:kitPanel,packing:packingPanel,printers:printersPanel,titan:camerasPanel};
// "See it in 3D" on the Graboid opens the existing Parts & Assembly kit: the open order's own kit, else practice S102
// (the Graboid is the only 3D kit).
const assemblyGuide=mountAssemblyGuide(app,{show3D:()=>{if(!product().kit){openScreen('orders');selectOrder('S102');}openScreen('kit');}});
$('workflow').innerHTML=screens.map(([id,label,glyph])=>button('open:'+id,tag(glyph,label),'class="tab"')).join('');
mountBedAlerts(door, $('workflow'), name=>{
  if(deviceMode==='camera'&&machines.some(machine=>machine.id===twinId(name)))selectPrinter(name,door,'camera');
  else openPrinterLive(name);
}, $('printerModes'));
mountOrcaSlice(app, {openOrcaLogin: openOrcaDesktop});
mountSiteSwitch(); // HOME FARM: Shop | Home at the top (practice and Gabe's editions only)
mountExitX(app);
// Bottom tabs show real color pictures (images/tab-*.webp, one matched set) in place of the line icons. Anthony, 20 Dec 2026
// (summary): no cheap generic designs; Orders = the mailer bag with its label and fragile stickers, Printers = the actual
// printers, Cameras = a camera that looks like an actual camera, Workshop = the shop. A picture that can't load shows the old icon.
for(const tab of $('workflow').children){const id=tab.dataset.action.slice(5),glyph=screens.find(([key])=>key===id)?.[2],line=tab.querySelector('svg');
  line?.insertAdjacentHTML('afterend','<span class="tab-pic"><img alt="" draggable="false" data-glyph="'+glyph+'" src="'+
    staticURL(new URL('./images/tab-'+id+'.webp',import.meta.url))+'"></span>');line?.remove();}
$('workflow').addEventListener('error',({target})=>{if(target.dataset?.glyph)target.parentNode.outerHTML=icon(target.dataset.glyph);},true);

function reflectMode(mode){
  state.viewMode=mode;
  $('shopGuide').textContent=mode==='walk'?'Drag to look · Move stick to walk':'Drag to orbit · Pinch to zoom'; // camera v2
  for(const control of $('navMode').children){
    control.setAttribute('aria-pressed',String(control.dataset.action==='mode:'+mode));
    control.disabled=Boolean(state.demo);
  }
}
function setCameraMode(mode){
  if(mode!=='orbit'&&mode!=='walk')return;
  reflectMode(mode);
  if(shop)shop.setMode(mode);
  else void sceneAction(scene=>scene.setMode(mode));
}
controlReady.then(()=>{if(document.documentElement.dataset.control)try{render();}catch(error){console.warn('control re-render',error);}});
// The printer mode or the safety switch changed: the selector, the notes and the Real badges follow (Gabe's copy only).
if(HAS_LIVE_CONTROLS)controlReady.then(()=>onGateChange(()=>{try{render();}catch(error){console.warn('gate re-render',error);}}));
function render(){
  app.dataset.screen=state.screen;
  if(deviceMode)app.dataset.device=deviceMode;else delete app.dataset.device;
  $('printerModes').hidden=!deviceMode;
  for(const tab of $('printerModes').querySelectorAll('[data-action^="device:"]')){
    tab.setAttribute('aria-pressed',String(tab.dataset.action==='device:'+deviceMode));
  }
  const returnTab=screens.find(([id])=>id===deviceReturn?.screen)?.[1];
  $('deviceExit').setAttribute('aria-label',returnTab?'Back to '+returnTab:'Close printer');
  app.toggleAttribute('data-fleet',state.screen==='printers'&&!state.printer&&!state.demo);
  pair.show(state.screen==='cameras');
  camSwitch.show(state.screen==='cameras');
  door?.need('printers',state.screen==='printers');
  app.dataset.inspection=String(Boolean(state.inspection));
  const demo=state.demo,locked=Boolean(demo);
  reflectMode(state.viewMode);
  if(demo)app.dataset.demo=demo.phase;
  else delete app.dataset.demo;
  app.dataset.mode=state.viewMode;
  const live=state.screen==='live';
  const orca=state.screen==='titan'&&!locked;
  const cameraPage=['cameras','bulb'].includes(state.screen);
  const inDevice=live||state.screen==='printers'||state.screen==='titan';
  app.classList.toggle('orca-device',orca);
  app.dataset.orcaCamera=orcaCameraOn?'on':'off';
  for(const id of ['orcaWindowTitle','orcaToolbar','orcaRail','orcaCameraHeader','orcaCameraStrip','orcaRig'])$(id).hidden=!orca;
  $('orcaCameraTools').querySelectorAll('[data-action]').forEach(control=>{
    control.setAttribute('aria-pressed',String(control.dataset.action==='cameraAngle:'+state.cameraAngle&&!state.cameraInspect));
  });
  $('orcaPlayCamera').setAttribute('aria-pressed',String(orcaCameraOn));
  if(orca){
    virtualControl.refresh(printPhase(state.prints.get(state.printer)));
    refreshOrcaReport(bus.get(topic.report(state.printer)));
  }
  const modes=$('titanMode');
  modes.hidden=IS_HOME||locked||!inDevice||Boolean(deviceMode); // HOME FARM: Titan-2 live status is a shop printer
  // Gabe's copy: Simulation | Real printers | Titan-2 live status; the yellow REAL bar and the Real badges follow the same mode.
  const realBtn=modes.querySelector('[data-action="titanMode:real"]');if(realBtn)realBtn.hidden=!HAS_LIVE_CONTROLS;
  const pressed=live?':live':HAS_LIVE_CONTROLS&&printerMode()==='real'?':real':':simulation';
  for(const control of modes.children){
    control.setAttribute('aria-pressed',String(control.dataset.action.endsWith(pressed)));
  }
  $('titanLive').hidden=!live;
  $('viewport').setAttribute('aria-label',live?'Titan-2 status':'Build 07 dollhouse');
  $('navMode').hidden=true; // camera v2 (20 Dec 2026): Walk / Orbit sit with the camera controls at the bottom of the 3D view
  $('openTvRemote').hidden=locked||!['shop','orders'].includes(state.screen);
  $('shopGuide').hidden=guideDismissed||!shop||locked||state.screen!=='shop';
  const printerStamp=$('printerStamp');
  printerStamp.hidden=true;
  printerStamp.textContent=state.printer?(laneByPrinter.get(state.printer)?.printerName??'Printer')+' · Plate view':'Shop · Printer overview';
  for(const tab of $('workflow').children){
    tab.setAttribute('aria-current',String(tab.dataset.action==='open:'+(live||orca?'printers':cameraPage?'cameras':state.screen)||
      tab.dataset.action==='open:orders'&&['kit','packing'].includes(state.screen)));
    tab.disabled=locked;
  }
  const dock=$('dock');
  const focused=inDevice&&dock.contains(document.activeElement)?document.activeElement:null;
  const focusAction=focused?.dataset.action;
  dock.hidden=['touch','camera'].includes(deviceMode)||state.screen==='shop'||live||cameraPage;
  dock.innerHTML=dock.hidden?'':panels[state.screen]();
  if(!dock.hidden&&(state.screen==='printers'||state.screen==='cameras')){const w=watchNoteHtml();if(w&&!dock.querySelector('.watch-only-note'))dock.insertAdjacentHTML('afterbegin',w);}
  if(!dock.hidden&&state.screen==='printers'){const m=modeNoteHtml();if(m&&!dock.querySelector('.mode-note'))dock.insertAdjacentHTML('afterbegin',m);}
  const liveSlot=dock.querySelector('#liveOrdersSlot');
  if(liveSlot){
    if(!liveOrders){
      liveOrders=mountLiveOrders(null);
      liveOrders.el.addEventListener('liveorders',()=>{const s=liveOrders.state();if(s!==lastLive){lastLive=s;if(state.screen==='orders'&&!state.chosen)render();}});
    }
    liveOrders.attach(liveSlot);
    // Compact Orders layout (21 Dec 2026): Assemble + Practice pack join Refresh in one row; the practice list joins the live list's scroll.
    liveOrders.tools?.(dock.querySelectorAll(':scope>[data-orders-tool]'));liveOrders.extra?.(dock.querySelectorAll(':scope>[data-orders-extra]'));
  }
  if(focusAction){
    const replacement=[...dock.querySelectorAll('[data-action]')].find(node=>node.dataset.action===focusAction);
    const stopFallback=focusAction.startsWith('cancelPrint')?dock.querySelector('[data-action^="print"]'):null;
    (replacement??stopFallback)?.focus({preventScroll:true});
  }else if(focused?.id==='savedJob'){
    $('savedJob')?.focus({preventScroll:true});
  }
  updatePrintDisplay();
  paintOrderBoard();
  $('controls').hidden=locked||!shop||Boolean(state.inspection)||inDevice||cameraPage;
  $('spreadControl').hidden=state.inspection!=='exploded'||Boolean(state.motion);
  const options=$('inspectionTools');
  options.hidden=locked||!state.inspection;
  options.innerHTML=!locked&&state.inspection?button('home',tag('center','Back to shop'))+
    (state.motion?.kind==='assembly'?'':button('toggleModel',
      tag('stack',state.inspection==='exploded'?'Assembled':'Exploded'))):'';
}
function updatePrintDisplay(){
  const rows=[...laneByPrinter.keys()].map(printerId=>{
    const {phase,progress}=laneState(state.prints.get(printerId));
    return {printerId,phase,percent:Math.floor(progress*100)};
  });
  const signature=JSON.stringify(rows);
  if(signature===displaySignature)return false;
  displaySignature=signature;
  localPrintRows=rows;
  if(!state.demo)printDisplay.publish(rows);
  return true;
}
function paintOrderBoard(){
  tvRemote.paint();
  if(!shop)return;
  const remote=printDisplay.rows();
  const rows=localPrintRows.some(({phase})=>phase!=='ready')?localPrintRows:remote;
  const readout=[...laneByPrinter.values()].flatMap(({printerId,printerName})=>{
    const status=rows.find(row=>row.printerId===printerId);
    return status?[{printerId,printerName,status:displayPrintStatus(status)}]:[];
  });
  shop.setOrderBoard(orderTickets(),readout,tvRemote.display());
  const summary=$('dock').querySelector('.tv-print-summary');
  if(!summary)return;
  summary.hidden=!readout.length;
  for(const {printerId,status} of readout){
    const cell=summary.querySelector('[data-tv-print="'+printerId+'"]');
    if(cell&&cell.textContent!==status)cell.textContent=status;
  }
}
function syncPacking(){
  const current=unit(),stock=shop.assets.get('stock-spine-and-base');
  if(stock)stock.owner.visible=false;
  if(current.pose!=='none'){
    const pose=shop.packing.setStep(current.pose,1,packingLayout,{stickersPresent:current.stickersPresent,includeInsert:false});
    if(current.pose==='wrap'&&current.product.kit&&shop.kit)shop.placeWrapped(pose);
  }
  const next=nextCheck();
  shop.shotPacking(packed()?'seal':packing[Math.max(0,next)].view);
}
function clearScene(){
  closeFitPractice();
  sceneRequest++;
  $('startup').hidden=true;
  state.part=null;state.inspection=null;state.motion=null;state.packPreview=null;
  highlight(null);
  if(!shop)return;
  shop.endBenchAssembly();
  shop.setInspection(false);
  if(shop.kit)shop.kit.group.visible=false;
  const stock=shop.assets.get('stock-spine-and-base');
  if(stock)stock.owner.visible=true;
  shop.packing.setStep('none',0,packingLayout);
}
function openScreen(screen){
  if(deviceMode==='orca')currentSession.scroll=app.scrollTop;
  if(shop?.screenFocused())window.__b19Screens?.leave();
  closePrinterLive();
  deviceMode=deviceReturn=null;
  state.printer=screen==='live'?'titan-2':null;
  if(screen===state.screen){
    if(screen==='printers'){render();$('dock').scrollTop=0;void sceneAction(scene=>scene.focusPrintGroup(true));}
    if(screen==='orders'&&state.chosen)ordersList();
    return;
  }
  if((screen==='kit'||screen==='packing')&&!state.chosen){ordersList();return;}

  const returningFromLive=state.screen==='live';
  if(returningFromLive)titanStatus.close();
  clearScene();
  shop?.clearSelection?.(); // 19 Dec 2026: changing screens never leaves an object selected behind
  state.screen=screen;
  render();
  app.scrollTop=0;$('dock').scrollTop=0;
  if(screen==='cameras'){sceneRequest++;return;}
  if(screen==='bulb'){void sceneAction(scene=>{scene.setMode('orbit');scene.clearFocus()});return;}
  if(screen==='live'){
    titanStatus.open();return;
  }
  if(screen==='shop'){
    void sceneAction(scene=>{scene.setMode('orbit');scene.home(true)});return;
  }
  // 19 Dec 2026 fix (Anthony: the shop was cut off on the Orders tab): every tab opens on the whole shop, fitted and
  // centered in the 3D view above the tab's panel. Tapping the TV, a printer or anything else still flies to it, and the
  // TV remote still shows the TV big (connectShop below).
  if(screen==='orders'){
    void sceneAction(scene=>{scene.setMode('orbit');scene.home(true)});return;
  }
  if(screen==='kit'){
    note('open-kit');
    void sceneAction(scene=>scene.focusFixture('white-gallery-workbench'),{parts:product().kit});return;
  }
  if(screen==='packing'){
    note('open-packing');
    void sceneAction(syncPacking,{parts:unit().pose==='wrap'&&product().kit});return;
  }
  if(screen==='printers'){
    void sceneAction(scene=>{scene.setMode('orbit');if(state.printer)scene.focusFixture(state.printer);else scene.focusPrintGroup(true);render();});
  }
}
function selectOrder(id){
  if(!jobs.has(id))return;
  clearScene();
  state.orderId=id;state.chosen=true;state.completionAt=0;
  note('order-selected');render();
}
function ordersList(){
  clearScene();
  state.chosen=false;state.screen='orders';shop?.focusFixture('workflow-tv');render();
}
function home(){
  clearScene();
  if(shop?.recenter)shop.recenter();
  else shop?.home();
  render();
}
function locate(id){
  if(!parts.some(part=>part.id===id))return;
  clearScene();
  void sceneAction(scene=>{
    state.part=id;scene.focusPart(id);note('locate-part',id);render();
  },{parts:true});
}
function confirmPart(){
  const id=state.part;
  if(!id)return;
  const picks=job().picked,wasPicked=picks.has(id);
  if(wasPicked)picks.delete(id);
  else picks.add(id);
  note(wasPicked?'part-unchecked':'part-in-hand',id);render();
}
function viewModel(mode){
  state.inspection=mode;state.part=null;
  if(mode==='exploded')$('spread').value=1;
  shop.inspectKit(mode);render();
}
function playAssembly(){
  if(!shop?.kit){void sceneAction(playAssembly,{parts:true});return;}
  const current=state.motion;
  if(current?.kind==='assembly'){
    if(current.pausedAt===undefined)current.pausedAt=performance.now();
    else{current.start+=performance.now()-current.pausedAt;delete current.pausedAt;}
    render();return;
  }
  beginAssembly();
}
function feltTutorial(){
  if (state.motion?.tutorial) { playAssembly(); return; }
  if (!shop?.kit) { void sceneAction(feltTutorial,{parts:true}); return; }
  beginAssembly(1, true);
}
function beginAssembly(rate=1,tutorial=false){
  state.part=null;state.inspection='bench';
  shop.beginBenchAssembly(unit().ordinal,{batch:Boolean(state.demo),handCut:tutorial});
  state.motion={kind:'assembly',index:0,start:performance.now(),rate,tutorial,steps:tutorial?feltGuide:state.demo?captureAssembly:assembly};
  note('assembly-start');
  beginAssemblyPhase(0);
  render();
}
function beginAssemblyPhase(index){
  const [phase,label,glyph]=state.motion.steps[index];
  shop.setBenchAssembly(phase,0);
  const batchLabel=state.demo&&{
    'lay-backing':'Six backings upside down · keys up',
    trim:'Trace one backing with the key facing up'
  }[phase];
  highlight(glyph,batchLabel||label);
  note('assembly-'+phase+'-start');
}
function advanceAssembly(now,motion){
  if(motion.pausedAt!==undefined)return;
  if(motion.index<motion.steps.length){
    const [type,,,duration]=motion.steps[motion.index];
    const p=Math.min(1,(now-motion.start)*motion.rate/duration);
    shop.setBenchAssembly(type,p);
    if(p<1)return;
    note('assembly-'+type);
    motion.index++;
    if(motion.index<motion.steps.length){
      motion.start=now;beginAssemblyPhase(motion.index);
    }
    return;
  }
  if (motion.tutorial) {
    state.motion=null;highlight(null);
    shop.endBenchAssembly();state.inspection=null;
    note('felt-tutorial-complete');render();return;
  }
  job().assembled=true;state.motion=null;highlight(null);saveJobs();
  note('assembly-demo-complete');
  if(state.demo){
    state.inspection=null;
    render();
  }else{
    shop.endBenchAssembly();viewModel('assembled');
  }
}
function packingTile(value){
  const index=Number(value),step=packing[index],current=unit();
  if(state.screen!=='packing'||state.motion||packed()||!step)return;
  if(current.checked.has(step.phase)){
    current.checked.delete(step.phase);note('packing-step-unchecked',step.phase);
    saveJobs();state.packPreview=index;void sceneAction(scene=>scene.shotPacking(step.view));render();return;
  }
  startPacking(index);
}
function startPacking(index,rate=1){
  if(state.motion||packed()||state.screen!=='packing')return;
  const step=packing[index],current=unit();
  if(!step||current.checked.has(step.phase))return;
  const loading={kind:'packLoading'};
  state.motion=loading;render();
  return sceneAction(scene=>{
    current.checked.add(step.phase);state.packPreview=index;
    saveJobs();
    const stock=scene.assets.get('stock-spine-and-base');
    if(stock)stock.owner.visible=false;
    scene.shotPacking(step.view,{instant:step.phase==='wrap'});
    state.motion={kind:'pack',index,rate,start:performance.now(),focused:false,unit:current};
    note('packing-'+step.phase+'-start');render();
  },{parts:current.product.kit&&['wrap','bag'].includes(step.phase)}).then(()=>{
    if(state.motion===loading){state.motion=null;render();}
  });
}
function advancePacking(now,motion){
  const step=packing[motion.index],current=motion.unit;
  const p=Math.min(1,(now-motion.start)*motion.rate/step.ms);
  let phase=step.phase,fraction=p;
  if(step.phase==='apply-label'){
    phase=p<.34?'carry-label':'apply-label';
    fraction=phase==='carry-label'?p/.34:(p-.34)/.66;
    if(phase==='apply-label'&&!motion.focused){shop.shotPacking('apply-label');motion.focused=true;note('label-back-flat-empty');}
  }
  if(step.phase==='bag'){
    phase=p<.59?'bag':'seal';
    fraction=phase==='bag'?p/.59:(p-.59)/.41;
    if(phase==='seal'&&!motion.focused){
      shop.shotPacking('seal');motion.focused=true;note('packing-bag-loaded');note('packing-seal-start');
    }
  }
  if(step.phase==='wrap'&&p>.31&&!motion.focused){shop.shotPacking('wrap');motion.focused=true;}
  const pose=shop.packing.setStep(phase,fraction,packingLayout,{stickersPresent:current.stickersPresent,includeInsert:false});
  const productVisible=current.product.kit&&(phase==='wrap'||phase==='bag'&&fraction<.96);
  if(shop.kit)shop.kit.group.visible=productVisible;
  if(productVisible)shop.placeWrapped(pose);
  if(p<1)return;
  if(phase==='seal')note('packing-seal-complete');
  finishPacking(current,step.phase,phase);
}
function finishPacking(current,actionPhase,posePhase){
  note('packing-'+actionPhase+'-complete');
  current.pose=posePhase;state.motion=null;
  saveJobs();render();
}
function useExistingStickers(){
  const current=unit();
  if(state.motion||packed()||current.checked.has('stickers'))return;
  if(!shop){void sceneAction(useExistingStickers);return;}
  current.checked.add('stickers');current.stickersPresent=true;
  shop.shotPacking('stage');
  shop.packing.setStep('stickers',1,packingLayout,{stickersPresent:true,includeInsert:false});
  note('packing-stickers-already-on-bag');
  finishPacking(current,'stickers','stickers');
}
function markPacked(){
  const now=performance.now();
  if(packed()||now-state.completionAt<450)return;
  state.completionAt=now;
  note('item-packed');job().packed++;
  if(packed()){
    note('sample-packed');state.motion=null;state.packPreview=null;
  }else{
    clearScene();void sceneAction(syncPacking);
  }
  saveJobs();render();
}
function selectPrinter(name, link=doorLink(), mode='touch'){
  if(state.demo)return;
  const id=twinId(name);
  if(!machines.some(machine=>machine.id===id)){
    openPrinterLive(name,{link}); // A printer outside this room can still be viewed live.
    return;
  }
  const from=state.screen, trigger=document.activeElement;
  const ready=opened=>{
    if(!opened?.printers.has(id)||state.demo||state.screen!==from)return;
    const view=opened.viewSnapshot();
    deviceReturn??={screen:from,view,trigger,scroll:app.scrollTop,dockScroll:$('dock').scrollTop};
    showDevice(id,mode,deviceMode?null:view);
  };
  if(shop)ready(shop);
  else void sceneAction(ready);
}
function showDevice(id,mode,flight=null){
  if(!shop?.printers.has(id)||!['touch','quick','orca','camera'].includes(mode))return;
  if(deviceMode===mode&&state.printer===id)return;
  if(deviceMode==='orca')currentSession.scroll=app.scrollTop;
  if(state.screen==='live')titanStatus.close();
  closePrinterLive();
  if(shop.screenFocused())window.__b19Screens?.leave();
  clearScene();shop.clearSelection();
  // A fly-to switches Walk to Orbit where you stand (the printer screen is an Orbit view, as before) rather than jumping
  // out to the whole-shop view first.
  if(state.viewMode!=='orbit'){if(flight){reflectMode('orbit');shop.cameraRig?.setMode('orbit');}else setCameraMode('orbit');}
  bindPrinter(id);
  state.printer=id;
  state.screen=mode==='orca'?'titan':'printers';
  deviceMode=mode;
  render();
  app.scrollTop=mode==='orca'?currentSession.scroll:0;
  if(mode==='orca'){
    const top=currentSession.scroll;
    requestAnimationFrame(()=>{if(deviceMode==='orca'&&state.printer===id)app.scrollTop=top;});
  }
  $('dock').scrollTop=0;
  if(mode==='camera')openPrinterLive(id,{container:$('viewport')});
  if(mode==='touch'){
    const focus=()=>{
      if(deviceMode!=='touch'||state.printer!==id)return;
      if(window.__b19Screens?.entries.has(id)){
        const open=()=>window.__b19Screens.focus(id);
        // Fly there first (preview); the margins are the ones b19/screens.mjs focus() leans in with.
        if(flight&&shop.flyToScreen)shop.flyToScreen(window.__b19Screens.entries.get(id).bezel,flight,{margins:innerWidth<650?[.97,.62]:[.9,.72],
          stillWanted:()=>deviceMode==='touch'&&state.printer===id,arrive:open});
        else open();
      }
      else { $('startup').hidden=false;$('startup').textContent='Touchscreen unavailable. Try Quick Simulation.'; }
    };
    if(window.__b19Screens)focus();else screensReady.then(focus);
  }
}
function leaveDevice(){
  if(!deviceMode)return;
  const back=deviceReturn;
  openScreen(back?.screen??'printers');
  if(back?.screen==='shop')void sceneAction(scene=>scene.restoreView(back.view));
  if(back){
    app.scrollTop=back.scroll;
    $('dock').scrollTop=back.dockScroll;
    const action=back.trigger?.dataset?.action;
    const trigger=back.trigger?.isConnected?back.trigger:
      Array.from($('dock').querySelectorAll('[data-action]')).find(node=>node.dataset.action===action);
    trigger?.focus({preventScroll:true});
  }
}
addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!event.defaultPrevented&&deviceMode&&!shop?.screenFocused()&&
    !document.querySelector('dialog[open],.plv-sheet'))leaveDevice();
});
function choosePrintJob(key){
  if(!state.printer||!plateModule.jobsForPrinter(state.printer).some(lane=>lane.key===key))return;
  const previous=state.prints.get(state.printer);
  if(['loading','printing','paused'].includes(printPhase(previous)))return;
  if(previous&&previous.lane.key!==key){
    previous.driver.stop();state.prints.delete(state.printer);
  }
  selectedPrintJobs.set(state.printer,key);
  render();
  $('savedJob')?.focus();
}
function createPrint(lane){
  state.prints.get(lane.printerId)?.driver.stop();
  const driver=plateModule.createLaneDriver(shop.printers.get(lane.printerId),lane);
  const run={id:lane.printerId,lane,driver,elapsed:0,phase:'loading',last:null};
  state.prints.set(run.id,run);
  return run;
}
async function preparePrint(run){
  try{
    run.source=await run.driver.prepare();
    return state.prints.get(run.id)===run&&run.phase==='loading';
  }catch(error){
    if(state.prints.get(run.id)!==run||run.phase!=='loading')return false;
    run.driver.stop();run.phase='error';
    console.error('Saved plate '+run.lane.key+':',error);
    return false;
  }
}
function resumePrint(run){
  run.phase='printing';
  run.last=null;
}
async function startAll(){
  if(!shop||batchStarting)return;
  const ids=plateModule.mobilePrintLanes.map(lane=>lane.printerId);
  const allComplete=ids.every(id=>state.prints.get(id)?.phase==='complete');
  const runs=ids.flatMap(id=>{
    const previous=state.prints.get(id);
    if(practiceState(id)?.gcode_state==='PREPARE')return [];
    if(previous?.phase==='paused'){resumePrint(previous);return [];}
    if(['loading','printing','complete'].includes(printPhase(previous))&&!allComplete)return [];
    return [createPrint(selectedLane(id))];
  });
  state.printer=null;shop.focusPrintGroup();render();
  if(!runs.length)return;
  batchStarting=true;render();
  const readiness=await Promise.all(runs.map(preparePrint));
  batchStarting=false;
  for(const [i,run] of runs.entries()){
    if(!readiness[i]||run.phase!=='loading')continue;
    resumePrint(run);note('print-preview',run.lane.key);
  }
  render();
}
const practiceState=id=>window.__b19Screens?.entries.get(id)?.device.state;
async function togglePrint(id=state.printer,fromTouch=false){
  if(!fromTouch&&practiceState(id)?.gcode_state==='PREPARE'){selectPrinter(id);return;}
  if(!shop||!shop.printers.has(id)||!selectedLane(id))return;
  const previous=state.prints.get(id);
  if(previous?.phase==='loading')return;
  if(previous?.phase==='printing'){
    previous.phase='paused';render();return;
  }
  if(previous?.phase==='paused'){
    resumePrint(previous);render();return;
  }
  if(id===currentSession?.id)state.cameraInspect=false;
  const run=createPrint(selectedLane(id));run.fromTouch=fromTouch;render();
  if(await preparePrint(run)){
    resumePrint(run);note('print-preview',run.lane.key);
  }
  render();
}
function cancelPrint(id=state.printer){
  const run=state.prints.get(id);
  if(!run||!['loading','printing','paused'].includes(run.phase))return;
  run.driver.stop();run.phase='cancelled';run.result=null;run.elapsed=0;
  note('print-cancel',run.lane.key);render();
}
function chooseCameraAngle(angle){
  if(!['oblique','high','orbit'].includes(angle))return;
  if(angle==='orbit'){
    if(deviceMode!=='orca'||!shop?.printers.has(state.printer))return;
    shop.setMode('orbit');
    shop.focusFixture(state.printer);
  }
  state.cameraAngle=angle;state.cameraInspect=false;orcaCameraOn=true;render();
  $('orcaCameraTools').querySelector('[data-action="cameraAngle:'+angle+'"]')?.focus();
}
function inspectCameraPlate(){
  if(state.prints.get(state.printer)?.phase!=='complete')return;
  state.cameraInspect=!state.cameraInspect;render();
  $('dock').querySelector('[data-action="cameraInspect"]')?.focus();
}
function advancePrint(now){
  let changed=false;
  let advanced=false;
  const demo=state.demo?.phase==='printing'?state.demo:null;
  const runs=demo?[...state.prints.values()].sort((a,b)=>demoPlateSeconds[a.id]-demoPlateSeconds[b.id]):state.prints.values();
  for(const run of runs){
    if(run.phase!=='printing')continue;
    const previous=run.elapsed;
    if(run.demo)run.elapsed=Math.max(0,(now-run.demo.startedAt)/1000);
    else if(run.last!==null)run.elapsed+=(now-run.last)/1000*(sessions.get(run.id)?.control.rate()??1);
    run.last=now;
    const speed=run.demo?60.05/demoPlateSeconds[run.id]:7.5;
    const screen=practiceState(run.id);
    const target=run.fromTouch
      ? (run.feedTime??0)+(run.elapsed-previous)*(screen?.warp??60)*(screen?.spd_mag??100)/100
      : Math.min(60.05,run.elapsed*speed);
    if(run.fromTouch)run.feedTime=target;
    if(run.result&&run.elapsed===previous)continue;
    run.result=run.driver.at(target,{feedTime:Boolean(run.fromTouch)});
    advanced=true;
    if(demo&&run.demo===demo&&!run.cameraStarted&&run.elapsed>=demoPlateSeconds[run.id]-demoZoomLead){
      run.cameraStarted=true;state.printer=run.id;
      note('demo-camera',run.id);shop.focusFixture(run.id);changed=true;
    }
    const meter=$('dock').querySelector('[data-print-meter="'+run.id+'"]');
    if(meter)meter.value=run.result.progress;
    const laneMeter=$('dock').querySelector('[data-lane-meter="'+run.id+'"]');
    if(laneMeter)laneMeter.value=run.result.progress;
    const detail=$('dock').querySelector('[data-print-detail="'+run.id+'"]');
    const label=state.screen==='titan'?orcaLayer(run):printDetail(run);
    if(detail&&detail.textContent!==label)detail.textContent=label;
    const percent=$('dock').querySelector('[data-lane-percent="'+run.id+'"]');
    const display=Math.floor(run.result.progress*100)+(state.screen==='titan'?'':'%');
    if(percent&&percent.textContent!==display)percent.textContent=display;
    if(state.screen==='titan'&&run.id===state.printer){
      const clock=$('dock').querySelector('[data-orca-time]');
      const remaining=orcaTime(run,run.lane);
      if(clock&&clock.textContent!==remaining)clock.textContent=remaining;
      virtualControl.report(run.result.telemetry);
    }
    if(run.result.done){
      run.phase='complete';changed=true;
      if(demo&&run.demo===demo){
        demo.finishes.push(run.id);
        note('demo-plate-finished',run.id);
      }else note('print-finished',run.lane.key);
    }
  }
  if(changed&&(state.screen==='printers'||state.screen==='titan'))render();
  else if(advanced&&updatePrintDisplay())paintOrderBoard();
}
function waitInDemo(demo,condition,timeout=16000){
  const start=performance.now();
  return new Promise(resolve=>{
    function poll(now){
      if(state.demo!==demo){resolve(false);return;}
      if(condition(now)){resolve(true);return;}
      if(now-start>timeout){resolve(false);return;}
      requestAnimationFrame(poll);
    }
    requestAnimationFrame(poll);
  });
}
function demoHold(demo,duration){
  const end=performance.now()+duration;
  return waitInDemo(demo,now=>now>=end);
}
async function restorePrinterRuns(parked){
  if(!shop||!parked.size)return;
  for(const saved of parked.values()){
    if(saved.phase==='cancelled'||saved.phase==='error'){
      state.prints.set(saved.id,saved);
      continue;
    }
    const phase=saved.phase;
    const run=createPrint(saved.lane);
    run.elapsed=saved.elapsed;
    run.result=saved.result;
    void preparePrint(run).then(ready=>{
      if(ready&&run.phase==='loading'){
        if(run.result)run.result=run.driver.at(Math.min(60.05,run.elapsed*7.5));
        if(phase==='paused'||phase==='complete')run.phase=phase;
        else resumePrint(run);
      }
      render();
    });
  }
}
function stopDemo(message=''){
  const demo=state.demo;
  if(!demo)return;
  for(const run of state.prints.values()){
    if(run.demo!==demo)continue;
    run.driver.stop();
    state.prints.delete(run.id);
  }
  state.demo=null;batchStarting=false;
  state.prints=new Map();
  clearScene();
  Object.assign(state,demo.previous);
  shop?.home();
  void restorePrinterRuns(demo.parked);
  render();
  if(message)highlight('printer',message);
}
async function playDemo(){
  if(state.demo){stopDemo();return;}
  // This preview runs against a fresh, in-memory example order.
  const demo={phase:'loading',job:buildJob(orders[0]),finishes:[],parked:state.prints,
    previous:{orderId:state.orderId,chosen:state.chosen,screen:'shop',printer:null,completionAt:state.completionAt}};
  clearScene();
  Object.assign(state,{demo,prints:new Map(),screen:'orders',orderId:orders[0].id,chosen:true,printer:null,completionAt:0});
  for(const run of demo.parked.values())run.driver.stop();
  render();
  const scene=await ensureShop();
  if(state.demo!==demo)return;
  if(!scene){stopDemo('Could not load the demo');return;}
  const runs=plateModule.mobilePrintLanes.map(lane=>{
    const run=createPrint(lane);
    run.demo=demo;
    return run;
  });
  highlight('printer','Loading three plates…');
  const ready=await Promise.all(runs.map(preparePrint));
  if(state.demo!==demo)return;
  if(ready.includes(false)){stopDemo('A saved plate could not load');return;}
  const kit=scene.readyForParts().then(()=>true,()=>false);
  clearScene();
  state.screen='printers';state.printer=null;
  scene.focusPrintGroup(true);
  demo.phase='printing';demo.startedAt=performance.now();
  note('demo-camera','group');
  for(const run of runs)resumePrint(run);
  render();
  const completed=await waitInDemo(demo,()=>runs.every(run=>run.phase==='complete'));
  if(!completed){
    if(state.demo===demo)stopDemo('The print demo was interrupted');
    return;
  }
  if(!await demoHold(demo,1000))return;
  state.printer=null;scene.focusPrintGroup();note('demo-camera','group');
  render();
  if(!await demoHold(demo,550))return;

  clearScene();state.screen='orders';demo.phase='order';scene.focusFixture('workflow-tv');render();
  if(!await demoHold(demo,650))return;
  if(!await kit||state.demo!==demo){
    if(state.demo===demo)stopDemo('The Graboid model could not load');
    return;
  }
  clearScene();state.screen='kit';demo.phase='assembly';
  try{beginAssembly(1.2);}
  catch(error){console.error(error);stopDemo('The bench rehearsal could not load');return;}
  if(!await waitInDemo(demo,()=>!state.motion,28000)){
    if(state.demo===demo)stopDemo('The assembly demo was interrupted');
    return;
  }
  if(!await demoHold(demo,450))return;

  demo.phase='packing';
  openScreen('packing');
  if(!await demoHold(demo,300))return;
  for(const item of demo.job.units){
    if(item.ordinal>1){
      note('demo-preassembled-unit');
      highlight('assembly','Unit '+item.ordinal+' · Preassembled sample');
      if(!await demoHold(demo,900))return;
      highlight(null);
    }
    for(const index of packing.keys()){
      await startPacking(index,packing[index].phase==='wrap'?1.6:2.25);
      if(!await waitInDemo(demo,()=>!state.motion))return;
      if(!unit().checked.has(packing[index].phase)){stopDemo('The packing demo was interrupted');return;}
    }
    if(!await demoHold(demo,220))return;
    markPacked();
    if(!await demoHold(demo,400))return;
  }
  demo.phase='done';demo.endedAt=performance.now();
  render();
}
function startOver(){
  const run=job();
  run.packed=0;run.picked.clear();run.assembled=false;run.log.length=0;
  for(const item of run.units){item.checked.clear();item.pose='none';item.stickersPresent=false;}
  saveJobs();state.screen='orders';state.completionAt=0;ordersList();
}
configureLive({openScreen:selectPrinter,
  picture:id=>IS_HOME?ROOM.pictureURL(id):staticURL(new URL('./thumbs/device-'+id+'.webp',import.meta.url))});
document.addEventListener('printerlive',event=>{
  const {name,link}=event.detail??{};
  if(!name)return;
  event.preventDefault();
  selectPrinter(name,link);
});
const hasPrivateOrcaDesktop = IS_GABE || location.hostname === 'sweatshop-twin.littledoorclub.workers.dev';
function openOrcaDesktop(){
  const printer = state.printer;
  void openNativeOrca({openSlicer:()=>{
    if (printer) showDevice(printer,'orca');
    else openScreen('printers');
  }});
}
const commands={
  doorCam:selectPrinter,
  practiceOrders:()=>{showPractice=!(showPractice??liveOrders?.state()!=='live');render();},
  open:openScreen,order:selectOrder,ordersList,locate,confirmPart,home,assembly:playAssembly,feltTutorial,
  packingTile,markPacked,startAll:()=>void startAll(),cancelPrint,cameraAngle:chooseCameraAngle,cameraInspect:inspectCameraPlate,viewShop:()=>void sceneAction(scene=>scene.home()),
  mode:setCameraMode,
  device:mode=>{
    if(mode==='orca'&&hasPrivateOrcaDesktop)openOrcaDesktop();
    else showDevice(state.printer,mode==='twin-slicer'?'orca':mode);
  },leaveDevice,
  titanMode:mode=>{if(mode!=='live')setPrinterMode(mode==='real'?'real':'sim');openScreen(mode==='live'?'live':'printers');},
  toggleModel:()=>viewModel(state.inspection==='exploded'?'assembled':'exploded'),
  printer:selectPrinter,print:id=>void togglePrint(id),stickersPresent:useExistingStickers,reset:startOver
};
$('recent').onclick=home;
$('dock').addEventListener('change',event=>{if(event.target.id==='savedJob')choosePrintJob(event.target.value);});
$('spread').oninput=event=>shop?.kit?.setPose('spread',Number(event.target.value));
// 19 Dec 2026 (owner, summary): no accidental selecting while tapping around on a phone. CSS (workflow.css) stops text
// selection and the iOS callout; this stops the long-press menu Android shows for a touch on a picture or the 3D view.
// Typing fields keep theirs, and a mouse right-click is left alone.
let lastPointer='mouse';
addEventListener('pointerdown',event=>{lastPointer=event.pointerType;},{capture:true});
addEventListener('contextmenu',event=>{
  if(lastPointer!=='mouse'&&!event.composedPath().some(el=>el instanceof Element&&el.matches('input,textarea,select,[contenteditable]:not([contenteditable=false])')))event.preventDefault();
},{capture:true});
app.addEventListener('click',event=>{
  const action=event.target.closest('[data-action]')?.dataset.action;
  if(!action)return;
  const [verb,arg]=action.split(':');
  if(state.demo)return;
  if(verb.startsWith('orca')){
    if(state.screen!=='titan')return;
    if(verb==='orcaCamera'){
      if(arg==='switch')chooseCameraAngle(state.cameraAngle==='oblique'?'high':'oblique');
      else if(arg==='toggle'){orcaCameraOn=!orcaCameraOn;render();}
      else if(arg==='settings'){
        const panel=$('orcaOptions');
        $('orcaOptionTitle').textContent='Camera Setting';
        $('orcaOptionBody').innerHTML='<p>Choose Front oblique or High front below the simulated camera.</p>';
        panel.showModal();
      }
    }else if(allowControl())virtualControl.handle(verb,arg);
    return;
  }
  if(['print','cancelPrint','startAll'].includes(verb)&&!allowControl())return;
  commands[verb]?.(arg);
});
$('orcaRig').addEventListener('change',event=>virtualControl?.input(event.target));
$('orcaOptions').addEventListener('input',event=>virtualControl?.input(event.target,false));
$('orcaOptions').addEventListener('change',event=>virtualControl?.input(event.target));
let fitPractice = null;
function closeFitPractice() {
  if (!fitPractice) return;
  fitPractice.card.remove();
  fitPractice = null;
  shop?.endBenchAssembly();
  if (shop?.kit) shop.kit.group.visible = false;
  shop?.clearSelection();
}
function openFitPractice(scene) {
  closeFitPractice();
  void sceneAction(opened=>{
    if (state.screen !== 'shop') return;
    const card = document.createElement('section');
    card.id = 'fitPractice';
    card.setAttribute('aria-label','Practice fitting a Graboid');
    card.innerHTML = '<header><strong>Graboid from bin 3.4</strong><button type="button" data-fit="close" aria-label="Close fit practice">×</button></header>'+
      '<p role="status">Choose a frame to try.</p><div class="fit-choices">'+
      '<button type="button" data-fit="graboid">Graboid frame</button><button type="button" data-fit="werewolf">Werewolf frame</button></div>';
    $('viewport').append(card);
    fitPractice = {card, opened, phase:null, start:0};
    opened.focusPart('Sculpture');
    const status = card.querySelector('[role="status"]');
    card.addEventListener('click',event=>{
      const choice = event.target.closest('[data-fit]')?.dataset.fit;
      if (choice === 'close') closeFitPractice();
      if (!fitPractice || fitPractice.card !== card || fitPractice.phase) return;
      if (choice === 'werewolf') {
        status.textContent = 'That frame takes Werewolf parts. Try the Graboid frame.';
        note('practice-fit-mismatch','Werewolf');
      }
      if (choice === 'graboid') {
        card.querySelectorAll('.fit-choices button').forEach(button=>{button.disabled = true;});
        status.textContent = 'Matching frame. Watch the two locks seat.';
        opened.beginBenchAssembly(1);
        fitPractice.phase = 'sculpture';
        fitPractice.start = performance.now();
        opened.setBenchAssembly('sculpture',0);
      }
    });
    note('practice-fit-pick','Bin 3.4');
  },{parts:true});
}
function advanceFitPractice(now) {
  const current = fitPractice;
  if (!current?.phase) return;
  const progress = Math.min(1,(now-current.start)/2400);
  current.opened.setBenchAssembly(current.phase,progress);
  if (progress < 1) return;
  if (current.phase === 'sculpture') {
    current.phase = 'frame';
    current.start = now;
  } else {
    current.phase = null;
    current.card.querySelector('[role="status"]').textContent = 'Fit confirmed. The Graboid and backing both locked in.';
    note('practice-fit-complete','Graboid');
  }
}
addEventListener('keydown',event=>{if(event.key==='Escape') closeFitPractice();});

function connectShop(scene){
  scene.onMode?.(reflectMode);
  connectSigninHint(scene);
  // SkyView 1 (wyze/shop-mount.mjs sets data-camera-feed) keeps the 3D view on the shop; Titan camera is the default.
  scene.useRenderCamera(()=>deviceMode==='quick'?titanCamera.view('oblique',false):
    deviceMode==='orca'&&state.cameraAngle!=='orbit'&&app.dataset.cameraFeed!=='skyview'?titanCamera.view(state.cameraAngle,state.cameraInspect):null);
  scene.onPick(id=>{
    if(state.demo||deviceMode||state.inspection||state.motion||['live','cameras','bulb'].includes(state.screen))return;
    if(shop.printers.has(id)){
      selectPrinter(id);
    }else if(id==='workflow-tv'){
      openScreen('orders');
    }
    else if(id==='label-console-a'){
      openScreen('orders');shop.shotPacking('label');
    }else if(id==='bin-3-4'&&state.screen==='kit')locate('Sculpture');
    else if(id==='bin-3-4'&&state.screen==='shop')openFitPractice(scene);
    else{closeFitPractice();shop.focusFixture(id);standinTapped(scene.assets?.get(id));}
  });
  scene.onFrame(now=>{
    advanceFitPractice(now);
    const motion=state.motion;
    if(motion?.kind==='assembly')advanceAssembly(now,motion);
    else if(motion?.kind==='pack')advancePacking(now,motion);
    advancePrint(now);
  });
}
$('scene').addEventListener('pointerdown',()=>{guideDismissed=true;$('shopGuide').hidden=true;},{once:true});
window.addEventListener('storage',event=>{
  if(event.key!==storeKey||!event.newValue)return;
  restoreJobs();render();
});
render();
const direct={'#printers':'printers','#cameras':'cameras','#skyview':'cameras','#orders':'orders','#live':'live'}[location.hash];

function openRemoteFromLink(){
  if(location.hash!=='#remote')return;
  $('openTvRemote').click(); // the remote itself switches to the Workshop view of the TV (20 Dec 2026)
}
if (location.hash === '#felt-tutorial' && !IS_HOME && !IS_PAINT) {
  selectOrder('S102');
  openScreen('kit');
  feltTutorial();
} else if(location.hash==='#remote')openRemoteFromLink();
else if(direct)openScreen(direct);
else void ensureShop();
if (hasPrivateOrcaDesktop && new URLSearchParams(location.search).get('orca') === '1') openOrcaDesktop();
window.addEventListener('hashchange',openRemoteFromLink);
$('tvRemote').addEventListener('close',()=>{
  if(location.hash==='#remote')history.replaceState(history.state,'',location.pathname+location.search);
});
window.__sweatshopMobile={...(captureMode?{toggleCaptureDemo:()=>void playDemo()}:{}),status:()=>({...shop?.status(),ready:true,modelReady:shop?.status().ready??false,viewMode:state.viewMode,screen:state.screen,part:state.part,picked:[...job().picked],
  demo:state.demo?{phase:state.demo.phase,finishes:[...state.demo.finishes],duration:state.demo.endedAt?(state.demo.endedAt-state.demo.startedAt)/1000:null}:null,
  orderId:state.orderId,orderQuantity:job().units.length,unitsPacked:job().packed,
  itemNumber:Math.min(job().packed+1,job().units.length),checkedSteps:[...unit().checked],
  packPreview:state.packPreview,inspectionMode:state.inspection,assembled:job().assembled,packed:packed(),
  packIndex:unit().checked.size,labelPrinted:unit().checked.has('label'),productVisible:shop?.kit?.group.visible??false,
  printer:state.printer,printProgress:state.prints.get(state.printer)?.result?.progress??0,
  activePrints:[...state.prints.values()].map(run=>({printerId:run.id,key:run.lane.key,count:run.lane.count,
    phase:run.phase,playing:run.phase==='printing',done:run.phase==='complete',progress:run.result?.progress??0,
    layer:run.result?.layer??null,totalLayers:run.result?.totalLayers??run.source?.layers??null,
    commandedMm:run.result?.telemetry?.commandedMm??null,sourceSeconds:run.result?.telemetry?.feedTotalSeconds??null})),
  cameraMonitor:state.screen==='titan'?titanCamera?.status()??null:null,
  mailer:shop?.packing.inspect.mailerState??null,log:job().log})};
app.dataset.ready='true';
