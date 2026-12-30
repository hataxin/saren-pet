'use strict';
const S=window.PetShared,pc=window.petControl;
const debug=window.__dshPetDebug={errors:[],configOk:false,spriteCount:0,bootAt:Date.now()};
window.addEventListener('error',e=>debug.errors.push(String(e.message||e.error)));
window.addEventListener('unhandledrejection',e=>debug.errors.push(String(e.reason)));
let VIEW,AREAS,PANELS,PRIMARY_AREA,seams;
function applyDeskGeometry({hull,areas,panels,primaryIndex,scaleSeams}){
  if(!areas.length||!(hull.width>0&&hull.height>0))return false;
  VIEW={x:hull.x,y:hull.y,w:hull.width,h:hull.height};
  AREAS=S.translateRects(areas,-VIEW.x,-VIEW.y);
  PANELS=S.translateRects(panels,-VIEW.x,-VIEW.y);
  PRIMARY_AREA=AREAS[primaryIndex]||AREAS[0];
  seams=scaleSeams.map(x=>x-VIEW.x);
  return true;
}

class PetSprite {
  front=0;
  gen=0;
  pending=null;
  anim='idle';
  once=true;
  facing='left';
  pos={x:0,y:0};
  dragState={active:false,dragging:false};
  lastPressAt=-Infinity;
  dragFollow=null;
  moveRef=null;
  throwRef=null;
  workState=null;
  workOn=false;
  constructor(pet){
    this.pet=pet;
    this.animations=pack.animations;
    this.assetBase=new URL('../reel/',location.href).href;
    this.winOffset={};
    const add=(parent,tag,name)=>{
      const el=document.createElement(tag);
      el.className=name;parent.append(el);return el;
    };
    this.el=add(document.getElementById('root'),'div','pet-sprite');
    this.bubble=add(this.el,'div','pet-bubble');
    const stage=this.stage=add(this.el,'div','pet-stage');
    this.actor=add(stage,'div','pet-actor');
    this.videoA=add(this.actor,'video','pet-video is-front');
    this.videoB=add(this.actor,'video','pet-video');
    for(const v of [this.videoA,this.videoB]){v.muted=true;v.playsInline=true}
    this.fxCanvas=add(stage,'canvas','pet-fx');
    this.hit=add(stage,'div','pet-hit');
    this.hit.setAttribute('aria-label',pet.name);
    this.resize(preferences.size);
    this.bindEvents();
  }
  resize(size){
    const previous=this.size;
    if(previous){
      if(this.dragState.active)this.onPointerUp();
      this.stopMove();this.stopThrow();
      // Retain fractional pixels across a sequence of slider changes.
      if(this.resizeY!==this.pos.y)this.resizeFoot=this.pos.y+this.height;
    }
    this.size=size;
    this.space=null;
    this.height=this.size*9/16;
    this.halfW=this.size/2;
    this.halfH=this.height/2;
    this.bottomPad=this.height*(S.CANVAS_H-S.FEET_Y)/S.CANVAS_H;
    this.winH=this.height+this.bottomPad;
    const {x0,x1,y0,y1}=S.HIT_BOX,px=v=>v*this.size/640;
    this.hitRect=debug.hitRect={x:px(x0),y:this.bottomPad+px(y0),w:px(x1-x0),h:px(y1-y0)};
    this.sideAllow=this.hitRect.x;
    this.margin={x:Math.ceil(this.size*.18),t:Math.max(236,Math.ceil(this.height*.68)),b:Math.max(232,Math.ceil(this.size*.35))};
    this.el.style.setProperty('--pet-size',this.size+'px');
    this.stage.style.transform='translateY('+this.bottomPad+'px)';
    this.fxCanvas.style.width=Math.round(this.size*1.3)+'px';
    this.fxCanvas.style.height=Math.round(this.height*1.85)+'px';
    Object.assign(this.hit.style,{left:px(x0)+'px',top:px(y0)+'px',width:this.hitRect.w+'px',height:this.hitRect.h+'px'});
    if(previous){
      // Keep the horizontal centre and the foot line fixed across size changes.
      const delta=previous-size;
      this.sendBounds(this.pos.x+delta/2,this.resizeFoot-this.height);
      this.resizeY=this.pos.y;
      this.remember();
    }
  }
  get video(){return this.front===0?this.videoA:this.videoB}
  center(){return {x:this.pos.x+this.halfW,y:this.pos.y+this.halfH}}
  remember(){
    const {x,y}=this.center();
    this.customPos={rx:x/VIEW.w,ry:y/VIEW.h};
    this.markPoseDirty();
  }
  markPoseDirty(){
    if(this.poseTimer)return;
    this.poseTimer=setTimeout(()=>{
      this.poseTimer=null;
      if(this.dragState.active||this.throwRef!==null||this.moveRef!==null)return;
      const {x,y}=this.center();
      pc.pose({rx:x/VIEW.w,ry:y/VIEW.h,dir:this.facing});
    },400);
  }
  position(){
    const p=this.customPos;
    if(p)this.sendBounds(p.rx*VIEW.w-this.halfW,p.ry*VIEW.h-this.halfH);
    else{
      const {x,y}=S.anchorPixel({...this.pet.position,area:PRIMARY_AREA,size:this.size});
      this.sendBounds(x,y);
    }
  }
  relayout(before){
    this.space=null;
    this._lastFitKey=null;
    if(this.dragState.active||this.throwRef!==null)return;
    this.stopMove();
    if(this.customPos){
      const p=S.rebaseCenter(this.center(),before,VIEW,AREAS);
      this.customPos={rx:p.x/VIEW.w,ry:p.y/VIEW.h};
    }
    this.position();
  }
}
