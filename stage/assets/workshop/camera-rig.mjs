// SWEATSHOP camera controller v2: Walk / Orbit, height controls, sprint OFF. Preview build, 20 Dec 2026.
// Spec: AI_SKILLS/research/2026-12-20_CODEX_camera-controller-implementation-v2.md (sections A-D, SHA-256 9b7f9038...ab87a),
// with the P0/P1 fixes of 2026-12-20_camera-controller-v2-independent-readiness-audit.md.
// Starting point: the audited clean-room candidate controller.mjs 0.1.0-rc.1 (SHA-256 61820c2f...). Three.js r180, perspective, +Y up.
// Anthony, 20 Dec 2026 (summary): there was no way to change between Walk and Orbit; build v2 from the spec, sprint OFF.
//
// One owner: no OrbitControls and no other code writes the camera's position or rotation. One update per frame:
// the page calls rig.update(frame, dtSeconds) once, then renders. Programmatic views (fly to a printer, the whole-shop
// view, a printer screen) go through rig.view(), so they are written by this module too.
//
// Focus contract (audit): surfaceLive() gates pointers and touches; keyboardOwned() gates keys. Every control this rig
// owns carries data-rig-owned. Focus moving to an owned control clears keys only; focus moving anywhere else resets all.
// Pressing a stick, the Height slider or Up/Down never forces focus onto the canvas.
export const RIG_VERSION='2.0.0-preview.4';

