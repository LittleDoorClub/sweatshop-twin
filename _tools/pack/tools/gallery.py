import json,shutil,os,base64
from pathlib import Path
k=Path(os.environ['V']);root=k/'release'
rows=json.loads(Path('taps.json').read_text())
notes=['Bambu touchscreen','Bambu touchscreen','Graboid sculptures ×4','Bambu touchscreen','Ornate frames ×3','ELEGOO touchscreen']
html="""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1,viewport-fit=cover"><title>SWEATSHOP · Six printer screens</title><style>
*{box-sizing:border-box}html,body{margin:0;background:#f2f6f8!important;color:#162b39!important;font:16px/1.45 -apple-system,BlinkMacSystemFont,system-ui,sans-serif}main{max-width:1160px;margin:auto;padding:26px 20px 50px}header,.row,nav,footer{display:flex;gap:12px;align-items:center;justify-content:space-between}header{flex-wrap:wrap;margin-bottom:21px}small{font-weight:700;letter-spacing:.09em;color:#17634d;font-size:12px}h1,h2,p{margin:0}h1{font-size:clamp(28px,4vw,40px);letter-spacing:-.05em;line-height:1.2;margin:6px 0}p{color:#485d68;font-size:15px}button,a{cursor:pointer;font:inherit;color:#145746;border-radius:12px;background:#e4f1ec;border:none;padding:10px 14px;font-weight:650;text-decoration:none;min-height:44px;touch-action:manipulation}button:focus-visible,a:focus-visible{outline:3px solid #009681}button:hover,a:hover{filter:brightness(.93)}.go{background:#105847;color:white}section{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}article,aside{min-width:0;background:#fff!important;border-radius:20px;padding:15px;border:1px solid #d9e3e7;box-shadow:0 2px 4px #172d3a08}h2{font-size:21px;letter-spacing:-.035em}article p{font-size:14px;margin:3px 0 12px}article small{letter-spacing:.035em;background:#eaf3f2;border-radius:6px;padding:3px 7px}.photo,img{display:block;width:100%;border-radius:12px}.photo{padding:0;background:#132821}.photo:hover{filter:none;outline:2px solid #149d83}article nav{margin-top:12px}nav button{flex:1}aside{margin-top:24px;display:grid;grid-template-columns:1fr 1fr;align-items:center;gap:22px}aside p{margin:10px 0}dialog{padding:0;border:none;border-radius:18px;background:white;color:#162b39;max-width:100%;max-height:100dvh;width:max-content}dialog::backdrop{background:#0c212ed6}dialog .row,footer{padding:7px 12px}dialog h2{font-size:18px}#stage{width:clamp(300px,calc((100dvh - 118px)*.4621),440px);max-width:100vw;height:calc(100dvh - 118px);position:relative;background:#f3f7f8;display:grid;place-items:center}#stage img{height:100%;width:100%;position:absolute;object-fit:contain;border-radius:0}#stage iframe{width:100%;height:100%;border:none;position:absolute;inset:0}body:has(dialog[open]){overflow:hidden}footer button{padding:8px 13px}dialog.live #stage{width:min(100vw,390px);height:min(844px,calc(100dvh - 58px))}dialog.live footer{display:none}#message{padding:16px}
@media(min-width:1360px){main{max-width:1760px}section{grid-template-columns:repeat(6,1fr);gap:10px}article{padding:10px}article h2{font-size:18px}article nav{gap:6px}article button{font-size:14px;padding:8px}article p{font-size:13px}aside{max-width:870px;margin:26px auto}}
@media(max-width:850px){section{grid-template-columns:repeat(2,1fr)}}@media(max-width:560px){main{padding:15px 10px}section{gap:9px}article{padding:7px;border-radius:13px}article h2{font-size:16px}article small{font-size:10px;padding:2px 4px}article .row{gap:2px}article p{font-size:12px;min-height:34px;margin-bottom:4px}article nav{gap:5px;margin-top:7px}article nav button{padding:4px;font-size:13px}aside{grid-template-columns:1fr}dialog{border-radius:0;margin:auto}#stage{width:100vw}header{gap:10px;margin-bottom:14px}header button,header a{flex:1;text-align:center;font-size:14px;padding:11px 6px}}
</style></head><body><main><header><div><small>SWEATSHOP &nbsp; / &nbsp; PRACTICE</small><h1>Six printer screens</h1><p>Tap a screenshot to enlarge it. Choose Try to use that printer in the simulation.</p></div><a href="#aisle">Vampire’s new position ↓</a><button class="go" id="all">All 7 printers</button></header><section>"""
for item,note in zip(rows,notes):
 id=item['id'];name=item['name'];model=item['model']
 html+=f'<article data-id="{id}"><div class="row"><h2>{name}</h2><small>{model}</small></div><p>{note}</p><button class="photo" aria-label="Enlarge {name}"><img src="{id}.png" alt="{name} screen after one tap"></button><nav><button class="zoom">Enlarge</button><button class="go try">Try ↗</button></nav></article>'
