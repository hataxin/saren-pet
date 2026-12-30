'use strict';
Object.assign(PetSprite.prototype,{
  fitWindow(){
    const {x,y}=this.pos,{x:mx,t,b}=this.margin;
    let left=mx,right=mx;
    // Shrink only the transparent margin facing a mixed-DPI seam (#403).
    for(const sx of seams){
      if(x>=sx&&x-left<sx)left=0;
      if(x<sx&&x+this.size+right>sx)right=0;
    }
    const width=this.size+left+right,height=this.winH+t+b;
    let wx=x-left,wy=y-t;
    if(seams.some(sx=>wx<sx&&wx+width>sx)){
      const c=this.center(),p=S.resolveRect(PANELS,c.x,c.y);
      const px=Math.max(p.x,Math.min(wx,p.x+p.width-width));
      const body=x-px+this.hitRect.x;
      if(body>=0&&body+this.hitRect.w<=width){
        wx=px;wy=Math.max(p.y,Math.min(wy,p.y+p.height-height));
        // Never pin the window if the pin itself would clip the hit area.
        if(y-wy+this.hitRect.y<0||y-wy+this.hitRect.y+this.hitRect.h>height)wy=y-t;
      }
    }
    return {x:wx,y:wy,width,height,offsetX:x-wx,offsetY:y-wy};
  },
  sendBounds(px,py){
    // Project into an actual work area, including holes in L-shaped layouts.
    const c=S.clampPointToRegion(AREAS,Math.round(px)+this.halfW,Math.round(py)+this.halfH);
    this.pos={x:Math.round(c.x-this.halfW),y:Math.ceil(c.y-this.halfH)};
    const fit=this.fitWindow(),key=S.windowFitKey(fit);
    if(key===this._lastFitKey)return;
    this._lastFitKey=key;
    debug.dragPos=this.pos;
    const {x,y,width,height,offsetX,offsetY}=fit;
    if(this.winOffset.x!==offsetX||this.winOffset.y!==offsetY){
      this.winOffset=debug.winOffset={x:offsetX,y:offsetY};
      this.el.style.left=offsetX+'px';this.el.style.top=offsetY+'px';
    }
    const r=this.hitRect;
    pc.setBounds({x:x+VIEW.x,y:y+VIEW.y,width,height,hit:{x:offsetX+r.x,y:offsetY+r.y,w:r.w,h:r.h}});
    if(this.bubble.classList.contains('is-on'))placeBubble(this);
    this.markPoseDirty();
  },
  visibleClampRect(){
    const c=this.center(),area=S.resolveRect(AREAS,c.x,c.y);
    const x=area.x-this.pos.x+this.winOffset.x,y=area.y-this.pos.y+this.winOffset.y;
    const left=Math.max(0,x),top=Math.max(0,y);
    const w=Math.min(area.width+x,window.innerWidth)-left,h=Math.min(area.height+y,window.innerHeight)-top;
    return w<40||h<40?null:{x:left,y:top,w,h};
  }
});