const owners=new WeakMap(),surfaces=new WeakMap(),locks=new WeakMap();
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const finite=v=>v?.isVector3&&[v.x,v.y,v.z].every(Number.isFinite);
const norm=(x,y)=>{const m=Math.max(1,Math.hypot(x,y));return [x/m,y/m]};
const mask=b=>({0:1,1:4,2:2}[b]||0);
const LN095=-Math.log(.95); // OrbitControls r180 wheel/drag zoom step: 0.95 ** (zoomSpeed * |delta| * 0.01)
// Physical keys (KeyboardEvent.code). Decided at keydown and kept until that code's keyup (audit P1-a).
const PLANAR={KeyW:'fwd',ArrowUp:'fwd',KeyS:'back',ArrowDown:'back',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right'};
const VERTICAL={KeyE:'up',Equal:'up',NumpadAdd:'up',KeyQ:'down',Minus:'down',NumpadSubtract:'down'};
const ZOOM_CODES=new Set(['Equal','NumpadAdd','Minus','NumpadSubtract']);
function verticalAction(ev){
  if(VERTICAL[ev.code])return VERTICAL[ev.code];
  if(ev.key==='+')return 'up';   // other layouts: whatever physical key types + or -
  if(ev.key==='-')return 'down';
  return null;
}

// One pointer-lock coordinator per document (unchanged from the audited candidate). Off in SWEATSHOP.
function lockCoordinator(doc){
  if(locks.has(doc))return locks.get(doc);
  let rec=null;
  const exit=()=>{try{doc.exitPointerLock?.()}catch{}};
  const dead=()=>{if(!rec){doc.removeEventListener('pointerlockchange',change);doc.removeEventListener('pointerlockerror',error);locks.delete(doc)}};
  function change(){
    if(!rec)return;
    if(doc.pointerLockElement===rec.el){
      rec.acquired=true;
      if(!rec.valid||!rec.rig.keyboardOwned()||rec.rig.mode!=='walk'){rec.valid=false;exit();return}
      rec.rig.onLock(true);
    }else if(rec.acquired){const old=rec;rec=null;old.rig.onLock(false);dead()}
    else if(doc.pointerLockElement){const old=rec;rec=null;old.rig.onLock(false);dead()}
  }
  function error(){if(!rec)return;const old=rec;if(doc.pointerLockElement===old.el){old.valid=false;exit();return}rec=null;old.rig.onLock(false);dead()}
  doc.addEventListener('pointerlockchange',change);doc.addEventListener('pointerlockerror',error);
  const api={
    request(rig){
      if(rec||doc.pointerLockElement||!rig.el.requestPointerLock||!rig.keyboardOwned()||rig.mode!=='walk'){dead();return false}
      rec={rig,el:rig.el,valid:true,acquired:false};const ticket=rec;
      try{const p=rig.el.requestPointerLock();p?.catch?.(()=>{if(rec===ticket)error()})}catch{if(rec===ticket)error();return false}
      return true;
    },
    cancel(rig){if(rec?.rig!==rig)return;rec.valid=false;if(doc.pointerLockElement===rec.el)exit()},
    owns(rig){return rec?.rig===rig&&rec.valid&&doc.pointerLockElement===rec.el}
  };locks.set(doc,api);return api;
}

const STYLE=`
.rig-host{pointer-events:none}
#controls.rig-host>*,.rig-host>*{pointer-events:none}
#controls.rig-host>.rig-menu,.rig-host>.rig-menu{pointer-events:auto}
#controls.rig-host,.rig-host{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-end;gap:6px}
.rig-host button{min-height:44px;min-width:44px;margin:0;color:#eef7e9;background:#22372eee;border:1px solid #d2e6c780;border-radius:8px;
  font:750 .78rem/1 system-ui,-apple-system,sans-serif;padding:0 10px;touch-action:manipulation;-webkit-user-select:none;user-select:none;cursor:pointer}
.rig-host button:focus-visible,.rig-height input:focus-visible{outline:3px solid #fff;outline-offset:1px}
.rig-host [hidden]{display:none!important}
/* One row, centered and mirror-symmetric (Anthony, 20 Dec 2026, summary of his iPhone markup: everything where he drew it,
   only "centered and symmetrical"; the joysticks bigger; up and down touching; then Walk, Orbit, Recenter, Menu; one row).
   Walk:  [Up/Down] [Move] [Walk|Orbit|Recenter] [Look] [Menu]. Up/Down and Menu are the same size and the same distance
   from their edges; the two sticks mirror each other; the Walk|Orbit|Recenter bar sits in the middle.
   Orbit: the same bar in the same spot, Menu in the same spot; no sticks, no Up/Down. */
.rig-bar{--rig-edge:46px;display:grid;column-gap:3px;align-items:end;min-width:0;
  grid-template-columns:var(--rig-edge) minmax(0,1fr) auto minmax(0,1fr) var(--rig-edge)}
.rig-bar>*{pointer-events:auto;min-width:0}
.rig-bar[data-rig-mode=orbit]{grid-template-areas:". . mid . menu"}
.rig-bar[data-rig-mode=walk]{grid-template-rows:minmax(80px,auto);grid-template-areas:"hgt move mid look menu"}
.rig-mid{grid-area:mid;justify-self:center;display:flex;align-items:stretch;height:44px;pointer-events:none}
.rig-mid>*{pointer-events:auto}
.rig-modes{display:flex;gap:0}
.rig-top{display:flex;align-items:stretch}
.rig-top>*{pointer-events:auto}
.rig-top .center-controls{display:flex;align-items:stretch;gap:0}
.rig-bar .rig-mid .rig-modes button,.rig-bar .rig-mid #recent{min-width:44px;min-height:44px;height:44px;margin:0;border-radius:0;border-left-width:0;
  padding:0 clamp(4px,1vw,7px);font:750 clamp(.75rem,2.8vw,.78rem)/1 system-ui,-apple-system,sans-serif;white-space:nowrap;
  display:inline-flex;align-items:center;justify-content:center;background:#22372eee;color:#eef7e9;border-color:#d2e6c780}
.rig-bar .rig-mid .rig-modes button:first-child{border-left-width:1px;border-radius:10px 0 0 10px}
.rig-bar .rig-mid #recent{border-radius:0 10px 10px 0}
/* Codex visual review, Rec 04 (21 Dec 2026, relayed by orchestrator 4): Walk and Orbit at least 44 px wide, every label
   12 px (Anthony's standard: text at least 12 px; fit by shrinking before scrolling). On a phone the three buttons no
   longer fit in one line beside two full-size sticks, so the bar folds to Walk|Orbit over Recenter. It folds in Orbit too,
   so the bar is the same bar in the same spot in both modes (nothing jumps under a finger), and the sticks keep (or gain)
   their size. */
@media(max-width:520px){
  .rig-bar[data-rig-mode=walk]{grid-template-rows:minmax(88px,auto)}
  .rig-bar .rig-mid{height:88px;flex-direction:column}
  .rig-bar .rig-mid .rig-modes button{flex:1 1 0}
  .rig-bar .rig-mid .rig-modes button:first-child{border-radius:10px 0 0 0}
  .rig-bar .rig-mid .rig-modes button:last-child{border-radius:0 10px 0 0}
  .rig-bar .rig-top,.rig-bar .rig-top .center-controls{flex:1 1 0}
  .rig-bar .rig-mid #recent{flex:1 1 auto;width:100%;border-left-width:1px;border-top-width:0;border-radius:0 0 10px 10px}
}
.rig-modes button[aria-pressed=true],.rig-bar .rig-mid .rig-modes button[aria-pressed=true]{background:#d3e8bb;color:#203221;border-color:#eef7e9}
/* Up over Down, touching */
.rig-height-group>button:first-child{border-radius:10px 10px 0 0}
.rig-height-group>button:last-child{border-radius:0 0 10px 10px;border-top-width:0}
.rig-bar .rig-menu-btn{min-width:0;padding:0;font-size:.75rem;border-radius:10px} /* beats .rig-host button, so Menu mirrors Up/Down */
.rig-menu-btn{grid-area:menu;justify-self:stretch;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;
  gap:3px;padding:0;min-width:0;font-size:.75rem;border-radius:10px}
.rig-menu-btn svg{width:18px;height:18px;flex:none}
.rig-bar[data-rig-mode=walk] .rig-menu-btn{align-self:stretch}
/* Mouse lock (desktop pointer lock, off in the twin) floats just above the bar so it never squeezes the sticks. */
.rig-bar .rig-mid .rig-lock{position:absolute;left:50%;bottom:calc(100% + 6px);transform:translateX(-50%);white-space:nowrap}
.rig-menu-btn[aria-expanded=true]{background:#d3e8bb;color:#203221}
.rig-stick{position:relative;width:min(100%,88px);aspect-ratio:1;justify-self:center;align-self:center;border-radius:50%;background:#20372bef;
  border:1px solid #d2e6c785;touch-action:none;-webkit-user-select:none;user-select:none;display:grid;place-items:center;
  color:#eef7e9;font:700 .75rem/1 system-ui,sans-serif;box-shadow:inset 0 0 0 5px #ffffff0d}
.rig-stick[data-stick=move]{grid-area:move}.rig-stick[data-stick=look]{grid-area:look}
/* The joystick itself is about half the ring (Anthony, 20 Dec 2026: "the joystick controls are still tiny"). */
.rig-stick .rig-nub{width:48%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 38% 32%,#d6e8d4,#a4bea8 62%,#8aa891);
  border:1.5px solid #f1faee;box-shadow:0 2px 6px #0007;display:block;pointer-events:none}
.rig-stick small{position:absolute;left:0;right:0;bottom:8%;text-align:center;pointer-events:none;opacity:.85}
.rig-height-group{grid-area:hgt;display:flex;flex-direction:column;justify-content:center;gap:0;align-self:stretch}
.rig-height-group>button{width:var(--rig-edge,40px);min-width:0;min-height:40px;flex:1 1 0;padding:0;font-size:1rem;touch-action:none}
.rig-extra-row{display:flex;align-items:center;justify-content:center;gap:6px;min-width:0}
.rig-extra-row>*{pointer-events:auto}
.rig-extra-row .rig-height-group{flex:1;flex-direction:row;align-items:center;max-width:300px;gap:6px}
.rig-extra-row .rig-height-group>button{flex:none;border-radius:8px;margin:0;border-top-width:1px}
.rig-height{flex:1;max-width:150px;min-width:84px;min-height:44px;display:flex;flex-direction:column;justify-content:center;gap:1px;padding:3px 8px;
  background:#22372eee;border:1px solid #d2e6c780;border-radius:8px;color:#eef7e9;font:750 .70rem/1.1 system-ui,sans-serif}
.rig-height span{display:flex;justify-content:space-between;gap:6px}
.rig-height output{font-variant-numeric:tabular-nums;color:#d3e8bb}
.rig-height input{width:100%;margin:2px 0 0;accent-color:#d0e6b7;touch-action:none}
.rig-stop{display:inline-flex;align-items:center;gap:6px}
.rig-stop i{width:10px;height:10px;border-radius:2px;background:#f3b4a6;display:block}
/* Menu: Color, Paint area and whatever is added later. Opens above the row; never changes Walk/Orbit. */
.rig-menu{position:absolute;right:0;bottom:calc(100% + 8px);z-index:8;display:flex;flex-direction:column;gap:6px;padding:8px;
  min-width:176px;max-width:calc(100vw - 24px);border-radius:12px;border:1px solid #64806a;background:#1a2b22f5;box-shadow:0 8px 22px #0008}
.rig-host .rig-menu>*{width:100%;justify-content:flex-start;text-align:left;gap:8px;display:flex;align-items:center;padding:0 12px}
@media (max-width:699px){#controls.rig-host{left:4px;right:4px;bottom:4px}}
@media (min-width:700px){
  #controls.rig-host{max-width:460px;left:50%;right:auto;transform:translateX(-50%);width:calc(100% - 20px)}
}`;

export class CameraRig{
  #camera;#THREE;#target;#pointers=new Map();#keys=new Map();#pending={yaw:0,pitch:0,panX:0,panY:0,zoom:0,cursor:null};
  #lease=null;#lastFrame=-Infinity;#epoch=0;#mode='orbit';#disposed=false;#suspended=false;#locked=false;#ac;#saved;
  #ui;#els={};#count=0;#move=[0,0];#look=[0,0];#eye;#heightReq=null;#slider={pointer:null,stale:false};#motion=null;
  #keyProfile='default';#orbit;#sprintSuppressed=false;#counters={heightApplies:0,heightCommits:0,poseWrites:0,resolverCalls:0};
  #lastReset='mount';#resizeObs=null;#orbitRadius=null;
  constructor({THREE,camera,canvas,container,ui=null,target,initialMode='orbit',unitsPerMeter,walkEnabled=true,walkSpeed=.85,
    sprintEnabled=false,sprintMultiplier=1.6,heightEnabled=true,eyeHeightMinMeters,eyeHeightMaxMeters,eyeHeightDefaultMeters,
    heightSpeedMetersPerSecond=.6,heightStepMeters=.01,lookStick={yaw:1.35,pitch:1.10},pitchLimit=1.22,dragLook={mouse:.0022,touch:.0042},
    orbit={},adapter={},enablePointerLock=false,bodyOwnsKeys=false,keysActive=()=>true,onModeRequest=null,onMode=null,onUserInput=null,
    clock=()=>performance.now()}){
    const eyeOk=!heightEnabled||[eyeHeightMinMeters,eyeHeightMaxMeters,eyeHeightDefaultMeters].every(Number.isFinite)&&eyeHeightMinMeters>0&&
      eyeHeightMinMeters<=eyeHeightDefaultMeters&&eyeHeightDefaultMeters<=eyeHeightMaxMeters;
    if(!THREE||!camera?.isPerspectiveCamera||camera.parent||!canvas||!container||canvas.parentElement!==container||!finite(target)||
      !['walk','orbit'].includes(initialMode)||!Number.isFinite(unitsPerMeter)||unitsPerMeter<=0||!Number.isFinite(walkSpeed)||walkSpeed<=0||
      typeof sprintEnabled!=='boolean'||(sprintEnabled&&(!Number.isFinite(sprintMultiplier)||sprintMultiplier<1||sprintMultiplier>3))||!eyeOk||
      !Number.isFinite(heightSpeedMetersPerSecond)||heightSpeedMetersPerSecond<=0||!Number.isFinite(heightStepMeters)||heightStepMeters<=0||
      (walkEnabled&&typeof adapter.resolveWalk!=='function')||typeof clock!=='function'||typeof keysActive!=='function')
      throw Error('Invalid camera contract: need an unparented Y-up perspective camera, metric scale, ordered eye-height range and a walk resolver');
    if(owners.has(camera)||surfaces.has(canvas)||surfaces.has(container))throw Error('Duplicate camera/surface owner');
    const doc=canvas.ownerDocument,win=doc.defaultView;
    if(!win||container.ownerDocument!==doc||!canvas.isConnected||camera.up.distanceTo(new THREE.Vector3(0,1,0))>1e-8||!finite(camera.position)||
      !camera.quaternion.toArray().every(Number.isFinite)||Math.abs(camera.quaternion.length()-1)>1e-6)throw Error('Invalid viewer/camera');
    const o={rotateSpeed:.42,panSpeed:.44,zoomSpeed:1,minDistance:.08,maxDistance:26,minPolarAngle:0,maxPolarAngle:Math.PI,rotate:true,
      zoomToCursor:true,slideBounds:null,liftTargetY:[-Infinity,Infinity],minCameraY:-Infinity,...orbit};
    const dist=camera.position.distanceTo(target);
    if(!Number.isFinite(dist)||dist<o.minDistance*unitsPerMeter*(1-1e-9)||dist>o.maxDistance*unitsPerMeter*(1+1e-9)||
      camera.getWorldDirection(new THREE.Vector3()).dot(target.clone().sub(camera.position).normalize())<1-1e-8)
      throw Error('Initial target must match camera and distance limits; resolve explicitly before mount');
    this.#camera=camera;this.#THREE=THREE;this.#target=target.clone();this.el=canvas;this.container=container;this.doc=doc;this.win=win;
    this.units=unitsPerMeter;this.walkEnabled=walkEnabled;this.speed=walkSpeed;this.sprintEnabled=sprintEnabled;this.sprintMultiplier=sprintEnabled?sprintMultiplier:1;
    this.heightEnabled=heightEnabled;this.eyeMin=eyeHeightMinMeters;this.eyeMax=eyeHeightMaxMeters;this.eyeDefault=eyeHeightDefaultMeters;
    this.heightSpeed=heightSpeedMetersPerSecond;this.heightStep=heightStepMeters;this.lookStick=lookStick;this.pitchLimit=pitchLimit;this.dragLook=dragLook;
    this.adapter=adapter;this.enablePointerLock=enablePointerLock;this.bodyOwnsKeys=bodyOwnsKeys;this.keysActive=keysActive;
    this.onModeRequest=onModeRequest;this.onMode=onMode;this.onUserInput=onUserInput;this.clock=clock;this.#orbit=o;
    this.#eye=heightEnabled?eyeHeightDefaultMeters:0;
    this.#ac=new win.AbortController();
    this.#saved={canvas:canvas.getAttribute('style'),container:container.getAttribute('style'),tab:canvas.getAttribute('tabindex'),
      label:canvas.getAttribute('aria-label'),owned:canvas.getAttribute('data-rig-owned')};
    owners.set(camera,this);surfaces.set(canvas,this);surfaces.set(container,this);
    try{
      if(win.getComputedStyle(container).position==='static')container.style.position='relative';
      canvas.style.touchAction='none';canvas.style.userSelect='none';canvas.tabIndex=0;canvas.dataset.rigOwned='';
      canvas.setAttribute('aria-label',(this.#saved.label?this.#saved.label+'. ':'')+'3D view. Focus here for keyboard navigation.');
      this.#buildUI(ui);this.#bind();this.#mode=initialMode==='walk'&&walkEnabled?'walk':'orbit';this.#syncUI();
    }catch(err){this.dispose();throw err}
  }
  get mode(){return this.#mode}
  get disposed(){return this.#disposed}
  get suspended(){return this.#suspended}
  get target(){return this.#target.clone()}
  get eyeHeightMeters(){return this.#eye}
  get animating(){return Boolean(this.#motion)}
  get ui(){return this.#ui}
  surfaceLive(){return !this.#disposed&&!this.#suspended&&!this.doc.hidden&&this.el.isConnected}
  #owned(node){return node instanceof this.win.Element&&(node===this.el||Boolean(node.closest?.('[data-rig-owned]'))&&this.#ui?.contains(node))}
  keyboardOwned(){
    if(!this.surfaceLive()||!this.keysActive())return false;
    const a=this.doc.activeElement;
    return a===this.el||(this.bodyOwnsKeys&&(!a||a===this.doc.body||a===this.doc.documentElement));
  }
  #on(t,type,fn,opts={}){t.addEventListener(type,fn,{...opts,signal:this.#ac.signal})}

  #buildUI(ui){
    const d=this.doc;
    if(!d.getElementById('camera-rig-style')){const s=d.createElement('style');s.id='camera-rig-style';s.textContent=STYLE;d.head.append(s)}
    const host=ui?.host??(()=>{const h=d.createElement('div');h.style.cssText='position:absolute;left:9px;right:9px;bottom:8px;z-index:5';this.container.append(h);this.#els.ownHost=h;return h})();
    this.#els.host=host;this.#els.hostSaved={cls:host.getAttribute('class'),children:[...host.childNodes]};
    host.classList.add('rig-host');
    const el=(tag,props={},kids=[])=>{const n=d.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==='text')n.textContent=v;else if(k in n&&!k.startsWith('aria')&&k!=='hidden')n[k]=v;else n.setAttribute(k,v===true?'':v)}n.append(...kids);return n};
    const owned=n=>{n.dataset.rigOwned='';return n};
    const icon=path=>{const n=d.createElementNS('http://www.w3.org/2000/svg','svg');n.setAttribute('viewBox','0 0 24 24');n.setAttribute('aria-hidden','true');
      n.innerHTML=`<path d="${path}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`;return n};
    // One centered, mirror-symmetric row (Anthony, 20 Dec 2026): Walk = Up/Down | Move | Walk|Orbit|Recenter | Look | Menu; Orbit keeps the bar and Menu in place.
    const bar=el('div',{class:'rig-bar',role:'toolbar','aria-label':'Camera controls'});
    const walk=owned(el('button',{type:'button',text:'Walk','aria-pressed':'false'}));walk.dataset.mode='walk';
    const orbit=owned(el('button',{type:'button',text:'Orbit','aria-pressed':'true'}));orbit.dataset.mode='orbit';
    const modes=el('div',{class:'rig-modes',role:'group','aria-label':'Camera mode'},[walk,orbit]);
    const top=el('div',{class:'rig-top'});
    for(const node of ui?.extras??[])top.append(node);
    const stick=(kind,label)=>{const z=owned(el('div',{class:'rig-stick',role:'img','aria-label':label+' stick'},[el('span',{class:'rig-nub'}),el('small',{text:label})]));z.dataset.stick=kind;return z};
    const moveStick=stick('move','Move'),lookStick=stick('look','Look');
    // Height: an Up and a Down arrow, nothing else (Anthony, 20 Dec 2026). A slider is an option for other viewers.
    const down=owned(el('button',{type:'button','aria-label':'Lower the view',title:'Lower (Q or −)',text:'▼'}));down.dataset.height='down';
    const up=owned(el('button',{type:'button','aria-label':'Raise the view',title:'Raise (E or +)',text:'▲'}));up.dataset.height='up';
    let range=null,out=null,label=null;
    if(ui?.heightSlider){
      range=owned(el('input',{type:'range','aria-label':'Height',id:'height'}));
      range.min=String(this.eyeMin??0);range.max=String(this.eyeMax??1);range.step=String(this.heightStep);range.value=String(this.#eye);
      out=el('output',{'aria-hidden':'true'});label=el('label',{class:'rig-height'},[el('span',{},[el('b',{text:'Height'}),out]),range]);
    }
    const heightGroup=el('div',{class:'rig-height-group'},label?[down,label,up]:[up,down]);
    let sprint=null,stop=null;
    if(this.sprintEnabled){sprint=owned(el('button',{type:'button',text:'Sprint','aria-label':'Hold to sprint'}));sprint.dataset.sprint='true';}
    // No Stop button by default: every stick, drag and arrow stops the moment the finger lifts; Escape and rig.stop() remain.
    if(ui?.stopButton){stop=owned(el('button',{type:'button',class:'rig-stop','aria-label':'Stop all camera movement'},[el('i',{'aria-hidden':'true'}),el('span',{text:'Stop'})]));stop.dataset.stop='true'}
    const lock=owned(el('button',{type:'button',class:'rig-lock',text:'Mouse lock'}));lock.hidden=true;
    // Menu: Color, Paint area and anything added later (addMenuItem). Opening it or tapping an item never changes Walk/Orbit.
    const menuBtn=owned(el('button',{type:'button',class:'rig-menu-btn','aria-haspopup':'menu','aria-expanded':'false'},[icon('M4 7h16M4 12h16M4 17h16'),el('span',{text:'Menu'})]));
    menuBtn.dataset.menu='toggle';menuBtn.hidden=true;
    const menu=owned(el('div',{class:'rig-menu',role:'menu','aria-label':'Menu'}));menu.hidden=true;
    const extraKids=[...(stop?[stop]:[]),...(label?[heightGroup]:[]),...(sprint?[sprint]:[]),lock];
    const extraRow=extraKids.length>1||label||stop||sprint?el('div',{class:'rig-extra-row'},extraKids):null;
    if(!extraRow)top.append(lock);
    const mid=el('div',{class:'rig-mid'},[modes,top]);
    bar.append(...(label?[]:[heightGroup]),moveStick,mid,lookStick,menuBtn); // DOM order = left-to-right order, for Tab
    host.append(...(extraRow?[extraRow]:[]),bar,menu);
    this.#ui=host;
    Object.assign(this.#els,{bar,extraRow,top,walk,orbit,stop,lock,moveStick,lookStick,moveNub:moveStick.firstChild,lookNub:lookStick.firstChild,
      down,up,range,out,sprint,modes,heightGroup,menuBtn,menu,menuItems:[]});
    if(this.win.ResizeObserver){this.#resizeObs=new this.win.ResizeObserver(()=>this.#publishHeight());this.#resizeObs.observe(host)}
  }
  #publishHeight(){if(this.#disposed)return;const h=this.#els.bar.getBoundingClientRect().height+(this.#els.extraRow&&!this.#els.extraRow.hidden?this.#els.extraRow.getBoundingClientRect().height+6:0);this.container.style.setProperty('--rig-controls-h',Math.round(h)+'px')}
  #syncUI(){
    const e=this.#els;if(!e.walk)return;
    const walking=this.#mode==='walk';
    for(const m of ['walk','orbit']){e[m].setAttribute('aria-pressed',String(this.#mode===m));e[m].disabled=this.#suspended}
    e.walk.hidden=!this.walkEnabled;if(e.stop)e.stop.disabled=false;
    e.bar.dataset.rigMode=this.#mode;e.bar.classList.toggle('rig-no-height',!this.heightEnabled||Boolean(e.range));
    e.moveStick.hidden=e.lookStick.hidden=!walking;
    e.heightGroup.hidden=!walking||!this.heightEnabled;
    if(e.sprint)e.sprint.hidden=!walking;
    e.lock.hidden=!this.enablePointerLock||!walking;
    if(e.extraRow)e.extraRow.hidden=![...e.extraRow.children].some(n=>!n.hidden);
    this.#els.host.dataset.rigMode=this.#mode;
    this.#syncMenu();this.#syncHeightUI();this.#publishHeight();
  }
  #syncMenu(){const e=this.#els;e.menuBtn.hidden=!e.menuItems.length;e.menuBtn.disabled=this.#suspended;if((e.menuBtn.hidden||this.#suspended)&&!e.menu.hidden)this.setMenuOpen(false)}
  // Host code puts its own buttons in the Menu (SWEATSHOP: Color, Paint area). Lower order comes first. On dispose each goes back.
  addMenuItem(node,{order=0}={}){
    const e=this.#els;if(this.#disposed||!e.menu||!(node instanceof this.win.Element))throw Error('No menu');
    if(!e.menuItems.some(i=>i.node===node))e.menuItems.push({node,order,parent:node.parentNode,next:node.nextSibling,role:node.getAttribute('role')});
    else e.menuItems.find(i=>i.node===node).order=order;
    e.menuItems.sort((a,b)=>a.order-b.order);e.menu.append(...e.menuItems.map(i=>i.node));
    node.setAttribute('role',node.getAttribute('role')||'menuitem');
    this.#syncMenu();return node;
  }
  get menuIsOpen(){return Boolean(this.#els.menu&&!this.#els.menu.hidden)}
  get menuElement(){return this.#els.menu??null}
  setMenuOpen(show){
    const e=this.#els;if(!e.menu)return false;
    show=Boolean(show)&&!this.#disposed&&!this.#suspended&&e.menuItems.length>0;
    if(show&&e.menu.hidden)e.menu.dispatchEvent(new this.win.CustomEvent('rigmenuopen')); // items refresh their state first
    e.menu.hidden=!show;e.menuBtn.setAttribute('aria-expanded',String(show));
    return show;
  }
  #syncHeightUI(){
    const e=this.#els;if(!e.range||!this.heightEnabled)return;
    const v=this.#eye.toFixed(2);
    if(this.#slider.pointer===null||this.#slider.stale){if(e.range.value!==String(Number(v)))e.range.value=v}
    const text=v+' m';if(e.out.textContent!==text)e.out.textContent=text;
    if(e.range.getAttribute('aria-valuetext')!==v+' metres')e.range.setAttribute('aria-valuetext',v+' metres');
  }

  #bind(){
    const d=this.doc,w=this.win,e=this.el,E=this.#els;
    this.#on(e,'pointerdown',ev=>this.#down(ev,e,this.#mode==='walk'?'drag':'orbit'));
    this.#on(E.moveStick,'pointerdown',ev=>this.#down(ev,E.moveStick,'move'));
    this.#on(E.lookStick,'pointerdown',ev=>this.#down(ev,E.lookStick,'look'));
    this.#on(E.up,'pointerdown',ev=>this.#down(ev,E.up,'up'));
    this.#on(E.down,'pointerdown',ev=>this.#down(ev,E.down,'down'));
    if(E.sprint)this.#on(E.sprint,'pointerdown',ev=>this.#down(ev,E.sprint,'sprint'));
    for(const b of [E.up,E.down,E.sprint].filter(Boolean))this.#on(b,'contextmenu',ev=>ev.preventDefault());
    this.#on(w,'pointermove',ev=>this.#movePointer(ev),{capture:true,passive:false});
    this.#on(w,'pointerup',ev=>this.#end(ev.pointerId,false),{capture:true});
    this.#on(w,'pointercancel',ev=>this.#end(ev.pointerId,true),{capture:true});
    this.#on(w,'lostpointercapture',ev=>{const p=this.#pointers.get(ev.pointerId);if(p&&ev.target===p.el&&!p.el.hasPointerCapture(ev.pointerId))this.#end(ev.pointerId,true)},{capture:true});
    this.#on(w,'pointerout',ev=>{if(ev.relatedTarget===null&&this.#pointers.has(ev.pointerId)&&ev.pointerType!=='touch')this.#end(ev.pointerId,true)},{capture:true});
    this.#on(e,'wheel',ev=>{
      if(this.#mode!=='orbit'||!this.surfaceLive())return;
      ev.preventDefault();
      let dy=ev.deltaY*(ev.deltaMode===1?16:ev.deltaMode===2?100:1);if(ev.ctrlKey)dy*=10; // trackpad pinch arrives as ctrl+wheel
      if(!Number.isFinite(dy)||!dy)return;
      this.#intent();this.#pending.zoom+=clamp(dy,-1000,1000)*.01*this.#orbit.zoomSpeed*LN095;this.#pending.cursor=[ev.clientX,ev.clientY];
    },{passive:false});
    // The menu is always blocked. A long-press (Android) or Ctrl+click (macOS) also fires contextmenu while a finger or
    // mouse gesture is live; that gesture keeps going. Only a stray contextmenu with nothing tracked resets.
    this.#on(e,'contextmenu',ev=>{ev.preventDefault();if(ev.ctrlKey||[...this.#pointers.values()].some(p=>p.type==='touch'||p.type==='mouse'||p.type==='pen'))return;this.reset('contextmenu')});
    this.#on(w,'keydown',ev=>this.#keydown(ev),{capture:true});
    this.#on(w,'keyup',ev=>{this.#keys.delete(ev.code);if((ev.code==='ShiftLeft'||ev.code==='ShiftRight')&&!ev.shiftKey)this.#sprintSuppressed=false},{capture:true});
    // Focus contract: owned control -> clear keys only; anything else -> full reset.
    this.#on(d,'focusin',ev=>{const t=ev.target;if(t===e)return;if(this.#owned(t))this.#keys.clear();else this.reset('focus')},{capture:true});
    this.#on(e,'blur',()=>{this.#keys.clear()});
    for(const type of ['blur','pagehide','pageshow','orientationchange','resize'])this.#on(w,type,ev=>{if(ev.target===w||type!=='blur')this.reset(type)});
    this.#on(d,'visibilitychange',()=>this.reset('visibility'));
    this.#on(d,'fullscreenchange',()=>this.reset('fullscreen'));
    this.#on(w,'mousemove',ev=>{if(this.#locked&&locks.get(d)?.owns(this)&&this.surfaceLive())this.#queueLook(ev.movementX||0,ev.movementY||0,this.dragLook.mouse)});
    this.#on(w,'gamepaddisconnected',()=>{this.#lease=null});
    // Buttons. Mode buttons hand focus to the 3D view afterwards (keyboard users walk straight away).
    const click=(b,fn,focusView)=>this.#on(b,'click',()=>{fn();if(focusView&&this.surfaceLive())this.el.focus({preventScroll:true})});
    click(E.walk,()=>this.requestMode('walk'),true);click(E.orbit,()=>this.requestMode('orbit'),true);
    if(E.stop)click(E.stop,()=>this.stop(),false);
    // Menu: the button toggles it; an item tap, a tap anywhere else, Escape or a mode switch closes it.
    this.#on(E.menuBtn,'click',()=>this.setMenuOpen(E.menu.hidden));
    this.#on(E.menu,'click',ev=>{const b=ev.target.closest?.('button,[role=menuitem]');if(b&&E.menu.contains(b)&&!b.closest('[data-menu-keep]'))this.setMenuOpen(false)});
    this.#on(w,'pointerdown',ev=>{if(!E.menu.hidden&&!E.menu.contains(ev.target)&&!E.menuBtn.contains(ev.target))this.setMenuOpen(false)},{capture:true});
    click(E.lock,()=>{if(this.#mode==='walk'&&this.enablePointerLock){this.el.focus({preventScroll:true});lockCoordinator(d).request(this)}},false);
    // Up/Down by keyboard (Enter/Space) = one step, like a slider step.
    for(const [b,dir] of [[E.up,1],[E.down,-1]])this.#on(b,'keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();if(!ev.repeat)this.#requestHeight(this.#eye+dir*Math.max(this.heightStep,.05),true)}});
    // Height slider: a native range. 'input' = intermediate value, 'change' = the one final commit after release.
    const r=E.range;if(!r)return;
    // A drag that Stop/Escape/blur or a pointer cancel interrupted stays void until the slider is pressed, focused or
    // keyed again: its later 'input' and the browser's 'change' on release are ignored (no commit after cancel).
    const fresh=()=>{this.#slider.stale=false};
    this.#on(r,'pointerdown',ev=>{this.#slider.pointer=ev.pointerId;fresh();this.#intent()});
    this.#on(r,'keydown',fresh);this.#on(r,'focus',()=>{if(this.#slider.pointer===null)fresh()});
    const sliderEnd=cancel=>ev=>{if(this.#slider.pointer!==ev.pointerId)return;this.#slider.pointer=null;if(cancel){this.#heightReq=null;this.#slider.stale=true}if(this.#slider.stale)this.#syncHeightUI()};
    this.#on(w,'pointerup',sliderEnd(false),{capture:true});this.#on(w,'pointercancel',sliderEnd(true),{capture:true});
    this.#on(r,'input',()=>{if(this.#slider.stale||!this.surfaceLive()){this.#syncHeightUI();return}this.#requestHeight(Number(r.value),false)});
    this.#on(r,'change',()=>{if(this.#slider.stale||!this.surfaceLive()){this.#syncHeightUI();return}this.#requestHeight(Number(r.value),true)});
    this.#on(r,'blur',()=>{this.#heightReq=null;this.#syncHeightUI()});
  }
  #requestHeight(value,final){
    if(!this.heightEnabled||this.#mode!=='walk'||!Number.isFinite(value)){this.#syncHeightUI();return}
    this.#heightReq={value:clamp(value,this.eyeMin,this.eyeMax),final,epoch:this.#epoch};this.#intent();
  }
  #intent(){this.#motion=null;this.onUserInput?.()}
  #keydown(ev){
    if(ev.code==='Escape'){
      if(this.menuIsOpen){this.setMenuOpen(false);ev.stopImmediatePropagation();return} // only the Menu closes; the selection stays
      const a=this.doc.activeElement;
      if(this.keyboardOwned()||this.#locked||this.#owned(a))this.reset('escape');
      return;
    }
    if(ev.metaKey||ev.ctrlKey||ev.altKey||ev.isComposing){if(this.#keys.size)this.#keys.clear();return}
    if(!this.keyboardOwned())return;
    if(ev.code==='ShiftLeft'||ev.code==='ShiftRight'){
      if(this.sprintEnabled&&this.#keyProfile==='default'&&this.#mode==='walk'){if(!ev.repeat&&!this.#sprintSuppressed)this.#keys.set(ev.code,'sprint')}
      return; // sprint OFF: Shift is not stored and never changes speed
    }
    let action=null;
    if(this.#keyProfile==='screen'){
      // A printer screen is open: only + and - work (zoom), exactly as before v2.
      if(ZOOM_CODES.has(ev.code)||ev.key==='+'||ev.key==='-')action=verticalAction(ev)==='up'?'zoomIn':'zoomOut';
    }else action=PLANAR[ev.code]??verticalAction(ev);
    if(!action)return;
    ev.preventDefault();
    if(ev.repeat)return; // held keys act per frame; a stale repeat never re-arms
    if((action==='up'||action==='down')&&ev.shiftKey){this.#sprintSuppressed=true;for(const [c,a] of this.#keys)if(a==='sprint')this.#keys.delete(c)}
    this.#keys.set(ev.code,action);this.#intent();
  }
  #queueLook(dx,dy,s){if(Number.isFinite(dx)&&Number.isFinite(dy)){this.#pending.yaw+=dx*s;this.#pending.pitch+=dy*s}}
  #down(ev,el,role){
    if(!this.surfaceLive()||this.#locked||this.#pointers.has(ev.pointerId))return;
    if(ev.pointerType!=='touch'&&(!mask(ev.button)||!(ev.buttons&mask(ev.button))||(role!=='orbit'&&ev.button!==0)))return;
    const ps=[...this.#pointers.values()],o=this.#orbit;
    let action='rotate';
    if(role==='orbit'){
      if(ps.some(p=>p.role!=='orbit'))return;
      if(ps.length>=2||(ps.length>0&&(ev.pointerType!=='touch'||ps[0].type!=='touch')))return;
      action=ev.button===2||ev.shiftKey||ev.ctrlKey||ev.metaKey?'pan':ev.button===1?'zoom':'rotate';
      if(action==='rotate'&&!o.rotate){if(ev.pointerType!=='touch')return;action='idle'} // leaned into a printer screen: one finger is the screen's
    }else if(ps.some(p=>p.role===role||p.role==='orbit'||(['look','drag'].includes(role)&&['look','drag'].includes(p.role))))return;
    if(role==='drag'||role==='orbit'){
      // Focus only follows a press on the 3D view itself (audit focus contract, item 6).
      this.el.focus({preventScroll:true});
    }
    ev.preventDefault();
    if(!this.surfaceLive())return;
    try{el.setPointerCapture(ev.pointerId);if(!el.hasPointerCapture(ev.pointerId))throw Error('capture failed')}
    catch{try{if(el.hasPointerCapture(ev.pointerId))el.releasePointerCapture(ev.pointerId)}catch{}return} // fail closed
    const p={role,el,type:ev.pointerType,buttonMask:mask(ev.button),x:ev.clientX,y:ev.clientY,sx:ev.clientX,sy:ev.clientY,action,applied:false};
    this.#pointers.set(ev.pointerId,p);
    if(action==='zoom')this.#pending.cursor=[ev.clientX,ev.clientY];
    if(role==='move'||role==='look')this.#stickValue(p);
    if(role==='up'||role==='down'||role==='sprint')el.setAttribute('aria-pressed','true');
    this.#intent();
  }
  #stickValue(p){
    // The Build 19 stick feel: 17% dead zone, a gentle curve, nub travel 12 px on a 52 px stick (scaled to the stick; the bigger nub still stays inside the ring).
    const r=p.el.getBoundingClientRect(),radius=Math.max(1,r.width*24/52);
    const dx=p.x-r.left-r.width/2,dy=p.y-r.top-r.height/2,len=Math.hypot(dx,dy),ratio=Math.min(1,len/radius);
    const amount=Math.max(0,(ratio-.17)/.83)**1.45,x=len?dx/len:0,y=len?dy/len:0,travel=r.width*12/52;
    (p.role==='move'?this.#els.moveNub:this.#els.lookNub).style.transform=`translate(${x*ratio*travel}px,${y*ratio*travel}px)`;
    if(p.role==='move')this.#move=[x*amount,-y*amount];else this.#look=[x*amount,y*amount];
  }
  #movePointer(ev){
    const p=this.#pointers.get(ev.pointerId);if(!p)return;
    if(!this.surfaceLive()||ev.pointerType!==p.type||(p.type!=='touch'&&!(ev.buttons&p.buttonMask))||!p.el.hasPointerCapture(ev.pointerId)){this.#end(ev.pointerId,true);return}
    ev.preventDefault();const dx=ev.clientX-p.x,dy=ev.clientY-p.y;
    if(!Number.isFinite(dx)||!Number.isFinite(dy)){this.#end(ev.pointerId,true);return}
    const o=this.#orbit,h=Math.max(1,this.el.clientHeight);
    const other=p.role==='orbit'?[...this.#pointers.values()].find(q=>q!==p&&q.role==='orbit'):null;
    if(other){
      // Two fingers: pinch = dolly toward the point between them, both fingers moving = pan (OrbitControls DOLLY_PAN).
      const before=Math.hypot(p.x-other.x,p.y-other.y),after=Math.hypot(ev.clientX-other.x,ev.clientY-other.y);
      if(before>3&&after>3)this.#pending.zoom+=Math.log(before/after)*o.zoomSpeed;
      this.#pending.cursor=[(ev.clientX+other.x)/2,(ev.clientY+other.y)/2];
      this.#pending.panX+=dx/2*o.panSpeed;this.#pending.panY+=dy/2*o.panSpeed;
    }else if(p.role==='orbit'){
      if(p.action==='pan'){this.#pending.panX+=dx*o.panSpeed;this.#pending.panY+=dy*o.panSpeed}
      else if(p.action==='zoom'){this.#pending.zoom+=dy*.01*o.zoomSpeed*LN095;this.#pending.cursor=[p.sx,p.sy]}
      else if(p.action==='rotate'&&o.rotate)this.#queueLook(dx,dy,2*Math.PI*o.rotateSpeed/h);
    }else if(p.role==='drag')this.#queueLook(dx,dy,p.type==='mouse'?this.dragLook.mouse:this.dragLook.touch);
    p.x=ev.clientX;p.y=ev.clientY;if(p.role==='move'||p.role==='look')this.#stickValue(p);
  }
  #end(id,cancel,quiet=false){
    const p=this.#pointers.get(id);if(!p)return;this.#pointers.delete(id);
    // Sticks stop at once. A drag that ends normally keeps the motion it already made (applied once on the next frame,
    // so a quick flick lands where the finger stopped, as OrbitControls did); a cancelled one is discarded. No inertia either way.
    if(p.role==='move'){this.#move=[0,0];this.#els.moveNub.style.transform=''}
    if(p.role==='look'){this.#look=[0,0];this.#els.lookNub.style.transform=''}
    if(cancel&&(p.role==='drag'||p.role==='orbit'))Object.assign(this.#pending,{yaw:0,pitch:0,panX:0,panY:0,zoom:0,cursor:null});
    if(p.role==='up'||p.role==='down'||p.role==='sprint')p.el.setAttribute('aria-pressed','false');
    // A quick tap on Up/Down (released before any frame moved it) still nudges the view one 5 cm step.
    if(!cancel&&!quiet&&(p.role==='up'||p.role==='down')&&!p.applied)this.#requestHeight(this.#eye+(p.role==='up'?.05:-.05),true);
    try{if(p.el.hasPointerCapture(id))p.el.releasePointerCapture(id)}catch{}
    if(cancel&&p.role==='orbit')for(const [other,q] of this.#pointers)if(q.role==='orbit')this.#end(other,false,true);
  }
  // Stop / Escape / lifecycle: every input to zero, pending height discarded, the applied height kept.
  reset(reason='manual'){
    if(this.#disposed)return;
    this.#epoch++;this.#keys.clear();this.#lease=null;this.#move=[0,0];this.#look=[0,0];this.#heightReq=null;this.#sprintSuppressed=false;
    Object.assign(this.#pending,{yaw:0,pitch:0,panX:0,panY:0,zoom:0,cursor:null});
    if(this.#slider.pointer!==null)this.#slider.stale=true; // a drag still in progress after Stop is ignored until released
    for(const id of [...this.#pointers.keys()])this.#end(id,false,true);
    if(this.#els.moveNub)this.#els.moveNub.style.transform='';if(this.#els.lookNub)this.#els.lookNub.style.transform='';
    this.#locked=false;locks.get(this.doc)?.cancel(this);
    if(reason==='stop'||reason==='escape')this.#motion=null;
    this.#lastReset=reason;this.#syncHeightUI();
  }
  stop(){this.reset('stop')}
  onLock(locked){if(this.#disposed)return;if(locked){for(const id of [...this.#pointers.keys()])this.#end(id,false,true);Object.assign(this.#pending,{yaw:0,pitch:0});this.#locked=true}else this.reset('lock loss/error')}
  setSuspended(v){if(this.#disposed)return;this.reset('suspend');this.#suspended=!!v;this.#syncUI()}
  setKeyProfile(profile){if(!['default','screen'].includes(profile))throw Error('Unknown key profile');if(profile!==this.#keyProfile){this.#keys.clear();this.#keyProfile=profile}}
  setOrbitLimits(limits){
    const o={...this.#orbit,...limits};
    if(!(o.minDistance>0&&o.maxDistance>=o.minDistance&&o.minPolarAngle>=0&&o.maxPolarAngle<=Math.PI&&o.minPolarAngle<=o.maxPolarAngle))throw Error('Invalid orbit limits');
    this.#orbit=o;
  }
  get orbitLimits(){return {...this.#orbit}}
  // Button press: the page decides what a mode switch means (SWEATSHOP: Walk starts at the walk spawn, Orbit at the whole-shop view).
  requestMode(mode){if(this.#disposed||this.#suspended)return this.#mode;return this.onModeRequest?this.onModeRequest(mode):this.setMode(mode)}
  setMode(mode,{pose}={}){
    if(this.#disposed||!['walk','orbit'].includes(mode))throw Error('Invalid mode or disposed');
    if(mode==='walk'&&!this.walkEnabled)return this.#mode;
    this.reset('mode switch');this.#motion=null;this.setMenuOpen(false);
    const changed=mode!==this.#mode;
    if(changed&&mode==='walk')this.#orbitRadius=this.#target.distanceTo(this.#camera.position); // remembered for the way back
    if(pose)this.#writePose(pose);
    if(mode==='walk'){
      if(pose?.eyeHeightMeters!==undefined)this.#eye=clamp(pose.eyeHeightMeters,this.eyeMin,this.eyeMax);
      else if(this.adapter.floorHeightAt){const f=this.adapter.floorHeightAt(this.#camera.position.x,this.#camera.position.z);if(Number.isFinite(f))this.#eye=clamp(this.#camera.position.y-f,this.eyeMin,this.eyeMax)}
      this.#walkTarget();
    }else if(!pose?.target){
      // No explicit orbit pose: keep the camera where it is and orbit a point on the line of sight at the distance the
      // last Orbit view had (no jump; an untouched Walk round trip returns the same target).
      const c=this.#camera,dist=clamp(changed?(this.#orbitRadius??3.5*this.units):this.#target.distanceTo(c.position),this.#orbit.minDistance*this.units,this.#orbit.maxDistance*this.units);
      this.#target.copy(c.position).addScaledVector(c.getWorldDirection(new this.#THREE.Vector3()),dist);
    }
    this.#mode=mode;this.#syncUI();
    if(changed)this.onMode?.(mode);
    return mode;
  }
  // Programmatic view (fly-to, whole-shop view, printer screen). Instant views are written now; others animate in update().
  // A view never changes the mode (Anthony, 20 Dec 2026: no button may switch Walk to Orbit). In Walk you stay where you
  // stand, at your eye height and lens, and turn to look at the view's target; in Orbit the camera flies as before.
  view({eye,target,fov},{instant=false,durationMs=480,lift=0}={}){
    const T=this.#THREE,to={eye:new T.Vector3().copy(eye),target:new T.Vector3().copy(target),fov:Number.isFinite(fov)?fov:this.#camera.fov};
    if(!finite(to.eye)||!finite(to.target)||to.eye.distanceTo(to.target)<1e-6)throw Error('Invalid view');
    Object.assign(this.#pending,{yaw:0,pitch:0,panX:0,panY:0,zoom:0,cursor:null});
    if(this.#mode==='walk'){
      const c=this.#camera,dir=to.target.clone().sub(c.position);
      if(dir.lengthSq()<1e-10){this.#motion=null;return}
      // Heading and pitch are turned separately (never a quaternion slerp, which would tilt the horizon part-way).
      const want=new T.Euler().setFromQuaternion(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(c.position,to.target,c.up)),'YXZ');
      const now=new T.Euler().setFromQuaternion(c.quaternion,'YXZ');
      const from={yaw:now.y,pitch:now.x},goal={yaw:now.y+Math.atan2(Math.sin(want.y-now.y),Math.cos(want.y-now.y)),pitch:clamp(want.x,-this.pitchLimit,this.pitchLimit)};
      if(instant){this.#motion=null;this.#setHeading(goal.yaw,goal.pitch);return}
      this.#motion={kind:'turn',start:this.clock(),durationMs:Math.max(1,durationMs),from,to:goal};
      return;
    }
    if(instant){this.#motion=null;this.#writePose(to);return}
    const c=this.#camera;
    this.#motion={start:this.clock(),durationMs:Math.max(1,durationMs),lift:Number.isFinite(lift)?lift:0,
      from:{eye:c.position.clone(),target:this.#target.clone(),fov:c.fov},to};
  }
  cancelView(){this.#motion=null}
  #writePose({eye,target,fov,position}){
    const c=this.#camera,p=eye??position;
    if(p)c.position.copy(p);
    if(Number.isFinite(fov)&&fov!==c.fov){c.fov=fov;c.updateProjectionMatrix()}
    if(target){this.#target.copy(target);c.lookAt(this.#target)}
    c.updateMatrixWorld(true);this.#counters.poseWrites++;
  }
  // External producer (gamepad etc.): explicitly armed; invalidated on any reset or expiry. Unused in SWEATSHOP.
  acquireExternal(source,ttlMs=200){
    if(!this.keyboardOwned()||this.#mode!=='walk'||typeof source!=='string'||!source||!Number.isFinite(ttlMs)||ttlMs<50||ttlMs>1000)throw Error('Cannot arm external source');
    if(this.#lease&&this.#lease.until>this.clock())throw Error('External source already armed');
    const token=Object.freeze({source,epoch:this.#epoch});this.#lease={token,ttlMs,until:this.clock()+ttlMs,seq:-1,x:0,z:0};return token;
  }
  setExternal(token,seq,x,z){
    const l=this.#lease;if(!l||l.token!==token||!this.keyboardOwned()||this.clock()>=l.until||!Number.isSafeInteger(seq)||seq<=l.seq||![x,z].every(Number.isFinite))return false;
    [l.x,l.z]=norm(x,z);l.seq=seq;l.until=this.clock()+l.ttlMs;return true;
  }
  releaseExternal(token){if(this.#lease?.token===token)this.#lease=null}
  #held(action){for(const a of this.#keys.values())if(a===action)return true;return false}
  #heldPointer(role){for(const p of this.#pointers.values())if(p.role===role)return true;return false}
  #planar(){
    if(this.#lease&&this.clock()>=this.#lease.until)this.#lease=null;
    if(this.#heldPointer('move'))return this.#move.slice();
    const x=Number(this.#held('right'))-Number(this.#held('left')),z=Number(this.#held('fwd'))-Number(this.#held('back')); // aliases OR'd, opposites cancel
    if(x||z)return norm(x,z);
    if(this.#lease)return [this.#lease.x,this.#lease.z];
    return [0,0];
  }
  #vertical(){return Number(this.#held('up')||this.#heldPointer('up'))-Number(this.#held('down')||this.#heldPointer('down'))}
  #sprinting(){return this.sprintEnabled&&!this.#sprintSuppressed&&(this.#held('sprint')||this.#heldPointer('sprint'))}
  #anyInput(){return this.#pointers.size||this.#keys.size||this.#lease||this.#locked||this.#heightReq||Object.values(this.#pending).some(v=>v&&v!==null&&(typeof v!=='object'))}
  // Exactly one caller per frame: monotonic frame number, dt in seconds. A duplicate frame throws.
  update(frame,dt){
    if(this.#disposed)return;
    if(!Number.isFinite(frame)||frame<=this.#lastFrame||!Number.isFinite(dt)||dt<0)throw Error('Invalid/duplicate camera frame');
    this.#lastFrame=frame;this.#count++;
    if(!this.surfaceLive()){if(this.#anyInput())this.reset('inactive');return}
    if(this.#keys.size&&!this.keyboardOwned())this.#keys.clear();
    if(dt>.25){
      // A long gap (tab in the background, a stalled phone): never replay it. Keys and queued deltas are dropped
      // (a key-up may have been missed); a finger still on a stick stays valid and simply continues next frame.
      this.#keys.clear();this.#heightReq=null;this.#lease=null;Object.assign(this.#pending,{yaw:0,pitch:0,panX:0,panY:0,zoom:0,cursor:null});
      this.#lastReset='long frame';
      if(this.#motion)this.#advanceMotion(); // a fly-to runs on the clock, so it still finishes on a slow device
      return;
    }
    if(this.#motion){
      // As Build 19 (OrbitControls off during a fly-to): motion from a gesture that began before the fly is dropped,
      // not saved up and applied as a jump when the fly ends. A new press, wheel or key cancels the fly (#intent).
      Object.assign(this.#pending,{yaw:0,pitch:0,panX:0,panY:0,zoom:0,cursor:null});
      this.#advanceMotion();return;
    }
    if(this.#mode==='walk')this.#walk(dt);else this.#orbitStep(dt);
    this.#syncHeightUI();
  }
  #advanceMotion(){
    const m=this.#motion,n=clamp((this.clock()-m.start)/m.durationMs,0,1),u=n*n*(3-2*n),T=this.#THREE;
    if(m.kind==='turn'){
      // Walk: only the heading turns; position, eye height and lens stay. A mode switch or any input cancels it.
      if(this.#mode!=='walk'){this.#motion=null;return}
      this.#setHeading(m.from.yaw+(m.to.yaw-m.from.yaw)*u,m.from.pitch+(m.to.pitch-m.from.pitch)*u);
      if(n>=1)this.#motion=null;return;
    }
    if(this.#mode==='walk'){this.#motion=null;return}
    const eye=m.from.eye.clone().lerp(m.to.eye,u);eye.y+=Math.sin(Math.PI*u)*m.lift;
    this.#writePose({eye,target:m.from.target.clone().lerp(m.to.target,u),fov:T.MathUtils.lerp(m.from.fov,m.to.fov,u)});
    if(n>=1)this.#motion=null;
  }
  #setHeading(yaw,pitch){const c=this.#camera;c.quaternion.setFromEuler(new this.#THREE.Euler(pitch,yaw,0,'YXZ'));c.updateMatrixWorld(true);this.#walkTarget();this.#counters.poseWrites++}
  // In Walk the target is the point 1 m ahead of the eye (as Build 19 kept it), so code that reads it gets the view direction.
  #walkTarget(){const c=this.#camera;this.#target.set(0,0,-1).applyQuaternion(c.quaternion).add(c.position)}
  #walk(dt){
    const T=this.#THREE,c=this.#camera,P=this.#pending;
    const lookX=P.yaw+this.#look[0]*this.lookStick.yaw*dt,lookY=P.pitch+this.#look[1]*this.lookStick.pitch*dt;
    P.yaw=0;P.pitch=0;P.panX=0;P.panY=0;P.zoom=0;P.cursor=null;
    const eu=new T.Euler().setFromQuaternion(c.quaternion,'YXZ');
    if(lookX||lookY){eu.set(clamp(eu.x-lookY,-this.pitchLimit,this.pitchLimit),eu.y-lookX,0,'YXZ');c.quaternion.setFromEuler(eu)}
    const [x,z]=this.#planar(),v=this.heightEnabled?this.#vertical():0,req=this.#heightReq;this.#heightReq=null;
    const fromEye=this.#eye;
    let wantEye=fromEye;
    if(req&&req.epoch===this.#epoch)wantEye=req.value;
    else if(v)wantEye=clamp(fromEye+v*this.heightSpeed*dt,this.eyeMin,this.eyeMax);
    if(!x&&!z&&wantEye===fromEye){if(req&&req.final)this.#counters.heightCommits++;if(lookX||lookY){c.updateMatrixWorld(true);this.#walkTarget()}return}
    const speed=this.speed*this.units*(this.#sprinting()?this.sprintMultiplier:1); // sprint OFF: always x1
    const forward=new T.Vector3(-Math.sin(eu.y),0,-Math.cos(eu.y)),right=new T.Vector3(Math.cos(eu.y),0,-Math.sin(eu.y));
    // Planar and vertical movement go through the scene's swept floor/collision resolver together, in bounded sub-steps.
    // A height-only change goes through it too (audit P1-b).
    const steps=Math.max(1,Math.ceil(dt/(1/120)-1e-9));let eye=fromEye;
    for(let i=1;i<=steps;i++){
      const step=dt/steps,prev=c.position.clone(),next=prev.clone().addScaledVector(forward,z*speed*step).addScaledVector(right,x*speed*step);
      const request=fromEye+(wantEye-fromEye)*i/steps;
      let r;this.#counters.resolverCalls++;
      try{r=this.adapter.resolveWalk({previous:prev,proposed:next,requestedEyeHeightMeters:request,dt:step,unitsPerMeter:this.units})}
      catch(err){this.reset('resolver exception');throw err}
      if(!r||!finite(r.position)||!Number.isFinite(r.eyeHeightMeters)){this.reset('invalid resolver output');return}
      c.position.copy(r.position);eye=r.eyeHeightMeters;
    }
    this.#eye=eye;c.updateMatrixWorld(true);this.#walkTarget();
    if(v&&!req)for(const p of this.#pointers.values())if(p.role==='up'||p.role==='down')p.applied=true;
    if(req){if(req.final)this.#counters.heightCommits++;else this.#counters.heightApplies++}
  }
  #orbitStep(dt){
    const T=this.#THREE,c=this.#camera,P=this.#pending,o=this.#orbit;
    const yaw=P.yaw,pitch=P.pitch,panX=P.panX,panY=P.panY,zoom=clamp(P.zoom,-4,4),cursor=P.cursor;
    P.yaw=0;P.pitch=0;P.panX=0;P.panY=0;P.zoom=0;P.cursor=null;
    let kx=0,kz=0,lift=0,screenZoom=0;
    if(this.#keyProfile==='screen')screenZoom=Number(this.#held('zoomIn'))-Number(this.#held('zoomOut'));
    else{[kx,kz]=norm(Number(this.#held('right'))-Number(this.#held('left')),Number(this.#held('fwd'))-Number(this.#held('back')));lift=this.heightEnabled?this.#vertical():0}
    if(!yaw&&!pitch&&!panX&&!panY&&!zoom&&!kx&&!kz&&!lift&&!screenZoom)return; // nothing to do: the pose is left exactly as it is
    const target=this.#target.clone(),pos=c.position.clone(),min=o.minDistance*this.units,max=o.maxDistance*this.units;
    // 1. rotate (OrbitControls r180: 2*pi*pixels/clientHeight*rotateSpeed), polar limits, makeSafe
    const sphere=new T.Spherical().setFromVector3(pos.clone().sub(target));
    sphere.theta-=yaw;sphere.phi=clamp(sphere.phi-pitch,o.minPolarAngle,o.maxPolarAngle);sphere.makeSafe();
    // 2. pan in screen space (right/up columns of the camera), scaled like OrbitControls
    if(panX||panY){
      const td=sphere.radius*Math.tan(T.MathUtils.degToRad(c.fov)/2),h=Math.max(1,this.el.clientHeight);
      target.addScaledVector(new T.Vector3().setFromMatrixColumn(c.matrix,0),-2*panX*td/h).addScaledVector(new T.Vector3().setFromMatrixColumn(c.matrix,1),2*panY*td/h);
    }
    // 3. keyboard slide across the floor (heading-relative) and lift
    if(kx||kz){
      const fwd=target.clone().sub(pos);fwd.y=0;if(fwd.lengthSq()<1e-8)fwd.set(0,0,-1);fwd.normalize();
      const right=fwd.clone().cross(new T.Vector3(0,1,0)).normalize(),speed=Math.max(.5,sphere.radius*.45)*this.units;
      const move=right.multiplyScalar(kx*dt*speed).addScaledVector(fwd,kz*dt*speed),b=o.slideBounds;
      if(b){move.x=clamp(target.x+move.x,b.minX,b.maxX)-target.x;move.z=clamp(target.z+move.z,b.minZ,b.maxZ)-target.z}
      target.add(move);
    }
    if(lift){const want=clamp(target.y+lift*Math.max(this.heightSpeed,sphere.radius*.2)*this.units*dt,o.liftTargetY[0],o.liftTargetY[1]);target.y=want}
    // 4. dolly: toward the cursor/fingers (zoomToCursor), else along the view line; + and - while a screen is open
    let scale=Math.exp(zoom);if(screenZoom)scale*=Math.exp(-screenZoom*dt*1.15);
    let next;
    if(scale!==1&&cursor&&o.zoomToCursor){
      sphere.radius=clamp(sphere.radius,min,max);
      next=new T.Vector3().setFromSpherical(sphere).add(target);
      c.position.copy(next);c.lookAt(target);c.updateMatrixWorld(true);
      const rect=this.el.getBoundingClientRect(),nx=(cursor[0]-rect.left)/Math.max(1,rect.width)*2-1,ny=-(cursor[1]-rect.top)/Math.max(1,rect.height)*2+1;
      const dir=new T.Vector3(nx,ny,1).unproject(c).sub(c.position).normalize();
      const prevR=sphere.radius,newR=clamp(prevR*scale,min,max);
      next.addScaledVector(dir,prevR-newR);
      c.position.copy(next);c.updateMatrixWorld(true);
      target.set(0,0,-1).transformDirection(c.matrix).multiplyScalar(newR).add(next);
    }else{
      sphere.radius=clamp(sphere.radius*scale,min,max);
      next=new T.Vector3().setFromSpherical(sphere).add(target);
    }
    if(lift&&next.y<o.minCameraY){const d=o.minCameraY-next.y;next.y+=d;target.y+=d} // raising/lowering never puts the eye under the floor
    let resolved=next;
    if(this.adapter.resolveOrbit){try{resolved=this.adapter.resolveOrbit({previous:pos,proposed:next.clone(),target:target.clone(),unitsPerMeter:this.units})}catch(err){this.reset('resolver exception');throw err}}
    const d=resolved?.distanceTo?.(target);
    if(!finite(resolved)||!finite(target)||!(d>=min*(1-1e-9)&&d<=max*(1+1e-9))){c.position.copy(pos);c.lookAt(this.#target);c.updateMatrixWorld(true);this.reset('invalid orbit result');return}
    c.position.copy(resolved);this.#target.copy(target);c.lookAt(target);c.updateMatrixWorld(true);
  }
  state(){
    return {version:RIG_VERSION,mode:this.#mode,activePointers:[...this.#pointers.keys()],pointerRoles:[...this.#pointers.values()].map(p=>p.role),
      keys:[...this.#keys.keys()],keyActions:[...this.#keys.values()],move:this.#move.slice(),look:this.#look.slice(),
      pending:[this.#pending.yaw,this.#pending.pitch,this.#pending.panX,this.#pending.panY,this.#pending.zoom],
      external:!!this.#lease,locked:this.#locked,epoch:this.#epoch,frameCount:this.#count,position:this.#camera.position.toArray(),
      quaternion:this.#camera.quaternion.toArray(),target:this.#target.toArray(),fov:this.#camera.fov,eyeHeightMeters:this.#eye,
      heightRequestPending:!!this.#heightReq,menuOpen:this.menuIsOpen,menuItems:(this.#els.menuItems??[]).length,sliderValue:Number(this.#els.range?.value),sliderText:this.#els.out?.textContent??'',
      sprintEnabled:this.sprintEnabled,sprinting:this.#sprinting(),suspended:this.#suspended,keyProfile:this.#keyProfile,
      animating:!!this.#motion,lastReset:this.#lastReset,...this.#counters};
  }
  dispose(){
    if(this.#disposed)return;this.reset('dispose');this.#disposed=true;this.#ac.abort();this.#resizeObs?.disconnect();
    const e=this.#els;
    if(e.host){
      for(const i of e.menuItems??[]){if(i.role===null)i.node.removeAttribute('role');else i.node.setAttribute('role',i.role);if(i.parent?.isConnected)i.parent.insertBefore(i.node,i.next?.parentNode===i.parent?i.next:null);else i.node.remove()}
      for(const n of [e.bar,e.extraRow,e.menu])n?.remove();
      for(const n of e.hostSaved.children)if(!n.isConnected)e.host.append(n); // extras go back where they came from
      if(e.hostSaved.cls===null)e.host.removeAttribute('class');else e.host.setAttribute('class',e.hostSaved.cls);
      delete e.host.dataset.rigMode;e.ownHost?.remove();
    }
    const restore=(el,key,val)=>val===null?el.removeAttribute(key):el.setAttribute(key,val);
    restore(this.el,'style',this.#saved.canvas);restore(this.container,'style',this.#saved.container);restore(this.el,'tabindex',this.#saved.tab);
    restore(this.el,'aria-label',this.#saved.label);restore(this.el,'data-rig-owned',this.#saved.owned);
    owners.delete(this.#camera);surfaces.delete(this.el);surfaces.delete(this.container);
  }
}
