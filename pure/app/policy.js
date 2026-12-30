'use strict';
// Both renderers and the main process consume the same rules.
const Saren = (() => {
  const defaults = Object.freeze({skin:'newyear',size:392,alpha:100,roam:true,random:true,
    top:true,toss:true,pass:false,talk:true,memes:true,agent:false,quality:'auto'});
  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  const labels = {thinking:'认真思考',working:'加速处理中','working-low':'小跑处理中',
    'working-mid':'加速处理中','working-high':'冲刺处理中',result:'整理汇报',
    waiting:'等你确认',success:'开心欢呼',error:'坐下叹气',idle:'待机发呆'};
  const speed = {'working-low':'run','working-mid':'charge','working-high':'dash'};
  const terminal = state => state==='success'||state==='error';
  const timeout = state => terminal(state)?8000:state==='waiting'?900000:240000;

  function validate(opts, change, skinIds) {
    for(const [k,v] of Object.entries(change||{})) {
      if(!Object.hasOwn(defaults,k)||typeof v!==typeof defaults[k])continue;
      if(typeof v==='boolean')opts[k]=v;
      if(k==='size'&&Number.isFinite(v))opts.size=clamp(Math.round(v/8)*8,224,656);
      if(k==='alpha'&&Number.isFinite(v))opts.alpha=clamp(Math.round(v),35,100);
      if(k==='quality'&&['auto','eco','balanced','hd'].includes(v))opts.quality=v;
      if(k==='skin'&&skinIds.includes(v))opts.skin=v;
    }
  }
  function pose(p) {
    if(!p||![p.rx,p.ry].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return null;
    return {rx:p.rx,ry:p.ry,dir:p.dir==='left'?'left':'right'};
  }
  function quality(opts,dpr,battery,cooling=false) {
    if(opts.quality!=='auto')return opts.quality;
    return !battery&&!cooling&&opts.size*301/640*dpr>393?'hd':'balanced';
  }
  return {defaults,clamp,labels,speed,terminal,timeout,validate,pose,quality};
})();
if(typeof module!=='undefined')module.exports=Saren;
