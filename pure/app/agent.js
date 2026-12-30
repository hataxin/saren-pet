'use strict';
const fs=require('node:fs'),path=require('node:path'),net=require('node:net'),os=require('node:os');
const types=['thinking','working','result','waiting','success','error'];
const speedStates=['working-low','working-mid','working-high'];
const clients={codex:'Codex',agy:'Antigravity',claude:'Claude Code',cli:'本地命令'};
const {randomUUID,createHash}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const channel='\\\\.\\pipe\\NewYearSaren.State.v1';
function listen(accept,fail){
 const srv=net.createServer(socket=>{
   let line='';
   socket.setTimeout(1200,()=>socket.destroy());socket.on('error',()=>socket.destroy());
   socket.on('data',chunk=>{
     line+=chunk.toString('utf8');
     if(line.length>48){socket.destroy();return}
     if(!line.includes('\n'))return;
     const match=/^(codex|agy|claude|cli) (thinking|working|working-low|working-mid|working-high|result|waiting|success|error|idle)\n$/.exec(line);
     socket.removeAllListeners('data');socket.end();
     if(match)accept(match[1],match[2]);
   })
 });
 srv.on('error',fail);srv.listen(channel);return srv;
}
const digest=text=>createHash('sha256').update(text).digest('hex').slice(0,24);
const tag='saren-newyear-companion';
function integration(baseDir,home=os.homedir(),env=process.env){
 const local=path.join(baseDir,'SarenLink.exe');
 const files={codex:path.join(env.CODEX_HOME||path.join(home,'.codex'),'hooks.json'),agy:path.join(home,'.gemini','config','hooks.json'),claude:path.join(env.CLAUDE_CONFIG_DIR||path.join(home,'.claude'),'settings.json')};
 function spec(id){
   if(!Object.hasOwn(files,id))throw Error('不支持这个客户端。');
   const exe=local.replaceAll('\\','/');
   if(/[!%$&|<>\x60"\r\n^]/.test(exe))throw Error('请把桌宠目录移到不含命令行特殊符号的路径再接入。');
   const command='"'+exe+'" --hook '+id;
   const handler={type:'command',command,timeout:3};
   const grouped=[{matcher:'.*',hooks:[handler]}];
   if(id==='agy')return {[tag]:{PreInvocation:[handler],PreToolUse:grouped,PostToolUse:grouped,Stop:[handler]}};
   const events=['UserPromptSubmit','PreToolUse','PostToolUse','PermissionRequest','Stop','Interrupt'];
   if(id==='codex')events.push('PostModelRequest');
   else events.push('PostToolUseFailure','StopFailure');
   return {hooks:Object.fromEntries(events.map(ev=>[ev,[{hooks:[handler]}]]))};
 }
 function read(id){
   const file=files[id], raw=fs.existsSync(file)?fs.readFileSync(file,'utf8'):null;
   const data=raw===null?{}:JSON.parse(raw.replace(/^\uFEFF/,''));
   if(!data||typeof data!=='object'||Array.isArray(data))throw Error('现有配置格式异常，已保留原文件。');
   return {file,raw,data};
 }
 const ours=(cmd,id)=>typeof cmd==='string'&&/^"[^"\r\n]+\/SarenLink\.exe" --hook (codex|agy|claude)$/.test(cmd)&&cmd.endsWith(' '+id);
 const hasCommand=(data,id)=>Object.values(data.hooks||{}).some(groups=>Array.isArray(groups)&&groups.some(g=>Array.isArray(g?.hooks)&&g.hooks.some(h=>ours(h?.command,id))));
 function installed(id){
   try{
     const {data}=read(id);
     return id==='agy'?ours(data[tag]?.Stop?.[0]?.command,id):hasCommand(data,id);
   }catch{return false}
 }
 // A merged [] is indistinguishable from a missing event. Restore original
 // formatting and empty containers only for an unchanged installation, never
 // overwrite subsequent edits or trust a backup solely by its file name.
 function previousText(file,raw,data,plan){
   const parent=path.dirname(file),prefix=path.basename(file)+'.saren-',suffix='-'+digest(raw)+'.bak';
   const backup=fs.readdirSync(parent,{withFileTypes:true})
     .filter(e=>e.isFile()&&e.name.startsWith(prefix)&&e.name.endsWith(suffix))
     .map(e=>e.name).sort().at(-1);
   if(!backup)return null;
   try{
     const saved=fs.readFileSync(path.join(parent,backup),'utf8');
     const prior=JSON.parse(saved.replace(/^\uFEFF/,''));
     if(plan.hooks&&prior?.hooks&&typeof prior.hooks==='object'&&!Array.isArray(prior.hooks)){
       for(const event of Object.keys(plan.hooks)){
         const arr=prior.hooks[event];
         if(Array.isArray(arr)&&!arr.length&&!Object.hasOwn(data.hooks||{},event))delete prior.hooks[event];
       }
       if(!Object.keys(prior.hooks).length)delete prior.hooks;
     }
     return isDeepStrictEqual(prior,data)?saved:null;
   }catch{return null}
 }
 function update(id,enable){
   if(!Object.hasOwn(files,id))throw Error('未知客户端');
   if(enable&&!fs.existsSync(local))throw Error('请完整解压，确认 SarenLink.exe 与主程序在同一目录。');
   const {file,raw,data}=read(id);
   const plan=spec(id);
   const original=structuredClone(data);
   if(id==='agy'){
     if(Object.hasOwn(data,tag)){
       const command=data[tag]?.Stop?.[0]?.command;
       const expected=structuredClone(plan[tag]);
       expected.Stop[0].command=command;
       if(!ours(command,id)||!isDeepStrictEqual(data[tag],expected))throw Error('配置中有同名或自定义项目，未覆盖。');
     }
     if(enable)data[tag]=plan[tag];else delete data[tag];
   }else {
     if(!enable&&!hasCommand(data,id))return;
     if(data.hooks===undefined)data.hooks={};
     if(!data.hooks||Array.isArray(data.hooks)||typeof data.hooks!=='object')throw Error('hooks 不是对象，已取消。');
     for(const [event,groups] of Object.entries(plan.hooks)){
       const before=Object.hasOwn(data.hooks,event)?data.hooks[event]:[];
       if(!Array.isArray(before))throw Error('现有 '+event+' 配置不兼容，未修改。');
       const next=before.flatMap(g=>{
         if(!Array.isArray(g?.hooks))return [g];
         const filtered=g.hooks.filter(h=>!ours(h?.command,id));
         return filtered.length===g.hooks.length?[g]:filtered.length?[{...g,hooks:filtered}]:[];
       });
       if(enable)next.push(...groups);
       if(next.length)data.hooks[event]=next;
       else if(before.length)delete data.hooks[event];
     }
     if(!Object.keys(data.hooks).length)delete data.hooks;
   }
   if(isDeepStrictEqual(original,data))return;
   fs.mkdirSync(path.dirname(file),{recursive:true});
   if(fs.lstatSync(file,{throwIfNoEntry:false})?.isSymbolicLink())throw Error('检测到链接文件，请手动合并。');
   const restored=!enable&&raw!==null?previousText(file,raw,data,plan):null;
   const next=restored??(JSON.stringify(data,null,2)+'\n');
   const base=file+'.saren-'+Date.now()+'-'+randomUUID().slice(0,12);
   const suffix=enable?'-'+digest(next):'';
   if(raw!==null)fs.copyFileSync(file,base+suffix+'.bak',fs.constants.COPYFILE_EXCL);
   const temp=base+'.tmp';
   fs.writeFileSync(temp,next,{flag:'wx',mode:0o600});
   try{
     const current=fs.existsSync(file)?fs.readFileSync(file,'utf8'):null;
     if(raw!==current)throw Error('配置刚被修改，请重试。');
     fs.renameSync(temp,file);
   }finally{if(fs.existsSync(temp))fs.unlinkSync(temp)}
 }
 return {files,installed,update,spec,local};
}
module.exports={clients,listen,integration,types,speedStates};
