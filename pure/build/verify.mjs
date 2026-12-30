import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {SKIN_IDS} from './skins.mjs';
import {skinLibrary,loops} from './library.mjs';
import {poseAt} from './costume.mjs';
import {checkAlpha} from './alpha.mjs';
import {checkStickers,checkScenes} from './verify-rig.mjs';
const dir=fileURLToPath(new URL('../app/',import.meta.url)),json=name=>JSON.parse(fs.readFileSync(dir+name+'.json'));
// Opt-in shortcut for repeated local checks. A normal run always decodes every frame.
function fingerprint(){
 const hash=createHash('sha256');
 const root=new URL('../',import.meta.url);
 for(const group of ['app/','spine/','build/']){
   for(const entry of fs.readdirSync(new URL(group,root),{recursive:true}).sort()){
     const key=group+entry.replaceAll('\\','/');
     const file=new URL(key,root);
     if(!fs.statSync(file).isFile())continue;
     const bytes=fs.readFileSync(file);
     hash.update(JSON.stringify([key,bytes.length])).update(bytes);
   }
 }
 hash.update(fs.readFileSync(new URL('../build/package-lock.json',root)));
 return hash.digest('hex');
}
const report=dir+'../qa/verified.json',inputs=fingerprint();
if(process.argv.includes('--quick')&&fs.existsSync(report)){
 const saved=JSON.parse(fs.readFileSync(report));
 if(saved.inputs===inputs){
   console.log('Unchanged inputs. Reusing previous full check, no video decoding.',saved.result);
   process.exit(0);
 }
}
const reels=json('media'),catalog=json('catalog'),lines=json('lines');
const clips=[], hashes=new Set();
const stickers=await checkStickers();
const scenes=await checkScenes();
const fitAll=JSON.parse(fs.readFileSync(new URL('./fit.json',import.meta.url)));
assert.equal(catalog.skins.length,SKIN_IDS.length);
assert.equal(fs.existsSync(dir+'media'),false);
console.log('Stickers verified:', stickers.length, 'Scenes verified:', scenes.length);

const bodySlots=['body','head','skirtF','armF','handF','armB','handB','thighF','legF','thighB','legB'];
function maxPoseDiff(a,b){
 const mA=Object.fromEntries(a.map(r=>[r[0],r])),mB=Object.fromEntries(b.map(r=>[r[0],r]));
 let d=0;
 for(const s of bodySlots)if(mA[s]&&mB[s])d=Math.max(d,Math.hypot(mA[s][13]-mB[s][13],mA[s][14]-mB[s][14]));
 return d;
}
const idleAligned=new Set(['idle','startle','five','shy','waiting','success','fan','wish','turn']);
const command=(bin,args)=>{const p=spawnSync(bin,args,{encoding:null,windowsHide:true,maxBuffer:32*1024*1024});assert.equal(p.status,0,String(p.stderr));return p.stdout};

let frames=0;
const detail=[];
for(const skinId of SKIN_IDS){
 const lib=skinLibrary(skinId);
 const skinCatalog=catalog.bySkin[skinId];
 assert.equal(skinCatalog.length,16,skinId);
 assert.equal(skinCatalog.filter(r=>r[4]!=='过渡').length,14,skinId);
 assert.deepEqual(skinCatalog.map(r=>r[0]),lib.library.map(r=>r[0]),skinId);
 assert.equal(fs.readdirSync(dir+'portraits/'+skinId).length,16,skinId);
 assert.equal(fs.readdirSync(dir+'reel/'+skinId).length,48,skinId);

 const idle0=poseAt(skinId,'idle',0);
 for(const id of idleAligned){
  const n=lib.totalTicks(id);
  assert.ok(maxPoseDiff(poseAt(skinId,id,0),idle0)<=1.5,skinId+'/'+id+' start pose drift');
  assert.ok(maxPoseDiff(poseAt(skinId,id,n-1),idle0)<=1.5,skinId+'/'+id+' end pose drift');
 }
 assert.ok(maxPoseDiff(poseAt(skinId,'error',0),idle0)<=0.1,skinId+'/error start pose drift');

 for(const [id,label,secs,idx,group] of lib.library){
  const src=lib.timing[idx],duration=src.Duration,count=loops[id]||1;
  const exact=lib.totalTicks(id)/60;
  assert.ok(Math.abs(secs-exact)<.00001,skinId+'/'+id);
  assert.ok(fs.existsSync(dir+'portraits/'+skinId+'/'+id+'.png'));
  assert.ok((lines.bySkin?.[skinId]?.[id]||lines[id])?.length>=1,skinId+'/'+id);
  detail.push({skin:skinId,id,label,source:src.Name,group,duration,count,seconds:secs});
  for(const k of ['eco','balanced','hd']){
   const spec=reels[skinId][id][k],file=dir+'reel/'+spec.name;
   const {factor,offset,width}=fitAll[skinId][id];
   assert.equal(spec.h,{eco:360,balanced:540,hd:720}[k]);
   assert.equal(spec.w,width*spec.h/360);
   assert.ok(Math.abs(spec.zoom*factor-1)<1e-8&&Math.abs(spec.top*360+offset*spec.zoom-330)<1e-8,skinId+'/'+id+' world transform');
   const hash=createHash('sha256').update(fs.readFileSync(file)).digest('hex');assert.ok(!hashes.has(hash),file+' duplicate');hashes.add(hash);
   const info=JSON.parse(command('ffprobe',['-v','error','-show_streams','-show_format','-of','json',file]));
   assert.equal(info.streams.length,1);
   const v=info.streams[0];assert.equal(v.codec_name,'vp9');assert.equal(v.width,spec.w);assert.equal(v.height,spec.h);
   assert.equal(v.r_frame_rate,spec.fps+'/1',file);assert.equal(spec.fps,k==='eco'?30:60);
   assert.equal(v.tags.alpha_mode??v.tags.ALPHA_MODE,'1');
   assert.equal(spec.frames,Math.round(secs*spec.fps),file);assert.ok(Math.abs(+info.format.duration-secs)<.003,file);
   const stats=await checkAlpha(file,spec);
   assert.ok(stats.outer<=2,file+' outer '+stats.outer);
   clips.push({...spec,hash,...stats});frames+=spec.frames;
  }
 }
 console.log('Skin verified:', skinId, '(16 actions / 48 clips / transition continuity OK)');
}
const result={skins:SKIN_IDS.length,actionsPerSkin:16,galleryPerSkin:14,clips:clips.length,stickers:stickers.length,scenes:scenes.length,outer:Math.max(...clips.map(c=>c.outer)),frames};
assert.equal(inputs,fingerprint(),'Inputs changed during verification');
fs.mkdirSync(dir+'../qa',{recursive:true});
fs.writeFileSync(report,JSON.stringify({inputs,result,detail,clips,stickers,scenes},null,2));
console.log(result);
