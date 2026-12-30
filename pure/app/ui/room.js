'use strict';
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],call=window.tea.action;
const paths={
 left:'M15 6l-6 6 6 6',right:'M9 6l6 6-6 6',minus:'M5 12h14',close:'M6 6l12 12M18 6L6 18',reset:'M4 11a8 8 0 1 1 2.3 7M4 5v6h6',
 size:'M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5M9 12h6m-3-3v6',
 drop:'M12 2C9 7 5 10 5 14a7 7 0 0 0 14 0c0-4-4-7-7-12ZM9 14q0 3 3 3',
 pin:'M9 3h10v3l-2 1v5l3 2v2H8v-2l3-2V7L9 6ZM14 16v6',
 mouse:'M4 3L20 11l-7 2-3 7ZM14 14l6 6',
 walk:'M11 5a1.9 1.9 0 1 0 3.8 0 1.9 1.9 0 1 0-3.8 0M6 14l1-4 5-2 3 4 4 1M12 9l-2 6-5 6m6-7 4 2 1 5',
 shuffle:'M4 6h3c5 0 5 12 10 12h4M17 15l4 3-4 3M3 18h4l2-2M14 8l2-2h5m-4-3 4 3-4 3',
 talk:'M5 18a8 8 0 0 1-2-6c0-5 4-8 9-8s9 3 9 8-4 8-9 8l-4-1-5 2zM8 11h.2m3.8 0h.2m3.8 0h.2',
 toss:'M3 19h18M4 14C7-1 13 1 16 14m-4-2 4 3 3-5',
 spark:'M10 4q0 9 9 9-9 0-9 9 0-9-9-9 9 0 9-9ZM19 1v7m-3.5-3.5h7',
 loc:'M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12Zm3-12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
 eye:'M2 12q10-15 20 0-10 15-20 0Zm13 0a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
 power:'M12 2v10m-5-7a9 9 0 1 0 10 0',
 terminal:'M3 4h18v16H3zM6 9l3 3-3 3m6 0h5',
 code:'M4 7l6 5-6 5m9 0h7',mountain:'M2 19L10 5q2-4 4 0l8 14-10-7z',sun:'M2 12h20M12 2v20M4 4l16 16M20 4L4 20M7 3l10 18M21 7L3 17M3 7l18 10M17 3L7 21'
};
function icon(k){
 const f=k==='flower'?[0,72,144,216,288].map(d=>'<ellipse fill="currentColor" stroke="none" cx="12" cy="6" rx="4.4" ry="5.7" transform="rotate('+d+' 12 12)"/>').join('')+'<circle cx="12" cy="12" r="2.8" fill="#fadaac" stroke="none"/>':'<path d="'+paths[k]+'"/>';
 return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+f+'</svg>';
}
all('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));
for(let j=0;j<8;j++){const el=document.createElement('i');el.style.cssText='left:'+(26+(j*43)%96)+'%;animation-delay:-'+j*1.68+'s;animation-duration:'+(7+j%6)+'s';$('#petals').append(el)}
let state,list,skin='newyear',pendingSkin=null,selected='idle',activeGroup='全部',stage='tps 55',toastTimer,locked=false,subset,actorGen=0,sceneGen=0,cancelStageFx=null,scenePreload=null;
const demoItems=[
 ['idle','思考','thinking'],
 ['run','低速','tps 20'],
 ['charge','中速','tps 55'],
 ['dash','极速','tps 100'],
 ['result','归档','result'],
 ['waiting','待确认','waiting'],
 ['success','完成','success'],
 ['error','异常','error']
];
const animCmd=Object.fromEntries([...demoItems.map(([id,,cmd])=>[id,cmd]),['five','success']]);
function playback(){
 const v=$('#actor');
 if(document.hidden||locked){v.pause();$('#actorPrev').pause();}
 else if(v.getAttribute('src')&&v.paused)v.play().catch(()=>{});
}
function renderActor(){
 const v=$('#actor'),prev=$('#actorPrev'),{opts,reels,battery}=state;
 const tier=Saren.quality(opts,devicePixelRatio,battery);
 const skinReels=reels[skin]||reels.newyear;
 const r=skinReels[selected][tier],path='../reel/'+r.name;
 const entry=list.find(x=>x[0]===selected)||list[0];
 const zoom=r.zoom;
 const nextH=307*zoom+'px';
 const nextT='translate(-50%,'+(307*(zoom-1+r.top))+'px)';
 if(v.getAttribute('src')!==path){
   const curSrc=v.getAttribute('src'),gen=++actorGen;
   if(curSrc&&v.readyState>=2&&!locked&&!document.hidden){
     prev.style.height=v.style.height;prev.style.transform=v.style.transform;
     prev.setAttribute('src',curSrc);prev.currentTime=v.currentTime;
     prev.classList.add('showing');prev.play().catch(()=>{});
     v.classList.add('loading');
   }
   v.style.height=nextH;v.style.transform=nextT;
   v.setAttribute('src',path);
   const reveal=()=>{
     if(gen!==actorGen)return;
     v.classList.remove('loading');prev.classList.remove('showing');
     setTimeout(()=>{if(gen===actorGen)prev.pause()},130);
   };
   const onReady=()=>{
     v.onloadeddata=null;
     if(gen!==actorGen)return;
     if(!document.hidden&&!locked)v.play().catch(()=>{});
     if(!document.hidden&&!locked)v.requestVideoFrameCallback(reveal);
     else reveal();
   };
   v.onloadeddata=onReady;
   if(v.readyState>=2)onReady();
 }else{
   v.style.height=nextH;v.style.transform=nextT;
 }
 $('#format').textContent=(entry[6]||'原动作')+'　·　'+r.h+'p　'+r.fps+' 帧/秒';
 $('#actor').loop=selected!=='error';
 $('#caption').textContent=entry[1];
 $('#caption').title=entry[7].join(' + ');
 playback();
}
function tile([id,name],t){
 const b=document.createElement('button');b.dataset.act=id;
 b.innerHTML='<img draggable="false" alt="" src="../portraits/'+skin+'/'+id+'.png">'+(t||name);
 const entry=list.find(x=>x[0]===id);
 b.title=entry[7].join(' + ');
 b.onclick=()=>show(id,true);return b;
}
function updateScene(nextSkin,crossfade=false){
 const aside=$('.painting'),bg=$('#sceneBg'),prev=$('#scenePrev');
 const nextSrc='scenes/'+nextSkin+'.png';
 if(aside)aside.dataset.skin=nextSkin;
 if(!bg)return;
 sceneGen++;bg.onload=null;
 if(!crossfade||bg.getAttribute('src')===nextSrc){
   prev.classList.remove('showing');
   bg.classList.remove('fading');
   bg.setAttribute('src',nextSrc);
   return;
 }
 const gen=sceneGen,oldSrc=bg.getAttribute('src');
 if(oldSrc){prev.setAttribute('src',oldSrc);prev.classList.add('showing');}
 bg.classList.add('fading');
 bg.setAttribute('src',nextSrc);
 const reveal=()=>{
   if(gen!==sceneGen)return;
   void bg.offsetWidth;
   requestAnimationFrame(()=>{
     if(gen!==sceneGen)return;
     bg.classList.remove('fading');
     setTimeout(()=>{if(gen===sceneGen)prev.classList.remove('showing')},380);
   });
 };
 if(bg.complete&&bg.naturalWidth>0)reveal();
 else bg.onload=reveal;
}
function rebuildMemes(){
 const grid=$('#memeGrid');
 if(!grid||!state?.memes)return;
 const active=grid.querySelector('button.selected')?.dataset.meme||null;
 const overrides=state.memeMetaBySkin?.[skin]||{};
 grid.replaceChildren();
 $('#memeCount').textContent=Object.keys(state.memes).length;
 for(const [key,baseDesc] of Object.entries(state.memes)){
   const ov=overrides[key];
   const caption=ov?.caption||key,description=ov?.desc||baseDesc;
   const b=document.createElement('button'),img=document.createElement('img');
   b.title=description;b.dataset.meme=key;b.setAttribute('aria-label','预览'+caption);
   if(active===key)b.classList.add('selected');
   img.alt=caption;img.draggable=false;img.src='../memes/'+skin+'/'+encodeURIComponent(key)+'.png';
   b.append(img);b.onclick=()=>{
     all('#memeGrid button').forEach(btn=>btn.classList.toggle('selected',btn===b));
     call('meme',key);
   };
   grid.append(b);
 }
}
function rebuildLists(){
 list=(state.catalog.bySkin[skin]||state.catalog.bySkin.newyear).filter(row=>row[4]!=='过渡');
 $('#grid').replaceChildren();
 list.forEach(row=>$('#grid').append(tile(row)));
 $('#test').replaceChildren();
 demoItems.forEach(([id,lbl])=>$('#test').append(tile(list.find(row=>row[0]===id),lbl)));
 const meta=state.catalog.skins.find(s=>s.id===skin)||state.catalog.skins[0];
 const chars=[...(meta.seal||meta.short)];
 $('#seal').innerHTML=chars.join('<br>');
 $('#roman').innerHTML='SAREN <i></i> '+(meta.roman||'NEW YEAR');
 filter(activeGroup,false);
 all('[data-act]').forEach(btn=>btn.classList.toggle('selected',btn.dataset.act===selected));
 rebuildMemes();
}
function applySkin(nextSkin,animate=false){
 if(!state.catalog.bySkin[nextSkin])return;
 const changed=nextSkin!==skin;
 cancelStageFx?.();cancelStageFx=scenePreload=null;
 const meta=state.catalog.skins.find(s=>s.id===nextSkin)||state.catalog.skins[0];
 if(!animate||!changed){
   pendingSkin=null;skin=nextSkin;
   all('#skins button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.skin===skin)));
   updateScene(skin,false);
   rebuildLists();
   renderActor();
   return;
 }
 pendingSkin=nextSkin;
 scenePreload=new Image();scenePreload.src='scenes/'+nextSkin+'.png';
 all('#skins button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.skin===nextSkin)));
 cancelStageFx=window.SarenDressFx.run({
   canvas:$('#stageFx'),
   targetEl:$('#actorWrap'),
   theme:meta.theme,
   centerYRatio:0.56,
   onSwap:()=>{
     skin=nextSkin;pendingSkin=null;
     selected=meta.reveal||'fan';
     updateScene(skin,true);
     rebuildLists();
     renderActor();
   },
   onDone:()=>{cancelStageFx=null;scenePreload=null}
 });
}
function filter(group,pickFirst=true){
 activeGroup=group;
 subset=list.filter(row=>group==='全部'||group===row[4]);
 $('#grid').scrollTop=0;
 $('#count').textContent=subset.length;
 all('[data-group]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.group===group)));
 all('#grid button').forEach(b=>b.hidden=!subset.some(row=>row[0]===b.dataset.act));
 if(pickFirst&&subset.length&&!subset.some(row=>row[0]===selected))show(subset[0][0]);
}
function toast(text){
 $('#toast').textContent=text;$('#toast').classList.add('visible');clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),4300);
}
function navigate(page){
 if(!['daily','gallery','memes','agent'].includes(page))page='daily';
 all('main>section').forEach(s=>s.hidden=s.id!==page);
 all('[data-page]').forEach(a=>a.classList.toggle('active',a.dataset.page===page));
}
function updateRange(k,val){
 const input=$('#'+k);input.value=val;
 input.style.setProperty('--value',((val-input.min)/(input.max-input.min)*100)+'%');
 $('#'+k+'Out').value=k==='size'?Math.round(val*301/640)+' px':val+'%';
}
function displaySignal({opts,pipe,last}){
 $('#brief').textContent=!opts.agent?'跟随任务进度切换动作':last||'已开启，等待任务';
 $('#signal').textContent=!opts.agent?(last||'联动已关闭，日常陪伴模式'):last?'最近收到　'+last:pipe?'本地通道已就绪，等待 Agent 事件':'正在打开本地通道';
 $('#signal').classList.toggle('ready',!!pipe);
}
function display(msg){
 const prevSkin=state?.opts?.skin;
 state={...state,...msg};
 displaySignal(state);
 if(!msg.opts)return;
 const {opts,hidden,connected}=state;
 for(const k of ['alpha','size'])updateRange(k,opts[k]);
 all('[data-toggle]').forEach(btn=>{btn.setAttribute('role','switch');btn.setAttribute('aria-checked',String(opts[btn.dataset.toggle]))});
 $('#memeHint').textContent=opts.talk&&opts.memes?'已开启自动配图。可在「日常设置」里单独关闭。':'自动配图已关闭。手动预览只显示一次，不会改变设置。';
 $('#hideLabel').textContent=hidden?'显示咲恋':'暂时隐藏';
 all('[data-hook]').forEach(b=>{b.textContent=connected[b.dataset.hook]?'移除':'接入'});
 all('[data-quality]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.quality===opts.quality)));
 if(opts.skin&&opts.skin!==(pendingSkin||skin)){
   applySkin(opts.skin,!!prevSkin);
 }else if(!pendingSkin){
   all('#skins button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.skin===skin)));
   renderActor();
 }
}
function show(id,play=false){
 const item=list.find(row=>row[0]===id);if(!item)return;
 selected=id;
 renderActor();
 all('[data-act]').forEach(btn=>btn.classList.toggle('selected',btn.dataset.act===id));
 if(!$('#gallery').hidden)$('#grid button.selected')?.scrollIntoView({block:'nearest'});
 if(play)call('play',id);
 if(animCmd[id]){
  stage=animCmd[id];$('#cmd').textContent='SarenLink.exe '+stage;
 }
}
async function start(){
 state=await call('read');locked=state.locked;
 skin=state.opts.skin||'newyear';
 for(const s of state.catalog.skins){
   const b=document.createElement('button');
   b.dataset.skin=s.id;
   b.title=s.name;
   b.innerHTML='<img draggable="false" alt="" src="../portraits/'+s.id+'/idle.png">'+s.short;
   b.onclick=()=>{
     if(s.id===(pendingSkin||skin))return;
     applySkin(s.id,true);
     call('options',{skin:s.id});
   };
   $('#skins').append(b);
 }
 updateScene(skin,false);
 rebuildLists();
 $('#openMemes').onclick=()=>navigate('memes');
 all('[data-quality]').forEach(b=>b.onclick=()=>call('options',{quality:b.dataset.quality}));
 all('[data-group]').forEach(b=>b.onclick=()=>filter(b.dataset.group));
 filter('全部');
 window.tea.power(on=>{locked=on;playback()});
 document.addEventListener('visibilitychange',playback);
 for(const [id,label,hint,mark] of [['codex','Codex','在设置的 Hooks 页或 /hooks 中审核','code'],['agy','Antigravity','App、IDE 与 CLI 共用全局配置','mountain'],['claude','Claude Code','使用个人 settings.json','sun']]){
   const div=document.createElement('div');div.className='client';
   div.innerHTML='<div class="logo">'+icon(mark)+'</div><div><b>'+label+'</b><small>'+hint+'</small></div><button class="small" data-hook="'+id+'">接入</button>';
   div.querySelector('button').onclick=async()=>{const text=await call('hook',id);if(text)toast(text)};
   $('#clients').append(div);
 }
 all('[data-page]').forEach(el=>el.onclick=()=>navigate(el.dataset.page));
 $('#manage').onclick=()=>navigate('agent');
 all('[data-toggle]').forEach(el=>el.onclick=()=>{
   const k=el.dataset.toggle;const val=!state.opts[k];
   call('options',{[k]:val});
   if(k==='pass'&&val)toast('已开启鼠标穿透。点击托盘里的咲恋可重新打开设置。');
   if(k==='agent'&&val)navigate('agent');
 });
 all('input').forEach(el=>{
   el.oninput=()=>updateRange(el.id,+el.value);
   el.onchange=()=>call('options',{[el.id]:+el.value});
 });
 all('[data-op]').forEach(el=>el.onclick=async()=>{
   const op=el.dataset.op;await call(op,stage);
   if(op==='copy')toast('已复制 PowerShell 命令，可在本机测试所选状态。');
   if(op==='reset')toast('日常设置已恢复，联动与装扮保留。');
 });
 function browse(step){
  const rows=$('#gallery').hidden?list:subset;
  show(rows[(rows.findIndex(x=>x[0]===selected)+rows.length+step)%rows.length][0]);
 }
 $('#prev').onclick=()=>browse(-1);
 $('#next').onclick=()=>browse(1);
 window.addEventListener('keydown',e=>{if(e.key==='Escape')call('close')});
 window.tea.watch(display);window.tea.navigate(navigate);display(state);
 navigate(new URLSearchParams(location.search).get('tab'));show('idle');
}
start().catch(err=>toast(err.message));
