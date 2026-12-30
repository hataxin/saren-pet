const {app,dialog}=require('electron');
const fs=require('fs'),path=require('path'),{spawnSync}=require('node:child_process');
const dir=path.join(__dirname,'../qa');
fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'log.txt'),'');
const log=(...v)=>fs.appendFileSync(path.join(dir,'log.txt'),v.map(a=>typeof a==='string'?a:JSON.stringify(a)).join(' ')+'\n');
process.on('uncaughtException',e=>{log(e.stack);app.exit(3)});
process.on('unhandledRejection',e=>{log(e.stack);app.exit(4)});
dialog.showErrorBox=(title,text)=>{log(title,text);app.exit(2)};
const profile=fs.mkdtempSync(path.join(dir,'dev-'));
app.setPath('appData',profile);app.setPath('userData',profile);
process.env.CODEX_HOME=process.env.CLAUDE_CONFIG_DIR=process.env.USERPROFILE=profile;
app.on('web-contents-created',(_,wc)=>{wc.on('console-message',(_e,lv,msg,no,s)=>{if(lv>0)log('R',lv,msg,no,s)});wc.on('did-fail-load',(_,code,reason,url)=>log('fail',reason,url));wc.on('preload-error',(_,p,e)=>log('preload',p,e.stack));});
setTimeout(()=>{log('timed out');app.exit(9)},90000);
const s=require('../app/main.js'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const run=(w,src)=>w.webContents.executeJavaScript(src);
async function snap(w,key){const img=await w.webContents.capturePage();fs.writeFileSync(path.join(dir,key+'.png'),img.toPNG())}
app.whenReady().then(async()=>{
 await wait(950);
 const pet=s.win();const read=()=>run(pet,'({debug:window.__dshPetDebug,skin:current?.skin,anim:current?.anim,work:current?.workState,hold:!!current?.errorHold,video:document.querySelector("video.is-front")?.readyState,src:document.querySelector("video.is-front")?.src,rc:document.querySelector(".pet-hit")?.getBoundingClientRect().toJSON()})');
 log('pet',await read());await snap(pet,'pet');
 s.showPanel();await wait(1000);const p=s.panel();
 log('ui',await run(p,'[innerWidth,innerHeight,document.getElementById("actor").readyState,document.getElementById("daily").offsetHeight]'));await snap(p,'settings');
 const check=(v,label)=>{log('check',label,!!v);if(!v)throw Error(label)};

 // 1. Verify 4 skins switcher + dress-change transformation animation
 check(await run(p,'document.querySelectorAll("#skins button").length===4 && document.querySelector(".linkbox").getBoundingClientRect().bottom<document.querySelector("footer").getBoundingClientRect().top && document.querySelector("[data-toggle=memes]").ariaChecked==="true"'),'settings fit with 4 skins');
 for(const nextSkin of ['summer','xmas','flame']){
   const catalog=require('../app/catalog.json');
   const action=catalog.skins.find(s=>s.id===nextSkin).reveal;
   const expectedLabel=catalog.bySkin[nextSkin].find(r=>r[0]===action)[1];
   await run(p,'document.querySelector("#skins [data-skin='+nextSkin+']").click()');
   await wait(320); // mid-transformation capture on summer
   if(nextSkin==='summer')await snap(p,'dress-mid');
   await wait(980); // transformation complete
   const st=await read();
   check(st.skin===nextSkin && st.src.includes('/'+nextSkin+'/') && st.video>=2,'pet switched to '+nextSkin);
   check(await run(p,'document.querySelector("#actor").src.includes("/'+nextSkin+'/") && document.querySelector("#caption").textContent==='+JSON.stringify(expectedLabel)),'ui switched to '+nextSkin);
   await snap(p,'skin-'+nextSkin);
 }
 // A rapid reversal before the swap must cancel both previews.
 await run(p,'document.querySelector("#skins [data-skin=summer]").click();document.querySelector("#skins [data-skin=flame]").click()');
 await wait(1150);
 check((await read()).skin==='flame'&&await run(p,'skin==="flame"&&!pendingSkin&&document.querySelector("#sceneBg").src.endsWith("/flame.png")'),'rapid reversal');
 // Switch back to newyear cleanly
 await run(p,'document.querySelector("#skins [data-skin=newyear]").click()');
 await wait(1300);
 check((await read()).skin==='newyear','switched back to newyear');

 for(const [q,h] of Object.entries({eco:360,hd:720,balanced:540,auto:540})){
   await run(p,'document.querySelector("[data-quality='+q+']").click()');await wait(480);
   check(await run(p,'document.querySelector("#actor").videoHeight==='+h)&&await run(pet,'document.querySelector("video.is-front").videoHeight==='+h),'quality '+q);
 }
 const hasMeme=key=>run(pet,'(()=>{const b=current.bubble,m=b.querySelector("img.pet-bub-img");return b.classList.contains("is-on")&&b.classList.contains("has-img")&&m?.naturalWidth===256&&m.alt==='+JSON.stringify(key)+'&&b.textContent.trim().length>0})()');
 for(const tab of ['gallery','memes','agent']){
  await run(p,'document.querySelector("[data-page='+tab+']").click()');await wait(420);await snap(p,tab);
  if(tab==='gallery'){
   check(await run(p,'document.querySelectorAll("#grid button").length===14 && !document.getElementById("desc") && document.querySelector("#grid").getBoundingClientRect().bottom<=document.querySelector("footer").getBoundingClientRect().top'),'gallery fits');
   await run(p,'document.querySelector("[data-group=跑动]").click()');await wait(200);
   check(await run(p,'document.querySelectorAll("#grid button:not([hidden])").length===3'),'group');
   await run(p,'document.querySelector("[data-group=全部]").click();document.querySelector("[data-act=fan]").click()');await wait(600);
   check((await read()).anim==='fan','select');
  }
  if(tab==='memes'){
    const keys=await run(p,'[...document.querySelectorAll("#memeGrid img")].filter(i=>i.naturalWidth===256).map(i=>i.closest("button").dataset.meme)');
    check(keys.length===18,'18 full resolution images');
    await run(p,'document.querySelectorAll("#memeGrid button")[0].click()');await wait(160);
    check(await hasMeme(keys[0]),'sticker preview');
  }
 }
 s.configure({agent:true,pass:true,roam:false});await wait(400);
 const send=async(prov,data)=>{
  const proc=spawnSync(path.join(__dirname,'../../pkg/SarenLink.exe'),['--hook',prov],{input:JSON.stringify(data),windowsHide:true,encoding:'utf8',timeout:3000});
  await wait(300);log(prov,proc.status,s.snapshot().last,(await read()).anim)
 };
 await send('codex',{hook_event_name:'UserPromptSubmit'});
 check((await read()).anim==='idle'&&await hasMeme('让我想想'),'thinking');
 await send('agy',{hookEventName:'PreToolUse'});
 check((await read()).anim==='charge','working default charge');
 await send('codex',{hook_event_name:'PostModelRequest',usage:{output_tokens:20,duration_ms:1000}});
 check((await read()).anim==='run','tps low run');
 await send('codex',{hook_event_name:'PostModelRequest',usage:{output_tokens:180,duration_ms:1500}});
 check((await read()).anim==='dash','tps high dash');
 await send('codex',{hook_event_name:'PermissionRequest'});
 check((await read()).anim==='waiting'&&await hasMeme('等你确认哦'),'waiting');
 const boot=(await read()).debug.bootAt;
 for(const size of [224,656,400,392]){
   s.configure({size});await wait(180);
   const result=await read();
   check(result.debug.bootAt===boot&&result.anim==='waiting'&&Math.abs(result.rc.width-0.375*size)<.01,'resize without reload '+size);
 }
 await run(pet,'signal("working-low");pausePet(true);signal("working-high");true');
 await wait(120);
 check(await run(pet,'current.parked&&!current.pending&&current.videoA.paused&&current.videoB.paused'),'pause during loading');
 await run(pet,'pausePet(false);true');await wait(400);
 check(await run(pet,'current.video.src.includes("/dash-")&&!current.pending&&!current.video.paused'),'resume latest signal');
 const doneSet=new Set();let prev=null;
 for(let r=0;r<3;r++){await send('claude',{hook_event_name:'Stop'});const a=(await read()).anim;check(a!==prev,'no repeat');doneSet.add(a);prev=a;}
 check(doneSet.has('success')&&doneSet.has('five'),'two celebrations');
 await send('agy',{hookEventName:'Stop',terminationReason:'ERROR'});
 await wait(1650);check((await read()).anim==='error'&&(await read()).hold,'error hold');
 s.configure({agent:false,pass:false});await wait(350);check(!(await read()).hold,'error cleared');
 await run(pet,'current.stopMove();current.playOnce("idle");current.setInteractive(true)');
 const rect=(await read()).rc;let x=Math.trunc(rect.x+rect.width/2),y=Math.trunc(rect.y+rect.height/2);
 const pos=pet.getContentBounds();
 const gesture=(type,dx,dy)=>pet.webContents.sendInputEvent({type,x:x+dx,y:y+dy,globalX:pos.x+x+dx,globalY:pos.y+y+dy,button:'left',clickCount:1,modifiers:type==='mouseUp'?[]:['leftButtonDown']});
 gesture('mouseDown',0,0);await wait(70);gesture('mouseUp',0,0);
 await wait(260);check((await read()).anim==='startle'&&await hasMeme('别突然戳我呀'),'click startle');
 s.configure({toss:false});await wait(120);
 const oldX=await run(pet,'current.pos.x');
 gesture('mouseDown',0,0);await wait(50);gesture('mouseMove',-62,0);await wait(210);gesture('mouseUp',-62,0);await wait(180);
 check(await run(pet,'current.pos.x==='+oldX+'-62&&current.throwRef===null&&!current.dragState.active'),'drag without toss');
 check((await read()).debug.errors.length===0,'no renderer errors');
 p.close();s.configure({pass:true,roam:false,random:false,talk:true});
 await run(pet,'current.stopThrow();current.stopMove();current.playOnce("idle")');await wait(450);
 const times=[];
 for(let i=0;i<102;i++){
   const id=['thinking','working-low','working-mid','working-high','result','waiting','success','error'][i%8];
   const expects=id==='thinking'?['idle']:id==='working-low'?['run']:id==='working-mid'?['charge']:id==='working-high'?['dash']:id==='success'?['success','five']:[id];
   const delay=await run(pet,'new Promise(resolve=>{let id='+JSON.stringify(id)+',ex='+JSON.stringify(expects)+',t=performance.now();signal(id);const check=()=>{let v=document.querySelector("video.is-front");if(ex.some(a=>v.src.includes("/"+a+"-")) && v.readyState>=2&&!v.paused){v.requestVideoFrameCallback(()=>resolve(performance.now()-t));return}if(performance.now()-t>1000)resolve(-1);else requestAnimationFrame(check)};check();setTimeout(()=>resolve(-2),1500)})');
   times.push(delay);if(delay<0)throw Error('Missing first frame for '+id);
 }
 const sorted=[...times].sort((a,b)=>a-b);
 const timing={n:times.length,first:times[0],p50:sorted[Math.floor(sorted.length*.5)],p95:sorted[Math.ceil(sorted.length*.95)-1],max:sorted.at(-1),times};
 log('latency',timing);fs.writeFileSync(path.join(dir,'latency.json'),JSON.stringify(timing));
 check(await run(pet,'document.querySelectorAll("video").length===2 && !current.pending && !window.__dshPetDebug.errors.length'),'stress');
 log('finish');app.quit()
});
