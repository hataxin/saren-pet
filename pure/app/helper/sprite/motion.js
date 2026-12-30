'use strict';
Object.assign(PetSprite.prototype,{
  tryMove(preferred){
    if(this.moveRef!==null||this.pendingMove||this.throwRef!==null||this.parked)return false;
    const moves=this.animations.moves;
    const chosen=preferred?moves.actions.find(a=>a.name===preferred):S.pick(moves.actions);
    if(!chosen)return false;
    const mp={...moves.default,...chosen.params},scale=this.size/S.PET_REF_WIDTH;
    const {x:cx,y:cy}=this.center(),dir=this.facing==='right'?1:-1;
    const plan=S.planMove({cx,cy,dir,W:VIEW.w,H:VIEW.h,areas:AREAS,halfW:this.halfW,
      sideAllow:this.sideAllow,margin:mp.margin,minDist:mp.minDist*scale,maxDist:mp.maxDist*scale});
    if(!plan)return false;
    // Both ends may be on screens while the route crosses a gap.
    const target=plan.targetRatio*VIEW.w;
    let edge=Math.min(cx,target);
    const end=Math.max(cx,target);
    for(const a of [...AREAS].sort((a,b)=>a.x-b.x)){
      if(cy>=a.y&&cy<a.y+a.height&&a.x<=edge)edge=Math.max(edge,a.x+a.width);
    }
    if(edge<=end)return false;
    this.pendingMove={startXRatio:plan.startRatio,targetXRatio:plan.targetRatio,startYRatio:plan.startYRatio,
      targetYRatio:plan.startYRatio,leadSec:mp.leadSec,tailSec:mp.tailSec};
    this.playOnce(chosen.name);
    return true;
  },
  startMoveDrive(video){
    const move=this.pendingMove;
    if(!move)return;
    this.pendingMove=null;
    move.durationSec=video.duration;
    let last=-Infinity;
    const step=now=>{
      if(now-last>=14){
        last=now;
        const p=S.sampleTimedMove({...move,elapsedSec:video.currentTime});
        this.sendBounds(p.x*VIEW.w-this.halfW,p.y*VIEW.h-this.halfH);
        if(p.done){this.moveRef=null;this.remember();return}
      }
      this.moveRef=requestAnimationFrame(step);
    };
    this.moveRef=requestAnimationFrame(step);
  },
  stopMove(){
    this.pendingMove=null;
    if(this.moveRef!==null){
      cancelAnimationFrame(this.moveRef);
      this.moveRef=null;this.remember();
    }
  },
  stopDragFollow(){
    if(this.dragFollow!==null)cancelAnimationFrame(this.dragFollow);
    this.dragFollow=this.dragTarget=null;
  },
  startDragFollow(){
    if(this.dragFollow!==null)return;
    let vx=0,vy=0,last=performance.now();
    const step=now=>{
      const dt=Saren.clamp((now-last)/1000,0,1/30);
      last=now;
      const {x,y}=this.pos;
      // Drag stiffness must be independent of the release/toss toggle.
      vx=S.springStep(vx,x,this.dragTarget.x,dt,.9);
      vy=S.springStep(vy,y,this.dragTarget.y,dt,.9);
      this.sendBounds(x+vx*dt,y+vy*dt);
      this.dragFollow=requestAnimationFrame(step);
    };
    this.dragFollow=requestAnimationFrame(step);
  },
  stopThrow(){
    if(this.throwRef===null)return;
    cancelAnimationFrame(this.throwRef);
    this.throwState=this.throwRef=null;
    this.remember();
  },
  startThrow(x,y,vx,vy){
    this.stopMove();this.stopThrow();this.stopDragFollow();
    this.throwState={x,y,vx,vy};
    let last=performance.now();
    const step=now=>{
      this.space??=S.throwSpace({areas:AREAS,panels:PANELS,size:this.size,sideAllow:this.sideAllow});
      const next=S.throwFrameRegion(this.throwState,(now-last)/1000,this.space,this.physics);
      last=now;
      this.throwState=next;
      this.sendBounds(next.x,next.y);
      if(next.hit&&S.impactAnimReady(this.animations.impacts,true,this.anim,next.hit.speed))this.playOnce(S.pick(this.animations.impacts));
      if(next.atRest){
        this.throwState=this.throwRef=null;
        this.remember();return;
      }
      this.throwRef=requestAnimationFrame(step);
    };
    this.throwRef=requestAnimationFrame(step);
  }
});
