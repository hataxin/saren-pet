'use strict';
const {app,BrowserWindow,Menu,Tray,ipcMain,screen,dialog,nativeImage,clipboard,session,powerMonitor}=require('electron');
const path=require('node:path'),fs=require('node:fs');
const {createPetWindow}=require('./helper/main/windows');
const Saren=require('./policy');
const {defaults:initial,labels}=Saren;
const {clients,types,speedStates,listen,integration}=require('./agent');
const pack=require('./saren-config.json'),catalog=require('./catalog.json');
const pic=path.join(__dirname,'icons/saren.ico');
app.setName('咲恋桌宠');app.setAppUserModelId('Saren.Desktop.Pet');
if(process.env.SAREN_ACCEL!=='1')app.disableHardwareAcceleration();
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
const reels=require('./media.json'),lines=require('./lines.json');
const dev=!app.isPackaged;
const verify=process.argv.includes('--check');
if(verify)app.setPath('userData',fs.mkdtempSync(path.join(app.getPath('temp'),'SarenCheck-')));
const bin=dev?path.join(__dirname,'../../pkg'):path.dirname(process.execPath);
const hooks=verify?integration(bin,app.getPath('userData'),{}):integration(bin);
const prefs=path.join(app.getPath('userData'),'saren.json');

const skinIds=catalog.skins.map(s=>s.id);
let locked=false,connected=null;
const pauses=new Set();
function connections(force=false){
 if(!connected||force)connected=Object.fromEntries(['codex','agy','claude'].map(id=>[id,hooks.installed(id)]));
 return connected;
}
let opts={...initial},pose=null,first=!fs.existsSync(prefs),panel,tray,group,pipe,hidden=false,last='',status=null,timer,saveTimer;
const validate=delta=>Saren.validate(opts,delta,skinIds);
const legacyPrefs=path.join(app.getPath('appData'),'新春咲恋','saren.json');
try{const src=!verify&&!fs.existsSync(prefs)&&fs.existsSync(legacyPrefs)?legacyPrefs:prefs;const prev=JSON.parse(fs.readFileSync(src));validate(prev.opts);pose=Saren.pose(prev.pose);if(src===legacyPrefs)first=false}catch{}
function save(){
 clearTimeout(saveTimer);
 try{fs.mkdirSync(path.dirname(prefs),{recursive:true});fs.writeFileSync(prefs+'.tmp',JSON.stringify({opts,pose}));fs.renameSync(prefs+'.tmp',prefs)}
 catch(e){console.error('保存设置失败',e.message)}
}
function soon(){clearTimeout(saveTimer);saveTimer=setTimeout(save,450)}
const win=()=>group?.win;
const send=(what,data)=>{const p=win();if(p&&!p.isDestroyed())p.webContents.send('saren:command',{what,data})};
function snapshot(){
 return {opts,pose,hidden,locked,status,last,pipe:!!pipe?.listening,connected:connections(),battery:powerMonitor.isOnBatteryPower()};
}
let tooltip='',lastSecond=-1,lastSource='',lastState='',clockText='';
function notify(signalOnly=false){
 if(panel&&!panel.isDestroyed())panel.webContents.send('changes',signalOnly===true?{last,status}:snapshot());
 const next='咲恋桌宠'+(status?' · '+labels[status]:' · 双击打开设置');
 if(tray&&tooltip!==next){tray.setToolTip(next);tooltip=next}
}
function expire(){
 timer=null;status=null;send('signal',null);notify(true);
}
function report(source,state){
 if(!opts.agent||!Object.hasOwn(labels,state)||!Object.hasOwn(clients,source))return;
 const second=Math.floor(Date.now()/1000);
 const fresh=state==='idle'?null:state;
 const repeat=status===fresh&&!Saren.terminal(state);
 // Identical activity still renews the timeout. Preserve every terminal event.
 if(repeat&&status)timer.refresh();
 if(repeat&&last&&source===lastSource&&state===lastState&&second===lastSecond)return;
 if(second!==lastSecond)clockText=new Date(second*1000).toTimeString().slice(0,8);
 lastSecond=second;lastSource=source;lastState=state;
 last=clients[source]+' · '+labels[state]+' · '+clockText;
 if(!repeat){
   clearTimeout(timer);status=fresh;
   send('signal',status);
   timer=status?setTimeout(expire,Saren.timeout(state)):null;
 }
 notify(true);
}
function connect(enabled){
 if(pipe){pipe.close();pipe=null}
 last='';status=null;clearTimeout(timer);send('signal',null);
 if(!enabled)return;
 const server=listen((src,s)=>{if(pipe===server)report(src,s)},e=>{
   if(pipe!==server)return;
   last='联动通道不可用 · '+e.code;pipe=null;opts.agent=false;soon();notify();
 });
 pipe=server;
 pipe.on('listening',notify);
}
function showPanel(tab='daily'){
 if(panel&&!panel.isDestroyed()){
   if(panel.isMinimized())panel.restore();
   panel.show();panel.focus();panel.webContents.send('tab',tab);notify();return;
 }
 const area=screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
 const zoom=Math.min(1, (area.width-22)/996,(area.height-28)/686);
 const width=Math.round(996*zoom),height=Math.round(686*zoom);
 panel=new BrowserWindow({width,height,x:Math.round(area.x+(area.width-width)/2),y:Math.round(area.y+(area.height-height)/2),title:'咲恋桌宠',frame:false,resizable:false,fullscreenable:false,maximizable:false,show:false,autoHideMenuBar:true,icon:pic,backgroundColor:'#fffaf4',webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,preload:path.join(__dirname,'ui/preload.js')}});
 panel.setMenu(null);panel.webContents.setZoomFactor(zoom);
 panel.on('focus',()=>{connections(true);notify()});
 panel.once('ready-to-show',()=>{if(panel){panel.show();panel.focus()}});
 panel.on('closed',()=>{panel=null});
 panel.loadFile(path.join(__dirname,'ui/index.html'),{query:{tab}}).catch(e=>console.error(e.message))
}
function toggleHidden(){
 hidden=!hidden;const p=win();p.sarenHidden=hidden;
 if(hidden)p.hide();else p.showInactive();notify();
}
function perform(id){
 if(!catalog.bySkin[opts.skin].some(x=>x[0]===id))return;
 if(hidden)toggleHidden();send('play',id);
}
function configure(delta){
 const prev={...opts};validate(delta);
 if(Object.keys(initial).every(k=>prev[k]===opts[k]))return;
 soon();
 if(prev.agent!==opts.agent)connect(opts.agent);
 const p=win();
 if(prev.skin!==opts.skin&&hidden)toggleHidden();
 if(prev.top!==opts.top)p.setAlwaysOnTop(opts.top,'screen-saver');
 if(prev.pass!==opts.pass){group.ignore(true);group.syncPolling()}
 send('options',opts);
 notify();
}
function menu(){
 const item=(label,click)=>({label,click}),sep={type:'separator'};
 const skinRows=catalog.bySkin[opts.skin]||catalog.bySkin.newyear;
 const actionList=arr=>arr.map(([id,title])=>item(title,()=>perform(id)));
 Menu.buildFromTemplate([
  item('打开桌宠设置',()=>showPanel()),
  {label:'切换装扮',submenu:catalog.skins.map(s=>({type:'radio',label:s.name,checked:opts.skin===s.id,click:()=>configure({skin:s.id})}))},
  sep,
  ...['日常','跑动','工作','专属'].map((key,k)=>({label:['日常动作','跑动动作','工作状态','装扮专属'][k],submenu:actionList(skinRows.filter(x=>x[4]===key))})),
  sep,{type:'checkbox',label:'自由散步',checked:opts.roam,click:()=>configure({roam:!opts.roam})},
  {type:'checkbox',label:'鼠标穿透',checked:opts.pass,click:()=>configure({pass:!opts.pass})},
  {type:'checkbox',label:'AI Agent 联动',checked:opts.agent,click:()=>configure({agent:!opts.agent})},
  item('接入 Agent…',()=>showPanel('agent')),
  sep,item('回到原位',()=>{if(hidden)toggleHidden();send('home')}),item(hidden?'显示咲恋':'暂时隐藏',toggleHidden),
  item('退出桌宠',()=>app.quit())
 ]).popup();
}
function checkUI(e){return !!panel&&e.sender===panel.webContents}
function handler(){
 ipcMain.handle('saren:read',e=>{
   if(e.sender!==win()?.webContents)return null;
   const res={opts,pack,catalog,pose,first,status,lines,reels,geometry:group.geometry(),paused:!!win().sarenHidden||locked,battery:powerMonitor.isOnBatteryPower()};first=false;return res;
 });
 ipcMain.on('saren:pose',(e,v)=>{
   if(e.sender!==win()?.webContents)return;
   const next=Saren.pose(v);if(next){pose=next;soon()}
 });
 ipcMain.on('saren:menu',e=>{if(e.sender===win()?.webContents)menu()});
 ipcMain.on('saren:settings',e=>{if(e.sender===win()?.webContents)showPanel()});
 ipcMain.handle('action',async(e,op,val)=>{
   if(!checkUI(e))return;
   switch(op){
   case 'read':return {...snapshot(),catalog,reels,memes:pack.memes,memeMetaBySkin:pack.memeMetaBySkin||{}};
   case 'meme':
     if(typeof val==='string'&&Object.hasOwn(pack.memes,val)){
       if(hidden)toggleHidden();
       send('meme',val);
     }
     break;
   case 'options':configure(val);break;
   case 'home':if(hidden)toggleHidden();send('home');break;
   case 'reset':configure({...initial,agent:opts.agent,skin:opts.skin});break;
   case 'hide':toggleHidden();break;
   case 'play':perform(val);break;
   case 'min':panel.minimize();break;
   case 'close':panel.close();break;
   case 'quit':app.quit();break;
   case 'copy':{
     const arg=/^tps \d+$/.test(val)||types.includes(val)||speedStates.includes(val)?val:'working';
     clipboard.writeText("& '"+hooks.local.replaceAll("'","''")+"' "+arg);return true;
   }
   case 'hook':{
     if(!Object.hasOwn(hooks.files,val))return;
     const enable=!hooks.installed(val);
     const name=clients[val],verb=enable?'接入':'移除';
     const detail=(enable?'向下面的配置添加本地桌宠事件。只传递来源和状态，不会替你批准操作。':'从下面的配置移除咲恋事件。')+'\n'+hooks.files[val]+'\n已有文件会先备份。请在固定位置解压后再接入。';
     const answer=await dialog.showMessageBox(panel,{type:'question',title:verb+name,message:verb+' '+name+' 的联动？',detail,buttons:[verb,'取消'],cancelId:1,defaultId:1,noLink:true});
     if(answer.response!==0)return;
     try{hooks.update(val,enable);connections(true);if(enable&&!opts.agent)configure({agent:true});notify();
       return enable?(val==='codex'?'已添加。重开 Codex，在设置的 Hooks 页或 /hooks 中审核。':'已添加。请重新打开 '+name+' 会话。'):'已移除。重开会话后生效。'
     }catch(err){return '未改动配置。'+err.message.slice(0,100)}
   }
   }
   return null;
 });
}
function ready(){
 Menu.setApplicationMenu(null);
 session.defaultSession.setPermissionRequestHandler((_,__,allow)=>allow(false));
 session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_,cb)=>cb({cancel:true}));
 app.on('web-contents-created',(_,wc)=>{wc.setWindowOpenHandler(()=>({action:'deny'}));wc.on('will-navigate',e=>e.preventDefault())});
 group=createPetWindow({BrowserWindow,screen,ipcMain},opts);
 handler();
 tray=new Tray(nativeImage.createFromPath(pic));tray.on('right-click',menu);tray.on('double-click',()=>showPanel());tray.on('click',()=>showPanel());

 const suspend=()=>{const w=win();if(!w||w.isDestroyed())return;w.sarenPause=!!(locked||w.sarenHidden||!w.isVisible());group.syncPolling();send('paused',w.sarenPause);if(panel&&!panel.isDestroyed())panel.webContents.send('power',locked)};
 win().on('hide',suspend);win().on('show',suspend);
 for(const [start,end] of [['lock-screen','unlock-screen'],['suspend','resume']]){
   powerMonitor.on(start,()=>{pauses.add(start);locked=true;suspend()});
   powerMonitor.on(end,()=>{pauses.delete(start);locked=pauses.size>0;suspend()});
 }
 for(const ev of ['on-battery','on-ac'])powerMonitor.on(ev,()=>{send('battery',powerMonitor.isOnBatteryPower());notify()});
 if(opts.agent)connect(true);
 notify();
 if(verify){
   const timeout=setTimeout(()=>app.exit(6),17000);
   showPanel();
   Promise.all([win(),panel].map(w=>new Promise(resolve=>w.webContents.once('did-finish-load',resolve)))).then(async()=>{
     await new Promise(resolve=>setTimeout(resolve,1400));
     const petOK=await win().webContents.executeJavaScript('window.__dshPetDebug.configOk && !window.__dshPetDebug.errors.length && document.querySelector("video.is-front")?.readyState>=2');
     const uiOK=await panel.webContents.executeJavaScript('document.getElementById("actor").readyState>=2 && document.getElementById("sceneBg")?.naturalWidth===1024 && document.getElementById("sceneBg")?.naturalHeight===1536 && document.querySelectorAll("#skins button").length===4 && document.querySelectorAll("#grid button").length===14 && !document.getElementById("desc") && document.querySelectorAll("#memeGrid button").length===18 && [...document.querySelectorAll("#memeGrid img")].every(img=>img.naturalWidth===256)');
     clearTimeout(timeout);app.exit(petOK&&uiOK&&fs.existsSync(hooks.local)?0:7);
   }).catch(()=>app.exit(8));
 }else if(process.argv.includes('--settings'))showPanel();
}
if(!app.requestSingleInstanceLock())app.quit();
else{
 app.on('second-instance',()=>{if(app.isReady()){if(hidden)toggleHidden();showPanel()}});
 app.on('window-all-closed',()=>{});
 app.on('before-quit',()=>{if(!verify)save();tray?.destroy();tray=null;pipe?.close()});
 app.whenReady().then(ready).catch(err=>{console.error(err.stack);dialog.showErrorBox('咲恋桌宠启动失败',err.message);app.exit(1)});
}
if(dev)module.exports={showPanel,win,panel:()=>panel,configure,perform,report,snapshot,send,group:()=>group};