html+="""</section><aside id="aisle"><img src="aisle.png" alt="Vampire seen from the right aisle"><div><small>UPPER SHELF &nbsp; / &nbsp; GODZILLA-2</small><h2>Vampire now faces the aisle</h2><p>The bed and touchscreen face right. The feet stay on the shelf, and the moving bed clears the neighboring printers in the model.</p><p>The position is an estimate based on your arrow. The actual shop equipment hasn’t moved.</p><button class="go" id="view">Try Vampire ↗</button></div></aside>
<p style="margin:20px 0">These are captures of the local simulation. The camera tab uses saved images. Tap Printers in the twin to return to all seven.</p></main>
<dialog aria-labelledby="title"><div class="row"><h2 id="title"></h2><button id="close">✕ Close</button></div><div id="stage"></div><footer><button id="prev" aria-label="Previous printer">←</button><button class="go" id="play">Try</button><button id="next" aria-label="Next printer">→</button></footer></dialog>
<script>
const by=id=>document.getElementById(id),dialog=document.querySelector('dialog'),stage=by('stage'),cards=Array.from(document.querySelectorAll('article'));let i=0,timer;
function show(n,live=false){
 clearInterval(timer);i=(n+6)%6;const card=cards[i],name=n<0&&live?'All 7 printers':card.querySelector('h2').textContent;
 by('title').textContent=name;by('play').textContent='Try '+name;dialog.classList.toggle('live',live);
 stage.replaceChildren();if(!dialog.open)dialog.showModal();
 if(!live){stage.append(card.querySelector('img').cloneNode());return}
 const frame=document.createElement('iframe'),hint=document.createElement('p');hint.id='message';hint.textContent='Opening the simulation…';frame.title='Practice twin';frame.style.opacity=0;
 frame.src='/twin/index.html#printers';stage.append(hint,frame);let ticks=0;
 timer=setInterval(()=>{
 const w=frame.contentWindow,d=frame.contentDocument;
 if(++ticks>250){clearInterval(timer);hint.textContent='The twin did not finish loading. Close and try again.';return}
 if(w?.__b19Screens?.entries?.size!==7||d.querySelectorAll('.console-printer').length!==7)return;
 clearInterval(timer);if(n>=0)d.querySelector('[data-action="printer:'+card.dataset.id+'"]').click();frame.style.opacity=1;hint.remove();
 },100);
}
cards.forEach((card,n)=>{for(const b of card.querySelectorAll('button'))b.onclick=()=>show(n,b.classList.contains('try'))});
by('view').onclick=()=>show(0,true);by('all').onclick=()=>show(-1,true);by('play').onclick=()=>show(i,true);by('close').onclick=()=>dialog.close();
by('prev').onclick=()=>show(i-1);by('next').onclick=()=>show(i+1);
dialog.onclose=()=>{clearInterval(timer);stage.replaceChildren()};
dialog.onkeydown=e=>{if(!dialog.classList.contains('live')&&['ArrowLeft','ArrowRight'].includes(e.key))show(i+(e.key==='ArrowLeft'?-1:1))};
</script></body></html>"""
for name in [r['id'] for r in rows]+['aisle']:
 shutil.copy(name+'.png',root)
(root/'index.html').write_text(html)

