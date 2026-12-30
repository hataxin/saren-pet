'use strict';
let current,preferences,pack,book,session,talkTimer,thinkingTimer,battery=false,quietUntil=0,currentSkin='newyear',cancelDressFx=null,preloadEl=null;
const queue=new Map(),lastPhrase=new Map();
function buildBook(skin){
 const rows=session.catalog.bySkin[skin]||session.catalog.bySkin.newyear;
 return Object.fromEntries(rows.map(([id,name,text])=>[id,text]));
}
function phrase(id,skin=currentSkin){
 const list=session.lines.bySkin?.[skin]?.[id]||session.lines[id]||[book[id]||'嗯，我在。'];
 const key=skin+':'+id;
 let left=queue.get(key);
 if(!left||!left.length){left=[...list];queue.set(key,left)}
 let idx=Math.floor(Math.random()*left.length);
 if(left.length>1&&left[idx]===lastPhrase.get(key))idx=(idx+1)%left.length;
 const line=left.splice(idx,1)[0];
 lastPhrase.set(key,line);return line;
}
function phraseDress(skin){
 const list=session.lines.dress?.[skin]||['换好新装扮啦，好看吗？'];
 return list[Math.floor(Math.random()*list.length)];
}
function memeForAction(id,skin=currentSkin){
 return pack.memeForBySkin?.[skin]?.[id]||pack.memeFor[id]||'';
}
function memeLine(key,skin=currentSkin){
 return pack.memeLinesBySkin?.[skin]?.[key]||pack.memeLines[key]||'';
}
function say(text,ms=3300,image='',manual=false){
 clearTimeout(talkTimer);current.note=text;current.noteMeme=image;current.manualPreview=manual;current.renderBubble();
 talkTimer=setTimeout(()=>{current.note='';current.noteMeme='';current.manualPreview=false;current.renderBubble()},ms);
}
function aside(){
 const text=phrase('aside');
 const image=/茶|喝/.test(text)?'喝口茶冷静一下':/盯|歇|坐|逼/.test(text)?'别太拼歇会儿':/守着/.test(text)?'我在这儿守着':'';
 say(text,4800,image);
}
function placeBubble(s){
 const b=s.bubble;if(!b?.classList.contains('is-on'))return;
 const area=s.visibleClampRect();if(!area)return;
 const high=s.winOffset.y+Math.round(s.size*.053)-b.offsetHeight;
 const roomBelow=area.y+area.h-s.winOffset.y-s.height;
 b.classList.toggle('below',high<area.y+5&&roomBelow>b.offsetHeight+10);
 const x=s.winOffset.x+s.halfW,half=b.offsetWidth/2+6;
 const shift=Math.max(area.x+half-x,Math.min(0,area.x+area.w-half-x));
 b.style.left='calc(50% + '+Math.round(shift)+'px)';
}
PetSprite.prototype.renderBubble=function(){
   if(!this.bubble)return;
   const status=this.workOn&&this.workState&&!this.note;
   const text=this.note||(status?this.workText:'');
   this.bubble.replaceChildren();
   if(status){const tag=document.createElement('strong');tag.textContent=Saren.labels[this.workState];this.bubble.append(tag)}
   const requested=status?this.workMeme:this.noteMeme;
   const manual=this.manualPreview&&!!this.note;
   const on=!!(text&&(manual||preferences.talk));
   const withImage=!!(on&&(manual||preferences.memes)&&requested&&Object.hasOwn(pack.memes,requested));
   this.bubble.classList.toggle('has-img',withImage);
   if(withImage){
     const img=document.createElement('img');
     img.className='pet-bub-img';img.alt=requested;img.width=img.height=256;
     img.draggable=false;
     img.onload=()=>{if(img.isConnected)placeBubble(this)};
     img.onerror=()=>{
       if(!img.isConnected)return;
       img.remove();this.bubble.classList.remove('has-img');placeBubble(this)
     };
     img.src=new URL('../memes/'+encodeURIComponent(currentSkin)+'/'+encodeURIComponent(requested)+'.png',location.href).href;
     this.bubble.append(img);
   }
   this.bubble.append(document.createTextNode(text||''));
   this.bubble.classList.toggle('is-on',on);
   if(on)placeBubble(this);
};
function perform(id){
 if(!Object.hasOwn(book,id))return;
 const s=current;s.stopThrow();s.stopMove();s.errorHold=false;
 if(['walk','run','dash','charge'].includes(id)){
   if(!s.tryMove(id)){s.facing=s.facing==='right'?'left':'right';if(s.tryMove(id)===false)s.playOnce(id)}
 }else s.playOnce(id);
 say(phrase(id),4200,memeForAction(id));
}

