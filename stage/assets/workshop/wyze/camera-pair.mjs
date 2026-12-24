import {attachSkyViewLive} from './skyview-live.mjs';
import {menuIcon} from './wyze-bulbcam-panel.mjs';
import {MENU} from './wyze-bulbcam-device.mjs';

// The camera route never depends on the WebGL scene. Keep each video in its original
// media element across rotation, zoom and swaps so HLS/MP4 playback can continue.
const bulbIcon=`<svg class="bulb" viewBox="0 0 20 32" aria-hidden="true"><g stroke="#939597" stroke-width=".8" fill="#fafafa"><path d="M8 1h4v2H8z" fill="#797b7c"/><path d="M5 8q0-3 4-5h2q4 2 4 5v17q0 5-5 5t-5-5z"/><path d="M5 8h10M5 19h10M5 21h10"/><rect x="6" y="22" width="8" height="8" rx="2.5" fill="#626465"/><circle cx="10" cy="26" r="2.2" fill="#161616"/></g></svg>`;
const names=['Wyze Bulb Cam','Sky Cam 2'];
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const glyph=path=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const swap=glyph('M3 7h17l-4-4m5 14H4l4 4'),back=glyph('M10 5l-7 7 7 7M3 12h18'),expand=glyph('M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5');

export function createCameraPair(app,simulate){
  const host=document.createElement('section');
  host.id='shopCams';host.hidden=true;host.setAttribute('aria-label','Shop cameras');
  app.insertBefore(host,document.getElementById('workflow'));
  const root=host.attachShadow({mode:'open'}),q=s=>root.querySelector(s);
  root.innerHTML=`<style>*{box-sizing:border-box}
[hidden]{display:none!important}
:host{display:block;font:14px system-ui;color:#fff;--safe:max(8px,env(safe-area-inset-top));--left:max(9px,env(safe-area-inset-left));--right:max(9px,env(safe-area-inset-right))}
button,a{color:inherit;font:600 14px system-ui;cursor:pointer;touch-action:manipulation}
button{display:flex;align-items:center;justify-content:center;gap:5px;background:#10201fea;border:none;border-radius:12px;min-height:44px;padding:0 12px}
button:focus-visible{outline:2px solid #7ff7d5;outline-offset:-3px}
svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.85;stroke-linecap:round;stroke-linejoin:round}
.pair{position:absolute;inset:0;display:flex;flex-direction:column;gap:2px;overflow:hidden}
.pair.flip{flex-direction:column-reverse}
.tile{position:relative;min-height:0;min-width:0;flex:1;overflow:hidden;background:#10191a}
.wbc-video,.touch{position:absolute;inset:0;overflow:hidden}
.touch{width:100%;height:100%;touch-action:none;background:transparent;cursor:zoom-in}
.single .touch{cursor:grab}
.wbc-video :is(img,video){position:absolute;top:50%;left:50%;width:var(--w);height:var(--h);transform:var(--pose);pointer-events:none}
.wbc-livebar{position:absolute;left:5%;right:5%;top:50%;transform:translateY(-50%);text-align:center;z-index:2;pointer-events:none}
.wbc-livebar a,.retry{display:flex;margin:12px auto 0;min-height:44px;align-items:center;justify-content:center;color:#142c26;background:#c5efdc;border-radius:11px;width:max-content;padding:0 16px;pointer-events:auto;text-decoration:none}
.retry{position:absolute;top:54%;left:50%;transform:translateX(-50%);z-index:2}
.ready .wbc-livebar{display:none}
.name,.swap,.head,.foot,.toast{position:absolute;z-index:3}
.name{pointer-events:none;bottom:0;left:0;right:0;display:flex;align-items:center;gap:10px;padding:0 max(14px,env(safe-area-inset-right)) 0 max(15px,env(safe-area-inset-left));height:36px;background:#fafafaf5;color:#505050;font:400 15px/1.1 -apple-system,BlinkMacSystemFont,Roboto,Arial,sans-serif}
.name .bulb{width:19px;height:27px;stroke:none}
.name small{color:#505050;font-size:11px;font-weight:400;background:#ececed;padding:4px 7px;margin-left:auto;border-radius:4px;display:flex;gap:5px;align-items:center}
.name small:before{content:"";width:5px;height:5px;background:#96999a;border-radius:50%}
.name small.live:before{background:#de4927}
.swap{top:calc(var(--safe) - 6px);right:calc(var(--right) - 6px);width:44px;background:none;padding:0}
.swap svg{width:32px;height:32px;background:#08191bd9;transform:rotate(90deg);border-radius:50%;padding:6px}
.head,.foot{left:0;right:0;padding:var(--safe) var(--right) 16px var(--left);display:none;align-items:center;gap:4px;pointer-events:none}
.head{top:0;justify-content:space-between;background:linear-gradient(#020909ad,transparent);text-shadow:0 1px 4px #000}
.head b{font-size:clamp(12px,4vw,17px)}
.head button,.foot button,.menu{pointer-events:auto}
.foot{bottom:0;flex-direction:column;background:linear-gradient(transparent,#0006);padding:12px var(--right) max(8px,env(safe-area-inset-bottom)) var(--left)}
.row,.actions,.caption,.albumTitle{display:flex;gap:5px;align-items:center;justify-content:center}
.row button{min-width:44px;padding:0 10px}
.row output{font-weight:700;background:#051211bf;padding:6px 9px;border-radius:10px;min-width:44px;text-align:center}
.single .head,.single .foot{display:flex}
.single .name,.single .swap,.quiet .foot,.quiet .head{display:none}
.single.quiet .head{display:flex;background:none}
.quiet .head :is(b,.next){visibility:hidden}
.quiet .head .back{opacity:.72}
.menu{width:min(100%,480px);padding:7px;border-radius:15px;background:#13191bf5}
.actions{display:grid;grid-template-columns:repeat(5,minmax(0,1fr))}
.actions button{min-height:54px;background:#263031;flex-direction:column;font-size:11px;padding:2px;line-height:1.1}
.actions button svg{height:22px;width:22px}
.actions [aria-disabled=true]{color:#a0abae;background:#1c2325}
.caption{font-size:11px;color:#ccdada;margin-top:5px}
.caption button{font-size:12px;color:#8bf5da;min-height:38px;padding:0 6px}
.tools[aria-expanded=true]{color:#102420;background:#93ecda}
.recording [data-menu="Record"]{color:#ff938d}
.recording .head b:after{content:" ● REC";color:#ff938d;font-size:11px}
.toast{left:50%;top:30%;transform:translate(-50%,-50%);background:#0c181af2;padding:9px 14px;max-width:95%;width:max-content;border-radius:9px;pointer-events:none}
dialog{color:white;background:#111b1c;border:1px solid #3c5050;border-radius:14px;width:min(480px,96%);max-height:80dvh;padding:12px}
dialog::backdrop{background:#0009}
.albumTitle{justify-content:space-between;position:sticky;top:-12px;background:#111b1c;z-index:1}
.items :is(img,video){width:100%;display:block;margin:10px 0}.items a{color:#a6f3df;display:block;padding:6px}
@media(orientation:landscape){
 .pair{flex-direction:row}.pair.flip{flex-direction:row-reverse}
 
 .menu{width:min(100%,700px)}
 .actions{grid-template-columns:repeat(10,minmax(0,1fr))}
 .foot{padding-top:0}.head{padding-bottom:0}
}
@media(max-width:360px){button{padding:0 8px}.row{gap:3px}.row button{padding:0 7px}.row output{padding:4px}.head button{font-size:12px}}

</style>
    <div class="pair">
      ${names.map((n,i)=>`<div class="tile" data-i="${i}">
        <div class="wbc-video"></div>
        <button class="touch" aria-label="Enlarge ${n}"></button>
        <span class="name">${bulbIcon}${n}<small>Connecting</small></span>
        <button class="retry">Retry</button>
      </div>`).join('')}
      <button class="swap" aria-label="Swap cameras">${swap}</button>
      <div class="head"><button class="back">${back}Both</button><b></b><button class="next">Switch ${swap}</button></div>
      <div class="foot"><div class="menu" hidden></div>
      <div class="row"><button data-fit>Fit</button><button data-zoom="-1" aria-label="Zoom out">−</button><output></output><button data-zoom="1" aria-label="Zoom in">+</button><button class="tools" aria-expanded="false">${menuIcon('Reorder')} Controls</button></div></div>
      <div class="toast" role="status" hidden></div>
      <dialog aria-label="Local album"><div class="albumTitle"><b>Album · this visit</b><button class="close">Done</button></div><div class="items"></div></dialog>
    </div>`;
  const pair=q('.pair'),menu=q('.menu'),album=q('dialog'),tools=q('.tools');
  const tiles=Array.from(root.querySelectorAll('.tile'));
  const live=tiles.map((tile,i)=>attachSkyViewLive(tile,{name:names[i],simulation:false,base:new URL(i?'../cam/2':'../cam',import.meta.url).href}));
  let open=-1,enabled=false,flip=false,auto=false,hist=false,timer,toastTimer,rec=null,albumItems=[],session=0;
  const state=tiles.map((tile,i)=>({tile,i,z:1,x:0,y:0,bias:i?.5:.32,points:new Map()}));
  const landscape=matchMedia('(orientation:landscape) and (max-height:600px)');
  const tell=text=>{clearTimeout(toastTimer);q('.toast').textContent=text;q('.toast').hidden=false;toastTimer=setTimeout(()=>q('.toast').hidden=true,3200)};
  const label=()=>{q('.head b').textContent=open<0?'':names[open]+(tiles[open].querySelector('.wbc-video').dataset.preview==='true'?' · Preview':'')};
  const reveal=()=>{
    clearTimeout(timer);pair.classList.remove('quiet');
    if(open>=0&&menu.hidden&&!rec)timer=setTimeout(()=>{if(!root.activeElement?.matches(':focus-visible'))pair.classList.add('quiet')},3800)
  };
  function apply(s){
    const {tile}=s,w=tile.clientWidth,h=tile.clientHeight;if(!w||!h)return;
    const sw=Math.min(w,h*16/9),sh=sw*9/16;
    s.fill=Math.max(w/sw,h/sh);const z=s.fit?1:s.scale||s.fill;
    s.z=z;s.dx=Math.max(0,(sw*z-w)/2);s.dy=Math.max(0,(sh*z-h)/2);
    s.x=clamp(s.x??(1-2*s.bias)*s.dx,-s.dx,s.dx);s.y=clamp(s.y,-s.dy,s.dy);
    const css=tile.style;
    css.setProperty('--w',sw+'px');css.setProperty('--h',sh+'px');
    css.setProperty('--pose',`translate(-50%,-50%) translate(${s.x}px,${s.y}px) scale(${z})`);
    if(s.i===open){q('output').value=+z.toFixed(1)+'×';q('[data-fit]').textContent=s.fit?'Fill':'Fit'}
  }
  function reset(s,fit=false){s.points.clear();s.x=null;s.y=0;s.fit=fit;s.scale=0;s.gesture=null;s.start=null;apply(s)}
  function zoom(s,val,x=0,y=0){
    const z=clamp(val,1,Math.max(8,s.fill));s.fit=z===1;s.scale=z;
    s.x=x-(x-s.x)*z/s.z;s.y=y-(y-s.y)*z/s.z;apply(s);reveal()
  }
  function controls(on){
    menu.hidden=!on;tools.setAttribute('aria-expanded',String(on));reveal()
  }
  function populate(){
    const list=MENU;
    const local=['Take Photo','Record','Album','Reorder'];
    menu.innerHTML=`<div class="actions">${list.map(k=>`<button data-menu="${k}" ${local.includes(k)?'':'aria-disabled="true"'}>${menuIcon(k)}${k}</button>`).join('')}</div>
      <div class="caption">Dimmed controls need the Wyze app. ${open===0?'<button class="simulate">Try simulation</button>':''}</div>`;
  }
  function focus(i,rotated=false){
    if(open<0){
      try{history.pushState({cameraPair:true},'',location.href);hist=true}catch{}
    }
    if(open!==i)finishRecording();
    q('.toast').hidden=true;open=i;auto=rotated;label();populate();controls(false);
    pair.classList.add('single');app.toggleAttribute('data-camera-full',true);
    for(const s of state){
      s.tile.hidden=s.i!==i;
      s.tile.querySelector('.touch').setAttribute('aria-label','Show or hide controls');
      if(s.i===i)reset(s,landscape.matches)
    }
    q('.back').focus({preventScroll:true});
  }
  function both(popped=false){
    if(open<0)return;
    const last=open;open=-1;auto=false;q('.toast').hidden=true;finishRecording();controls(false);album.close();
    pair.classList.remove('single','quiet');app.removeAttribute('data-camera-full');
    for(const s of state){
      s.tile.hidden=false;s.tile.querySelector('.touch').setAttribute('aria-label','Enlarge '+names[s.i]);reset(s)
    }
    if(!popped&&hist&&history.state?.cameraPair)history.back();hist=false;
    if(enabled)tiles[last].querySelector('.touch').focus({preventScroll:true});
  }
  function orientation(){
    if(!enabled)return;
    if(landscape.matches&&open<0)focus(flip?1:0,true);
    else if(!landscape.matches&&auto)both();
    else if(open>=0){reset(state[open],landscape.matches);reveal()}
  }
  landscape.addEventListener('change',orientation);
  window.addEventListener('popstate',()=>{if(open>=0)both(true)});
  const resize=new ResizeObserver(()=>{for(const s of state)if(!s.tile.hidden)apply(s)});
  for(const s of state){
    const {tile,i,points}=s,btn=tile.querySelector('.touch'),box=tile.querySelector('.wbc-video');
    resize.observe(tile);
    const status=()=>{
      const msg=box.querySelector('.wbc-skylive-msg').textContent;
      tile.querySelector('.retry').hidden=box.classList.contains('wbc-is-live')||!box.querySelector('a').hidden||!/offline|dropped|connection|waiting/i.test(msg);
      const ok=box.classList.contains('wbc-is-live');
      tile.classList.toggle('ready',ok);
      const badge=tile.querySelector('.name small');
      const preview=box.dataset.preview==='true';
      const text=preview?'Preview':ok?(live[i].mode()==='video'?'Live':'Frames'):!box.querySelector('a').hidden?'Private':tile.querySelector('.retry').hidden?'Connecting':/waiting/i.test(msg)?'Waiting':'Offline';
      if(badge.textContent!==text)badge.textContent=text;
      badge.classList.toggle('live',text==='Live');
      if(open===i)label();
    };
    new MutationObserver(status).observe(box,{childList:true,attributes:true,subtree:true,characterData:true});status();
    const coords=e=>{const r=btn.getBoundingClientRect();return [e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2]};
    const pinch=()=>{const [a,b]=points.values();return {x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,d:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))}};
    btn.onpointerdown=e=>{
      if(points.size>1||e.button!==0)return;
      const p=coords(e);btn.setPointerCapture(e.pointerId);points.set(e.pointerId,p);
      if(points.size===1){s.moved=false;s.start={p,x:s.x,y:s.y}}
      else{s.moved=true;s.gesture={...pinch(),z:s.z,tx:s.x,ty:s.y}}
    };
    btn.onpointermove=e=>{
      if(!points.has(e.pointerId))return;const p=coords(e);points.set(e.pointerId,p);
      if(points.size===2){
        const g=pinch(),a=s.gesture;s.fit=false;s.scale=clamp(a.z*g.d/a.d,1,8);
        s.x=g.x-(a.x-a.tx)*s.scale/a.z;s.y=g.y-(a.y-a.ty)*s.scale/a.z;
      }else if(s.start){
        const a=s.start,dx=p[0]-a.p[0],dy=p[1]-a.p[1];
        if(!s.moved&&Math.hypot(dx,dy)<6)return;
        s.moved=true;s.x=a.x+dx;s.y=a.y+dy;
      }
      apply(s);reveal()
    };
    btn.onpointercancel=btn.onpointerup=e=>{
      points.delete(e.pointerId);s.start=points.size?{p:points.values().next().value,x:s.x,y:s.y}:null;
      if(s.moved&&s.dx>0)s.bias=(1-s.x/s.dx)/2
    };
    btn.onclick=e=>{
      if(s.moved&&e.detail)return;
      if(open<0){focus(i);return}
      if(e.detail===2){reset(s,!s.fit);reveal();return}
      if(!menu.hidden){controls(false);return}
      if(pair.classList.contains('quiet'))reveal();else pair.classList.add('quiet')
    };
    btn.onwheel=e=>{if(open>=0){e.preventDefault();zoom(s,s.z*Math.exp(-e.deltaY*.002),...coords(e))}};
    tile.querySelector('.retry').onclick=()=>live[i].retry();
  }
  q('.swap').onclick=()=>{flip=!flip;pair.classList.toggle('flip',flip)};
  q('.back').onclick=()=>both();q('.next').onclick=()=>focus(1-open,auto);
  q('[data-fit]').onclick=()=>{const s=state[open];reset(s,!s.fit);reveal()};
  for(const b of root.querySelectorAll('[data-zoom]'))b.onclick=()=>zoom(state[open],state[open].z+Number(b.dataset.zoom));
  tools.onclick=()=>controls(menu.hidden);
  root.addEventListener('keydown',e=>{
    if(open<0||album.open)return;
    reveal();
    if(e.key==='Escape'){e.preventDefault();if(!menu.hidden)controls(false);else both()}
    if(['+','=','-'].includes(e.key))zoom(state[open],state[open].z+(e.key==='-'?-1:1))
  });

  // Only save user-initiated captures in memory. No cloud uploads, account changes or simulated success.
  function add(blob,i){
    if(!blob?.size||!enabled)return;
    albumItems.unshift({url:URL.createObjectURL(blob),type:blob.type,name:names[i]});
    if(albumItems.length>8)URL.revokeObjectURL(albumItems.pop().url);
    tell('Saved in Album for this visit')
  }
  function source(i){
    const feed=live[i];if(feed.mode()==='video'&&feed.video.readyState>=2)return feed.video;
    if(feed.mode()==='still')return tiles[i].querySelector('img');
  }
  function canvasFor(media){
    const c=document.createElement('canvas');
    c.width=media.videoWidth||media.naturalWidth;c.height=media.videoHeight||media.naturalHeight;
    if(!c.width||!c.height)throw Error('waiting');return c
  }
  function photo(){
    const i=open,m=source(i),id=session;if(!m)return tell('Waiting for a picture');
    try{const c=canvasFor(m);c.getContext('2d').drawImage(m,0,0);c.toBlob(blob=>{if(id===session)add(blob,i)},'image/jpeg',.93)}
    catch{tell('Photo unavailable for this stream')}
  }
  function finishRecording(){
    if(!rec)return;const old=rec;rec=null;
    clearInterval(old.draw);clearTimeout(old.limit);
    if(old.r.state!=='inactive')old.r.stop();
    old.stream.getTracks().forEach(t=>t.stop());
    const b=q('[data-menu="Record"]');if(b)b.innerHTML=menuIcon('Record')+'Record';
    pair.classList.remove('recording');reveal()
  }
  function record(){
    if(rec){finishRecording();return}
    const i=open,m=source(i),id=session;
    if(!m)return tell('Waiting for a picture');
    if(!globalThis.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)return tell('Recording unavailable on this device');
    let stream;
    try{
      const c=canvasFor(m),ctx=c.getContext('2d'),chunks=[];
      if(c.width>1280){c.height=Math.round(1280*c.height/c.width);c.width=1280}
      const draw=()=>{const f=source(i);if(f)ctx.drawImage(f,0,0,c.width,c.height);else finishRecording()};
      draw();stream=c.captureStream(15);
      const r=new MediaRecorder(stream,{videoBitsPerSecond:1800000});
      r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
      r.onstop=()=>{if(id===session&&chunks.length)add(new Blob(chunks,{type:r.mimeType||chunks[0].type}),i)};
      r.onerror=()=>{finishRecording();tell('Recording stopped')};
      r.start();rec={r,stream,draw:setInterval(draw,67),limit:setTimeout(finishRecording,60000)};
      q('[data-menu="Record"]').innerHTML=menuIcon('Record')+'Stop';
      pair.classList.add('recording');tell('Silent clip · up to 60 seconds')
    }catch{stream?.getTracks().forEach(t=>t.stop());tell('Video recording unavailable here')}
  }
  function showAlbum(){
    const list=q('.items');list.textContent=albumItems.length?'':'No photos or clips yet.';
    for(const item of albumItems){
      const movie=item.type.startsWith('video'),media=document.createElement(movie?'video':'img');
      media.src=item.url;if(movie){media.controls=true;media.playsInline=true}
      const save=document.createElement('a');save.href=item.url;save.download=item.name+'-'+Date.now()+(movie?item.type.includes('mp4')?'.mp4':'.webm':'.jpg');
      save.textContent='Save · '+item.name;list.append(media,save)
    }
    album.showModal()
  }
  album.onclose=()=>q('.items').replaceChildren();q('.close').onclick=()=>album.close();
  menu.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.classList.contains('simulate')){both();simulate();return}
    const key=b.dataset.menu;
    if(key==='Take Photo')photo();else if(key==='Record')record();else if(key==='Album')showAlbum();
    else if(key==='Reorder'){flip=!flip;pair.classList.toggle('flip',flip);tell(names[flip?1:0]+' first')}
    else tell('Use the Wyze app for '+key)
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finishRecording()});
  return {show(on){
    if(on===enabled)return;enabled=on;host.hidden=!on;
    if(on){for(const f of live)f.start();orientation()}
    else{
      session++;both();clearTimeout(timer);q('.toast').hidden=true;
      for(const f of live)f.stop();album.close();for(const a of albumItems)URL.revokeObjectURL(a.url);albumItems=[];
    }
  }};
}
