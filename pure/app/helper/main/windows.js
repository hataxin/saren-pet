'use strict';
const path = require('node:path');
const {buildDeskGeometry}=require('../desktop-geometry');
const {ignorePointer}=require('../pointer-target');

// A single transparent window. Use Windows DIP coordinates throughout.
function createPetWindow({BrowserWindow,screen,ipcMain},opts) {
  const geometry=()=>buildDeskGeometry(screen.getAllDisplays(),screen.getPrimaryDisplay().id);
  const area=geometry().hull;
  const win=new BrowserWindow({
    x:area.x,y:area.y,width:opts.size*2,height:Math.round(opts.size*1.61),
    show:false,useContentSize:true,enableLargerThanScreen:true,transparent:true,frame:false,
    alwaysOnTop:opts.top,skipTaskbar:true,resizable:false,hasShadow:false,focusable:true,
    icon:path.join(__dirname,'../../icons/saren.png'),
    webPreferences:{preload:path.join(__dirname,'../preload.js'),contextIsolation:true,
      nodeIntegration:false,sandbox:true,paintWhenInitiallyHidden:false,spellcheck:false}
  });
  if(opts.top)win.setAlwaysOnTop(true,'screen-saver');
  win.webContents.setBackgroundThrottling(false);
  win.webContents.on('context-menu',e=>e.preventDefault());
  let lastBounds,hit,dragging=false,ignoring,offSince=0,poll,layoutTimer;
  function ignore(value) {
    const next=opts.pass||value;
    if(next===ignoring)return;
    win.setIgnoreMouseEvents(next,{forward:true});
    ignoring=next;
  }
  ignore(true);
  function receive(name,fn) {
    ipcMain.on(name,(e,data)=>{if(!win.isDestroyed()&&e.sender===win.webContents)fn(data)});
  }
  receive('pet:set-bounds',v=>{
    if(!v?.hit||![v.x,v.y,v.width,v.height,v.hit.x,v.hit.y,v.hit.w,v.hit.h].every(Number.isFinite))return;
    const [x,y,width,height]=[v.x,v.y,v.width,v.height].map(Math.round);
    if(width<=0||height<=0||width>4096||height>4096||v.hit.w<=0||v.hit.h<=0)return;
    hit=v.hit;
    const key=[x,y,width,height].join(',');
    if(key===lastBounds)return;
    lastBounds=key;
    win.setContentBounds({x,y,width,height},false);
  });
  receive('pet:set-interactive',interactive=>ignore(!dragging&&!interactive));
  receive('pet:input-busy',busy=>{dragging=!!busy;if(dragging)ignore(false)});
  win.webContents.on('did-start-loading',()=>{dragging=false;hit=lastBounds=null;ignore(true)});

  // Forwarded mouse moves give immediate feedback. Poll only as a fallback
  // for a stationary cursor when the pet walks underneath it.
  function tick() {
    if(win.isDestroyed())return;
    if(win.sarenPause||win.sarenHidden||opts.pass)return;
    if(dragging||!hit){
      poll=setTimeout(tick,350);return;
    }
    const point=screen.getCursorScreenPoint(),b=win.getBounds(),now=Date.now();
    const outside=point.x<b.x-80||point.x>b.x+b.width+80||point.y<b.y-80||point.y>b.y+b.height+80;
    if(!ignorePointer(b,point,hit,false,true,0))offSince=0;
    else if(!offSince)offSince=now;
    ignore(ignorePointer(b,point,hit,false,ignoring,now-offSince));
    poll=setTimeout(tick,outside?155:60);
  }
  function syncPolling(){clearTimeout(poll);tick()}
  syncPolling();
  const taskbar=()=>{if(!win.isDestroyed())win.setSkipTaskbar(true)};
  const watchdog=setInterval(()=>{if(win.isVisible())taskbar()},3000);
  win.on('show',()=>{taskbar();setTimeout(taskbar,0)});
  const show=()=>{if(!win.isDestroyed()&&!win.isVisible()&&!win.sarenHidden)win.showInactive()};
  receive('pet:first-frame',show);
  win.webContents.once('did-finish-load',()=>setTimeout(show,400));
  function updateDisplays() {
    clearTimeout(layoutTimer);
    layoutTimer=setTimeout(()=>{
      lastBounds=null;
      taskbar();
      win.webContents.send('pet:displays',geometry());
    },300);
  }
  const events=['display-metrics-changed','display-added','display-removed'];
  for(const name of events)screen.on(name,updateDisplays);
  win.on('closed',()=>{
    clearTimeout(poll);clearTimeout(layoutTimer);clearInterval(watchdog);
    for(const name of events)screen.removeListener(name,updateDisplays);
  });
  win.loadFile(path.join(__dirname,'../index.html')).catch(e=>console.error(e.message));
  return {win,geometry,ignore,syncPolling};
}
module.exports={createPetWindow};
