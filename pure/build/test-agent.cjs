const {integration,listen}=require('../app/agent');
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
fs.mkdirSync(path.join(__dirname,'../qa'),{recursive:true});
const dir=fs.mkdtempSync(path.join(__dirname,'../qa/hook-check-'));
const h=integration(path.join(__dirname,'../../pkg'),dir,{});
const {spawn}=require('child_process');
const recv=[];
const server=listen((c,a)=>recv.push([c,a]),err=>{throw err});
async function trigger(cmd,msg,expected=0){
  return new Promise((resolve,reject)=>{
    const args=cmd.replaceAll('\\','/').split('"');
    assert.equal(args[1],h.local.replaceAll('\\','/'));
    const proc=spawn(h.local,args[2].trim().split(' '),{windowsHide:true,timeout:5000});
    let txt='';proc.stderr.on('data',d=>txt+=d);proc.on('error',reject);
    proc.on('close',code=>{if(code!==expected)reject(new Error(cmd+' '+code+' '+txt));else resolve()});
    proc.stdin.end(typeof msg==='string'?msg:JSON.stringify(msg));
  });
}
const wait=t=>new Promise(r=>setTimeout(r,t));
async function run(){
 for(const provider of ['codex','agy','claude']){
   const file=h.files[provider], orig=provider==='agy'?{custom:{enabled:true}}:{custom:2,hooks:{Stop:[{hooks:[{type:'command',command:'original'}]}]}};
   fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(orig));
   h.update(provider,true);h.update(provider,true);assert(h.installed(provider));
   const data=JSON.parse(fs.readFileSync(file));const ag=provider==='agy';
   const handlers=ag?data['saren-newyear-companion']:data.hooks;
   for (const [event,extra,state] of [
    [ag?'PreInvocation':'UserPromptSubmit',{},'thinking'],['PreToolUse',{},'working'],['PostToolUse',{},'result'],
    [ag?'PostToolUse':'PermissionRequest',ag?{error:'test'}:{},ag?'error':'waiting'],['Stop',{},'success'],
    [ag?'Stop':provider==='claude'?'StopFailure':'PostModelRequest',ag?{terminationReason:'ERROR'}:{status:'failed'},'error']
   ]){
     const last=handlers[event].at(-1);const cmd=(last.hooks?.[0]||last).command;
     const prev=recv.length;await trigger(cmd,{[ag?'hookEventName':'hook_event_name']:event,...extra});
     for(let tries=0;tries<50&&prev===recv.length;tries++)await wait(30);
     assert.equal(recv.length,prev+1);assert.deepEqual(recv.at(-1),[provider,state]);
   }
   h.update(provider,false);assert(!h.installed(provider));assert.deepEqual(JSON.parse(fs.readFileSync(file)),orig);
   console.log(provider,'PASS: install, merge, repeat, event transport, remove');
 }
 // Verify token-speed CLI mapping (tps <30 / 30-79 / >=80) and Hook TPS extraction
 for (const [args, expected] of [
  [['tps','18'], 'working-low'],
  [['tps','55'], 'working-mid'],
  [['tps','120'], 'working-high'],
  [['working','92'], 'working-high']
 ]) {
   const prev = recv.length;
   const cmd = '"' + h.local + '" ' + args.join(' ');
   await trigger(cmd, {});
   for(let tries=0;tries<50&&prev===recv.length;tries++)await wait(30);
   assert.equal(recv.length, prev+1);assert.deepEqual(recv.at(-1), ['cli', expected]);
 }
 const prevHook = recv.length;
 await trigger('"' + h.local + '" --hook codex', { hook_event_name: 'PostModelRequest', usage: { output_tokens: 200, duration_ms: 2000 } });
 for(let tries=0;tries<50&&prevHook===recv.length;tries++)await wait(30);
 assert.equal(recv.length, prevHook+1);assert.deepEqual(recv.at(-1), ['codex', 'working-high']);
 await generated();
 console.log('Agent tests:',recv.length,'events OK');
}
server.once('listening',()=>run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close()));

async function generated(){
 const exe='"'+h.local+'" ',hook=exe+'--hook codex';
 const expected=t=>t<30?'working-low':t<80?'working-mid':'working-high';
 async function check(cmd,msg,event,code=0){
   const prev=recv.length;
   await trigger(cmd,msg,code);
   if(event)for(let i=0;i<50&&recv.length===prev;i++)await wait(10);
   else await wait(20);
   assert.equal(recv.length-prev,event?1:0,cmd);
   if(event)assert.deepEqual(recv.at(-1),[cmd===hook?'codex':'cli',event]);
 }
 const scopes=[p=>p,p=>({usage:p}),p=>({metrics:p}),p=>({response:p}),p=>({response:{usage:p}})];
 for(const t of [0,0.01,18,29.999,30,30.001,55,79.999,80,80.001,120,10000]){
   for(const cmd of ['working','tps'])await check(exe+cmd+' '+t,{},expected(t));
   for(const [i,scope] of scopes.entries()){
     const key=['tps','tokens_per_second','tok_per_sec'][i%3];
     await check(hook,{hook_event_name:'PreToolUse',...scope({[key]:t})},expected(t));
   }
 }
 for(const t of [1,29,30,79,80,81])for(const [i,scope] of scopes.entries()){
   const field=['elapsed_ms','latency_ms','duration_ms','duration_sec','duration'][i];
   const data={[i%2?'completion_tokens':'output_tokens']:t*3,[field]:i<3?3000:3};
   await check(hook,{hookEventName:'PostModelRequest',...scope(data)},expected(t));
 }
 for(const arg of ['-1','NaN','Infinity','1e999','bad'])await check(exe+'tps '+arg,{},null,64);
 for(const info of [{isError:true},{is_error:true},{exit_code:-2}])
   await check(hook,{hook_event_name:'PostToolUse',tool_response:info},'error');
 for(const [extra,expected] of [[{fullyIdle:false},'working'],[{terminationReason:'USER_CANCELED'},'idle'],
   [{terminationReason:'MAX_TURNS'},'error'],[{error:'failed'},'error'],[{fullyIdle:false,tps:80},'working-high']])
   await check(hook,{hookEventName:'Stop',...extra},expected);
 for(const msg of ['{bad','[]',{}, {hookEventName:'PostModelRequest',tps:'Infinity'}, {hookEventName:'unknown'}])
   await check(hook,msg,null);
 const prefix=JSON.stringify({hookEventName:'Stop',text:'咲'.repeat(300000)});
 const limit=prefix+' '.repeat(1048576-Buffer.byteLength(prefix));
 await check(hook,limit,'success');
 await check(hook,limit+' ',null);
}
