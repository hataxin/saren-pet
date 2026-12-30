'use strict';
const shortcut=e=>e.ctrlKey||e.metaKey;
Object.assign(PetSprite.prototype,{
  bindEvents(){
    const hit=this.hit;
    hit.onpointerdown=e=>this.onPointerDown(e);
    hit.onpointermove=e=>this.onPointerMove(e);
    hit.onlostpointercapture=window.onpointerup=window.onpointercancel=e=>this.onPointerUp(e);
    hit.onclick=e=>this.onClick(e);
    hit.oncontextmenu=e=>{e.preventDefault();pc.menu()};
    hit.ondragover=hit.ondrop=e=>e.preventDefault();
    window.onblur=()=>{this.onPointerUp();this.setInteractive(false)};
    document.onmouseleave=window.onmouseleave=()=>{if(!this.dragState.active)this.setInteractive(false)};
    window.onmousemove=e=>{
      if(this.dragState.active&&e.buttons===0)this.onPointerUp(e);
      const r=this.hitRect,x=e.clientX-this.winOffset.x,y=e.clientY-this.winOffset.y;
      this.setInteractive(this.dragState.active||(x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h));
    };
  },
  setInteractive(value){
    if(value===this.interactive)return;
    this.interactive=debug.interactive=value;
    pc.setInteractive(value);
  },
  onPointerDown(e){
    if(e.button!==0||this.dragState.active||this.parked)return;
    const fly=this.throwState,speed=fly?Math.hypot(fly.vx,fly.vy):0;
    this.scored=!shortcut(e)&&speed>=S.SCORE_MIN_SPEED;
    if(this.scored){
      S.spawnScoreBurst(e.clientX,e.clientY);
      S.mountScorePopup({x:e.clientX,y:e.clientY,score:S.clickScore(speed,this.size),speed,size:this.size});
    }
    this.stopThrow();this.stopMove();this.stopDragFollow();
    this.dragTrail=[];
    const now=performance.now(),sling=now-this.lastPressAt<S.SLINGSHOT_DOUBLE_MS;
    this.lastPressAt=sling?-Infinity:now;
    this.dragState={active:true,dragging:false,id:e.pointerId,sx:e.screenX,sy:e.screenY,petX:this.pos.x,petY:this.pos.y,sling};
    this.hit.classList.add('dragging');
    try{this.hit.setPointerCapture(e.pointerId)}catch{}
    pc.setInputBusy(true);
  },
  onPointerMove(e){
    const d=this.dragState;
    if(!d.active||e.pointerId!==d.id)return;
    const dx=e.screenX-d.sx,dy=e.screenY-d.sy;
    if(!d.dragging){
      if(Math.hypot(dx,dy)<S.DRAG_THRESHOLD)return;
      d.dragging=true;this.playOnce('drag');
    }
    const t=performance.now();
    this.dragTrail.push({t,x:e.screenX,y:e.screenY});
    this.dragTrail=S.trimTrail(this.dragTrail,t);
    this.dragTarget={x:d.petX+dx,y:d.petY+dy};
    this.startDragFollow();
  },
  onPointerUp(e){
    const d=this.dragState;
    if(!d.active||(e?.pointerId!=null&&e.pointerId!==d.id))return;
    d.active=false;
    this.hit.classList.remove('dragging');
    pc.setInputBusy(false);
    const target=this.dragTarget;
    this.stopDragFollow();
    if(!d.dragging)return;
    d.dragging=false;this.justDragged=true;
    clearTimeout(this.releaseTimer);
    this.releaseTimer=setTimeout(()=>{this.justDragged=false},100);
    if(!this.resumeWorkStatusAnim())this.playOnce('idle');
    const {x,y}=this.pos;
    let v=null;
    if(preferences.toss&&e&&e.type!=='pointercancel'&&!this.parked){
      const dx=x-d.petX,dy=y-d.petY;
      if(d.sling&&(dx||dy))v=S.slingshotVelocity(S.pullAngle(dx,dy),S.slingshotPower(Math.hypot(dx,dy),this.size),this.physics.throwPower);
      else v=S.estimateReleaseVelocity(this.dragTrail,performance.now(),this.physics);
    }
    this.dragTrail=[];
    if(v)this.startThrow(x,y,v.vx,v.vy);
    else{
      if(target)this.sendBounds(target.x,target.y);
      this.remember();
    }
  },
  onClick(e){
    if(this.justDragged||this.dragState.active)return;
    if(this.errorHold)signal(null);
    this.stopThrow();this.stopMove();
    if(shortcut(e)){pc.settings();return}
    if(this.scored){this.scored=false;return}
    this.playOnce(S.pick(this.animations.clicks));
    say(phrase(this.anim),4200,memeForAction(this.anim));
  }
});