function clip(id,skin=currentSkin){
  const tier=Saren.quality(preferences,devicePixelRatio,battery,performance.now()<quietUntil);
  return session.reels[skin][id][tier];
}
function finishDress(){
  cancelDressFx?.();cancelDressFx=null;
  if(preloadEl){preloadEl.removeAttribute('src');preloadEl.load();preloadEl=null}
}
function changeSkin(next){
  const s=current;
  finishDress();
  if(next===currentSkin){refreshClip();return}
  s.stopThrow();s.stopMove();s.errorHold=false;
  const meta=session.catalog.skins.find(x=>x.id===next);
  function swap(){
    currentSkin=s.skin=next;book=buildBook(next);
    s.playOnce(meta.reveal);
    say(phraseDress(next),4800,meta.greetMeme);
  }
  if(s.parked){swap();return}
  preloadEl=document.createElement('video');
  preloadEl.muted=true;preloadEl.preload='auto';
  preloadEl.src=s.assetBase+clip(meta.reveal,next).name;
  cancelDressFx=window.SarenDressFx.run({
    canvas:s.fxCanvas,targetEl:s.actor,theme:meta.theme,onSwap:swap,
    onDone:()=>{cancelDressFx=null;finishDress()}
  });
}
function refreshClip(){
  const s=current;
  if(!s||s.parked||s.errorHold||s.moveRef!==null||s.pendingMove||s.dragState.active||s.throwRef!==null)return;
  if((s.pending?.url||s.video.src)!==s.assetBase+clip(s.anim).name)s.switchTo(s.anim,s.once);
}
function pausePet(yes){
  const s=current;
  if(yes===!!s.parked)return;
  s.parked=yes;
  if(yes){
    const moving=!!s.pendingMove||s.moveRef!==null;
    if(s.pending)s.deferred=[s.anim,s.once];
    s.cancelLoad();s.stopMove();s.stopThrow();
    if(moving)s.deferred=['idle',true];
    if(s.dragState.active)s.onPointerUp();
    if(cancelDressFx)changeSkin(preferences.skin);
    s.videoA.pause();s.videoB.pause();return;
  }
  const job=s.deferred;
  s.deferred=null;
  if(job){s.switchTo(...job);return}
  if(s.errorHold)return;
  if(s.video.readyState>=2&&!s.video.ended){
    s.video.play().catch(()=>{});refreshClip();
  }else if(!s.resumeWorkStatusAnim())s.playOnce('idle');
}

