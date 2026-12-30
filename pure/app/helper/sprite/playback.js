'use strict';
const aligned=new Set(['idle','startle','five','shy','waiting','success','fan','wish','turn']);
Object.assign(PetSprite.prototype,{
  playOnce(name){this.switchTo(name,true)},
  cancelLoad(){
    this.pending?.cancel();
    this.pending=null;
  },
  switchTo(next,once){
    if(!next)return;
    this.anim=next;this.once=once;
    if(this.parked){this.deferred=[next,once];return}
    const layout=clip(next),url=this.assetBase+layout.name;
    if(this.pending?.url===url&&this.pending.once===once)return;
    this.cancelLoad();
    const old=this.video;
    const configure=v=>{
      v.loop=!once;
      v.style.transform=this.facing==='right'?'scaleX(-1)':'';
      v.onended=()=>{if(this.video===v&&!this.parked&&!this.pending)this.handleEnded()};
    };
    if(old.src===url&&old.readyState>=2&&!old.error){
      configure(old);
      if(once||old.ended)old.currentTime=0;
      if(old.paused)old.play().catch(()=>{});
      this.startMoveDrive(old);
      return;
    }

    const v=this.front===0?this.videoB:this.videoA;
    clearTimeout(v.pauseTimer);
    const coverage=layout.w*9/(16*layout.h)*layout.zoom;
    Object.assign(v.style,{height:layout.zoom*100+'%',top:layout.top*100+'%',bottom:'auto',
      width:coverage*100+'%',left:(1-coverage)*50+'%',right:'auto'});
    let frame;
    const clear=()=>{
      clearTimeout(timeout);
      if(frame!=null)v.cancelVideoFrameCallback(frame);
      v.onerror=null;
    };
    // Object identity protects against late callbacks, including A -> B -> A.
    const ticket=this.pending={url,once,gen:++this.gen,cancel:()=>{clear();v.pause()}};
    const fail=()=>{
      if(this.pending!==ticket)return;
      this.cancelLoad();this.stopMove();
      console.warn('素材加载失败',layout.name);
      if(this.frontAnim&&!old.ended){
        this.anim=this.frontAnim;this.once=!old.loop;
        if(old.paused)old.play().catch(()=>{});
      }else if(next!=='idle')this.playOnce('idle');
    };
    const timeout=setTimeout(fail,10000);
    const commit=()=>{
      if(this.pending!==ticket||this.parked)return;
      if(v.readyState<2||v.seeking){frame=v.requestVideoFrameCallback(commit);return}
      clear();this.pending=null;
      const fade=!old.src?0:old.ended&&aligned.has(this.frontAnim)&&aligned.has(next)?45:125;
      for(const el of [old,v])el.style.setProperty('--xfade',fade+'ms');
      v.style.zIndex='2';old.style.zIndex='1';
      old.classList.remove('is-front');v.classList.add('is-front');
      old.onended=null;
      if(fade&&!old.paused&&!old.ended)old.pauseTimer=setTimeout(()=>old.pause(),fade+20);
      else old.pause();
      this.front=1-this.front;
      if(!this.frontAnim)pc.ready();
      this.frontAnim=next;
      configure(v);this.startMoveDrive(v);
    };
    v.onerror=fail;
    if(v.src===url&&v.readyState>=2&&!v.error)v.currentTime=0;
    else {v.src=url;v.load()}
    // Start decoding immediately. The playing promise may precede the next
    // compositor tick, but only commit when a frame is actually available.
    frame=v.requestVideoFrameCallback(commit);
    v.play().then(()=>{if(v.readyState>=2&&!v.seeking)commit()},fail);
  },
  playIdle(){
    this.stopMove();
    const a=this.animations;
    const kind=S.rollKind(Math.random(),this.weights,{fixed:!preferences.roam});
    if(kind==='move'&&this.tryMove())return;
    if(kind==='turn')this.playOnce(S.pick(a.turn));
    else if(kind==='idle'||!preferences.random)this.playOnce('idle');
    else this.playOnce(S.pickCategoryAction(a.categories,a.idle,this.facing,this.anim).name);
  },
  handleEnded(){
    const q=this.video.getVideoPlaybackQuality();
    if(preferences.quality==='auto'&&q.totalVideoFrames>45&&q.droppedVideoFrames/q.totalVideoFrames>.045)
      quietUntil=performance.now()+60000;
    if(this.dragState.active||this.parked||this.pending)return;
    this.stopMove();
    if(this.anim==='error'&&this.workState==='error'){this.errorHold=true;return}
    if(this.anim==='turn')this.facing=this.facing==='left'?'right':'left';
    if(this.resumeWorkStatusAnim())return;
    if(['startle','drag','charge','waiting','result','success','five','error'].includes(this.anim))this.playOnce('idle');
    else this.playIdle();
  },
  resumeWorkStatusAnim(){
    if(!this.workState||Saren.terminal(this.workState))return false;
    this.switchTo(this.workAnim,false);
    return true;
  }
});
