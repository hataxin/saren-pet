'use strict';
const {app,screen,dialog}=require('electron'),fs=require('fs'),os=require('os'),path=require('path');
const [name='test',flavor='new',duration='24',rounds='3',warmup='30',mode='balanced',scenes='idle,walk,fan,working,success,hidden',scale='392']=process.argv.slice(2);
const qa=path.join(__dirname,'qa',name);fs.mkdirSync(qa,{recursive:true});app.setPath('userData',fs.mkdtempSync(path.join(qa,'profile-')));
const log=v=>fs.appendFileSync(path.join(qa,'trace.jsonl'),JSON.stringify({ts:Date.now(),...v})+'\n');
const fail=e=>{log({err:String(e.stack||e)});app.exit(2)};
process.on('uncaughtException',fail);process.on('unhandledRejection',fail);
dialog.showErrorBox=(a,b)=>fail(a+' '+b);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const old=flavor==='old', root=path.join(__dirname,old?'../app':'app');
const opts={size:+scale,roam:false,random:false,talk:false,pass:true,quality:mode};
fs.writeFileSync(path.join(app.getPath('userData'),'saren.json'),JSON.stringify({opts}));
const host=require(path.join(root,'main.js'));
const act=s=>host.win().webContents.executeJavaScript(s);
function sample(){
 const metrics=app.getAppMetrics();
 return {pids:metrics.map(p=>p.pid),cpu:metrics.reduce((s,p)=>s+p.cpu.cumulativeCPUUsage,0),ws:metrics.reduce((s,p)=>s+p.memory.workingSetSize,0)/1024,privateMB:metrics.reduce((s,p)=>s+(p.memory.privateBytes||0),0)/1024};
}
async function run(){
 await wait(1400);
 const w=host.win();if(!w||!await act('window.__dshPetDebug.configOk'))throw Error('startup');
 log({meta:{flavor,duration,rounds,warmup,opts,logical:os.cpus().length,cpu:os.cpus()[0].model,desktop:screen.getAllDisplays().map(d=>[d.size,d.scaleFactor,d.displayFrequency]),features:app.getGPUFeatureStatus(),version:process.versions.electron,metric:app.getAppMetrics()[0],visible:w.isVisible()}});
 await act('window.__plots=[];window.__mode="idle";window.__pulses=0;window.__swap=0;const originalStop=current.handleEnded.bind(current),prevBounds=current.sendBounds.bind(current);current.sendBounds=function(...a){window.__pulses++;return prevBounds(...a)};const periodic=()=>{let x=document.querySelector("video.is-front");if(!x)return;let q=x.getVideoPlaybackQuality();let s=x.dataset.benchCycle;if(!s||+s!==window.__swap){s=String(window.__swap);x.dataset.benchCycle=s}let last=window.__plots.at(-1);if(!last||last.key!==s||last.total>q.totalVideoFrames)window.__plots.push({key:s,total:q.totalVideoFrames,drop:q.droppedVideoFrames});else{last.total=q.totalVideoFrames;last.drop=q.droppedVideoFrames}};const oldSwap=current.switchTo.bind(current);current.switchTo=function(...args){periodic(); window.__swap++;return oldSwap(...args)};window.__start=(name)=>{window.__mode=name;current.stopMove();current.workState=null;current.workOn=false;current.facing="left";if(name==="walk"){current.customPos=null;current.position();current.animations.moves.default.minDist=175;current.animations.moves.default.maxDist=175;current.tryMove("walk")}else if(name==="working")signal("working");else current.playOnce(name)};current.handleEnded=function(){periodic();if(window.__mode==="idle")return originalStop();if(window.__mode==="walk"){current.stopMove();current.facing=current.facing==="left"?"right":"left";if(current.tryMove("walk")===false)current.playOnce("walk")}else current.playOnce(window.__mode)};window.__read=()=>{let x=document.querySelector("video.is-front");let q=x.getVideoPlaybackQuality();return {anim:current.anim,gen:current.gen,url:x.src.split("/").pop(),w:x.videoWidth,h:x.videoHeight,paused:x.paused,n:q.totalVideoFrames,d:q.droppedVideoFrames,t:x.currentTime,pulses:window.__pulses,err:window.__dshPetDebug.errors}};window.__start("idle");true');
 await act('window.accFrames=0;window.accDrops=0;let videoSource=current.switchTo.bind(current);current.switchTo=function(...a){let x=document.querySelector("video.is-front"),g=this.gen;let q=x?.getVideoPlaybackQuality();const r=videoSource(...a);if(q&&this.gen!==g){window.accFrames+=q.totalVideoFrames;window.accDrops+=q.droppedVideoFrames}return r};let baseRead=window.__read;window.__read=()=>{let a=baseRead();return {...a,frames:a.n+window.accFrames,drops:a.d+window.accDrops}};true');
 let tag='warmup';
 const pulse=async()=>{const time=performance.now(),stat=sample(),v=await act('__read()');log({tag,time,...stat,...v})};
 await pulse();if(+warmup)await wait(+warmup*1000);
 for(let rep=0;rep<+rounds;rep++){
  const group=scenes.split(',');
  for(const scene of group){
   tag='setup';
   const real=scene==='hidden'?'idle':scene;
   if(scene==='panel')host.showPanel();
   await act('__start('+JSON.stringify(scene==='panel'?'idle':real)+');true');
   await wait(480);
   if(scene==='hidden'){w.sarenHidden=true;w.hide();await wait(950)}
   tag=rep+'-'+scene;const begin=performance.now();await pulse();
   for(let sec=1;sec<=+duration;sec++){await wait(Math.max(10,begin+sec*1000-performance.now()));await pulse()}
   if(scene==='hidden'){w.sarenHidden=false;w.showInactive();await wait(400)}
   if(scene==='panel'){host.panel()?.close();await wait(300)}
  }
 }
 log({done:true});app.quit()
}
app.whenReady().then(run).catch(fail);

