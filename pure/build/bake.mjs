import {checkAlpha} from './alpha.mjs';
import {character} from './costume.mjs';
import {SKIN_IDS} from './skins.mjs';
import {skinLibrary} from './library.mjs';
import {createCanvas} from '../../build/node_modules/@napi-rs/canvas/index.js';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const home=fileURLToPath(new URL('../app/',import.meta.url));
const fitAll=JSON.parse(fs.readFileSync(new URL('./fit.json',import.meta.url)));
const destRoot=path.join(home,'reel'),iconsRoot=path.join(home,'portraits');
const log=new URL('../qa/',import.meta.url);fs.mkdirSync(log,{recursive:true});
const edgeLog=new URL('encode-edges.json',log);
const edges=fs.existsSync(edgeLog)?JSON.parse(fs.readFileSync(edgeLog)):{};
const manifest={},reels=[];
for(const skinId of SKIN_IDS){
 const {acts}=skinLibrary(skinId);
 const fit=fitAll[skinId];
 fs.mkdirSync(path.join(destRoot,skinId),{recursive:true});
 fs.mkdirSync(path.join(iconsRoot,skinId),{recursive:true});
 manifest[skinId]={};
 for(const [id,dur] of Object.entries(acts)){
  manifest[skinId][id]={};
  for(const [mode,h] of Object.entries({balanced:540,eco:360,hd:720})){
   const w=fit[id].width*h/360;
   const fps=mode==='eco'?30:60;
   const frames=Math.round(dur*fps),name=skinId+'/'+id+'-'+mode+'.webm';
   const {offset,factor}=fit[id];
   const zoom=1/factor;
   const top=(330-offset*zoom)/360;
   manifest[skinId][id][mode]={name,w,h,fps,frames,zoom,top};
   reels.push({skinId,id,mode,w,h,frames,fps,name});
  }
 }
}
fs.writeFileSync(path.join(home,'media.json'),JSON.stringify(manifest,null,2));

const args=process.argv.slice(2);
const targetSkins=args.filter(a=>SKIN_IDS.includes(a));
const targetFilters=args.filter(a=>!SKIN_IDS.includes(a));

function paint(c,skinId,id,t,flip=true){
 const {offset,factor}=fitAll[skinId][id];c.save();c.translate(320,offset);c.scale(factor,factor);c.translate(-320,-330);character(c,skinId,id,t,flip);c.restore();
}

// Render uniform-scale gallery portraits for target skins (or any missing portraits)
for(const skinId of (targetSkins.length?targetSkins:SKIN_IDS)){
 const {library}=skinLibrary(skinId);
 for(const [id,,,,,time] of library){
  const outIcon=path.join(iconsRoot,skinId,id+'.png');
  if(!targetSkins.length&&!targetFilters.length&&fs.existsSync(outIcon))continue;
  if(targetFilters.length&&!targetFilters.includes(id))continue;
  const thumb=createCanvas(240,240),c=thumb.getContext('2d');
  const probe=createCanvas(640,480),pc=probe.getContext('2d');
  pc.translate(0,100);character(pc,skinId,id,time,false);
  const a=pc.getImageData(0,0,640,480).data;
  let x0=640,x1=0,y0=480,y1=0;
  for(let y=0;y<480;y++)for(let x=0;x<640;x++)if(a[(y*640+x)*4+3]>16){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  const bw=Math.max(1,x1-x0),bh=Math.max(1,y1-y0);
  const zoom=Math.min(2/3,220/Math.max(bw,bh));
  const cx=(x0+x1)/2,cy=(y0+y1)/2;
  c.translate(120,120);c.scale(zoom,zoom);c.translate(-cx,-cy);
  c.translate(0,100);character(c,skinId,id,time,false);
  fs.writeFileSync(outIcon,thumb.toBuffer('image/png'));
 }
}

async function encode(spec,attempt=0){
 const {skinId,id,mode,w,h,frames,fps,name}=spec;
 const outfile=path.join(destRoot,name),tmp=outfile+'.tmp.webm';
 const cv=createCanvas(w,h),c=cv.getContext('2d');
 const ffArgs=['-y','-v','error','-f','rawvideo','-pix_fmt','rgba','-video_size',w+'x'+h,'-framerate',String(fps),'-i','pipe:0','-an','-c:v','libvpx-vp9','-threads','4','-row-mt','1','-cpu-used','5','-deadline','good',...(attempt===2?['-lossless','1']:['-crf',attempt===1?'10':mode==='hd'?'20':'21']),'-b:v','0','-pix_fmt','yuva420p','-auto-alt-ref','0','-g',String(fps*3),tmp];
 const ff=spawn('ffmpeg',ffArgs,{stdio:['pipe','inherit','inherit'],windowsHide:true}),exit=once(ff,'exit');
 let outer=0;
 for(let k=0;k<frames;k++){
   c.clearRect(0,0,w,h);c.save();c.translate(w/2,0);c.scale(h/360,h/360);c.translate(-320,0);paint(c,skinId,id,k/frames,true);c.restore();
   const raw=c.getImageData(0,0,w,h).data;
   for(let y=0;y<h;y++){const n=w*y*4;outer=Math.max(outer,raw[n+3],raw[n+w*4-1]);}
   for(let x=0;x<w;x++){outer=Math.max(outer,raw[x*4+3],raw[(w*(h-1)+x)*4+3])}
   if(!ff.stdin.write(Buffer.from(raw.buffer)))await once(ff.stdin,'drain');
 }
 ff.stdin.end();if((await exit)[0])throw Error(name);
 if(outer>2)throw Error('check for clipped pixels: '+name+' '+outer);
 const decoded=await checkAlpha(tmp,spec);
 if(decoded.outer>2){
   if(attempt===2)throw Error('Decoded edge '+name+' '+decoded.outer);
   console.log('Re-encoding',name,'decoded alpha',decoded.outer);
   return encode(spec,attempt+1);
 }
 fs.renameSync(tmp,outfile);
 edges[name]={source:outer,decoded:decoded.outer,attempt};console.log(name,w,h,fps,frames,outer,decoded.outer);
}

const q=reels.filter(r=>{
 if(!args.length)return !fs.existsSync(path.join(destRoot,r.name));
 const skinMatch=!targetSkins.length||targetSkins.includes(r.skinId);
 const filterMatch=!targetFilters.length||targetFilters.some(s=>[r.name,r.mode,r.id].includes(s));
 return skinMatch&&filterMatch;
});
async function batch(){while(q.length)await encode(q.shift())}
await Promise.all(Array.from({length:6},()=>batch()));
fs.writeFileSync(edgeLog,JSON.stringify(edges,null,2));
