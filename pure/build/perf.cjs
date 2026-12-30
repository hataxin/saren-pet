// Measure the application handler AND renderer delivery. No external clients or user settings.
const {app,dialog}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const qa=path.join(__dirname,'../qa');
fs.mkdirSync(qa,{recursive:true});
const dir=fs.mkdtempSync(path.join(qa,'profile-'));
app.setPath('appData',dir);app.setPath('userData',dir);
process.env.CODEX_HOME=process.env.CLAUDE_CONFIG_DIR=process.env.USERPROFILE=dir;
fs.writeFileSync(path.join(dir,'saren.json'),JSON.stringify({opts:{pass:true,roam:false,random:false}}));
const out=path.join(qa,'perf.json');
const fail=e=>{fs.writeFileSync(out,JSON.stringify({error:String(e.stack||e)}));app.exit(2)};
dialog.showErrorBox=(t,e)=>fail(e);
process.on('uncaughtException',fail);
process.on('unhandledRejection',fail);
const host=require('../app/main.js');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const read=(w,source)=>w.webContents.executeJavaScript(source);
setTimeout(()=>fail('timeout'),90000);
app.whenReady().then(async()=>{
  host.showPanel('agent');
  await wait(1500);
  const p=host.panel(),pet=host.win();
  host.configure({agent:true});
  await wait(350);
  assert.ok(host.snapshot().pipe);
  const result={electron:process.versions.electron,events:1000};
  // executeJavaScript can overtake Electron IPC. Wait until the panel's
  // existing change handler has consumed the last numbered message.
  let messages=0,serial=0;
  await read(p,`window.delivered=0;
    window.tea.watch(msg=>{
      if(msg.testSerial)window.delivered=msg.testSerial;
      if(window.onDelivery)window.onDelivery();
    });
    window.afterDelivery=n=>new Promise(resolve=>{
      window.onDelivery=()=>{
        if(window.delivered<n)return;
        window.onDelivery=null;
        resolve(document.getElementById("signal").textContent);
      };
      window.onDelivery();
    });true`);
  const drain=()=>read(p,'window.afterDelivery('+serial+')');
  const send=p.webContents.send.bind(p.webContents);
  p.webContents.send=(key,...args)=>{if(key==='changes'){messages++;args[0].testSerial=++serial}return send(key,...args)};
  for(const scenario of ['repeat','mixed']){
    const samples=[];
    for(let i=0;i<8;i++){
      host.report('agy','working-mid');
      const before=await drain();
      assert.ok(before.includes('Antigravity'),before);
      messages=0;
      const start=performance.now();
      for(let j=0;j<result.events;j++){
        const source=scenario==='repeat'?'codex':['codex','agy','claude'][j%3];
        host.report(source,'working-mid');
      }
      const dispatch=performance.now()-start;
      const label=await drain();
      assert.ok(label.includes('Codex')&&label.includes('加速处理中'),label);
      if(i)samples.push({dispatch,throughUI:performance.now()-start,messages});
    }
    const median=k=>samples.map(s=>s[k]).sort((a,b)=>a-b)[3];
    result[scenario]={dispatch:median('dispatch'),throughUI:median('throughUI'),messages:median('messages'),samples};
  }
  p.close();host.configure({agent:false});await wait(450);
  const times=[];
  for(let i=0;i<102;i++){
    const [id,anim]=[['thinking','idle'],['working-low','run'],['working-mid','charge'],['working-high','dash'],['result','result'],['waiting','waiting'],['success','success|five'],['error','error']][i%8];
    const delay=await read(pet,'new Promise(resolve=>{const start=performance.now(); signal('+JSON.stringify(id)+'); const check=()=>{const v=document.querySelector("video.is-front");if(v&&/\\/('+anim+')-/.test(v.src)&&v.readyState>=2&&!v.paused){v.requestVideoFrameCallback(()=>resolve(performance.now()-start));return}requestAnimationFrame(check)};check();setTimeout(()=>resolve(-1),1500)})');
    assert.ok(delay>0,id);times.push(delay);
  }
  const sorted=[...times].sort((a,b)=>a-b);
  result.firstFrames={n:times.length,p50:sorted[51],p95:sorted[96],max:sorted.at(-1),times};
  assert.equal(await read(pet,'window.__dshPetDebug.errors.length'),0);
  fs.writeFileSync(out,JSON.stringify(result,null,2));
  app.quit();
});