function signal(value){
  const s=current;
  if(!s)return;
  clearTimeout(talkTimer);clearTimeout(thinkingTimer);
  s.note=s.noteMeme='';s.manualPreview=s.errorHold=false;
  s.workState=value;s.workOn=!!value;
  if(!value){
    s.workAnim=null;s.renderBubble();
    if(!s.dragState.active){s.stopMove();s.playOnce('idle')}
    return;
  }
  const speed=Saren.speed[value],base=speed?'working':value;
  const slot=s.animations.events.workStatus[S.WORK_STATUS_INDEX[base]];
  if(base==='success'){
    // Keep the previous celebration across intervening actions and skin changes.
    s.lastSuccess=S.pick(slot,s.lastSuccess);
  }
  s.workAnim=speed||(base==='success'?s.lastSuccess:slot);
  const key=speed||((base==='working'||base==='thinking')?base:s.workAnim);
  s.workMeme=memeForAction(key)||memeForAction(base);
  s.workText=phrase(key);
  s.renderBubble();
  if(base==='thinking')thinkingTimer=setTimeout(()=>{
    if(s.workState==='thinking'){
      s.workMeme='已思考很久';s.workText=memeLine(s.workMeme);s.renderBubble();
    }
  },30000);
  s.stopMove();
  s.switchTo(s.workAnim,Saren.terminal(base));
}
function sync(opts){
  const prev=preferences,s=current;
  preferences=opts;
  if(prev.size!==opts.size)s.resize(opts.size);
  if(opts.pass&&s.dragState.active)s.onPointerUp();
  s.weights=opts.random?pack.animationWeights:(opts.roam?{idle:91,turn:2,move:7}:{idle:100,turn:0,move:0});
  if(!opts.roam&&(s.pendingMove||s.moveRef!==null)){s.stopMove();s.playOnce('idle')}
  if(!opts.toss)s.stopThrow();
  s.physics={...S.DEFAULT_PHYSICS,restitution:.58,groundFriction:4,throwPower:opts.toss?.9:0};
  s.el.style.opacity=opts.alpha/100;
  if(prev.talk!==opts.talk||prev.memes!==opts.memes)s.renderBubble();
  if(prev.skin!==opts.skin)changeSkin(opts.skin);
  else if(prev.quality!==opts.quality||prev.size!==opts.size)refreshClip();
}
async function initSaren(){
  const state=await pc.read();
  pack=state.pack;preferences=state.opts;session=state;battery=state.battery;
  currentSkin=preferences.skin;book=buildBook(currentSkin);
  if(!applyDeskGeometry(state.geometry))throw Error('没有可用显示器');
  const s=current=new PetSprite(pack.pets[0]);
  s.skin=currentSkin;s.parked=state.paused;
  sync(preferences);
  const p=state.pose;
  if(p&&S.rectAtPoint(AREAS,p.rx*VIEW.w,p.ry*VIEW.h)){
    s.customPos=p;s.facing=p.dir;
  }
  s.position();
  if(state.status)signal(state.status);
  else{
    s.playOnce('idle');
    if(state.first)say('我来啦，有事随时叫我，右键可以打开设置哦。',5600);
    else if(!state.paused){
      const hour=new Date().getHours(),key=hour<11?'morning':hour<18?'noon':'night';
      say(phrase(key),4400,memeForAction(key));
    }
  }
  debug.configOk=true;debug.spriteCount=1;
  pc.bind(({what,data})=>{
    switch(what){
      case 'options':sync(data);break;
      case 'paused':pausePet(data);break;
      case 'battery':battery=data;refreshClip();break;
      case 'signal':signal(data);break;
      case 'play':perform(data);break;
      case 'meme':if(Object.hasOwn(pack.memes,data))say(memeLine(data),4600,data,true);break;
      case 'home':s.stopThrow();s.stopMove();s.customPos=null;s.facing='left';s.position();s.markPoseDirty();break;
    }
  });
  pc.onDisplays(geo=>{const before=VIEW;if(applyDeskGeometry(geo))s.relayout(before)});
  window.addEventListener('resize',()=>{
    if(!s.dragState.active&&s.throwRef===null&&s.moveRef===null)s.position();
    if(s.bubble.classList.contains('is-on'))placeBubble(s);
  });
  setInterval(()=>{
    if(preferences.talk&&!s.parked&&!s.note&&!s.workState&&!s.dragState.active&&s.anim==='idle'&&Math.random()<.56)aside();
  },165000);
}
initSaren().catch(err=>{
  debug.errors.push(String(err));console.error(err.stack);
  const el=document.getElementById('pet-error');
  el.textContent=err.message;el.classList.add('visible');
});
