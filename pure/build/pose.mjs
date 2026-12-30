import {createCanvas} from '../../build/node_modules/@napi-rs/canvas/index.js';
import fs from 'node:fs';
import png from '../../build/node_modules/pngjs/lib/png.js';
import {fileURLToPath} from 'node:url';
import {SKIN_BY_ID} from './skins.mjs';
export const spineRoot=fileURLToPath(new URL('../spine/',import.meta.url));

// The atlas stores premultiplied RGBA. Read bytes before any Canvas conversion.
function fine(pma,w,h){
 const scale=3,W=w*scale,H=h*scale,cv=createCanvas(W,H),ctx=cv.getContext('2d'),out=ctx.createImageData(W,H);
 const src=new Float32Array(pma);
 function weights(dim){return Array.from({length:dim*scale},(_,x)=>{
   const r=(x+.5)/scale-.5,j=Math.floor(r),t=r-j,s=t*t,q=t*s,b=-.65;
   return [[j-1,j,j+1,j+2].map(k=>Math.min(dim-1,Math.max(0,k))),[b*(q-2*s+t),(b+2)*q-(b+3)*s+1,-(b+2)*q+(2*b+3)*s-b*t,b*(s-q)]]
 })}
 const X=weights(w),Y=weights(h),buf=new Float32Array(W*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<W;x++)for(let z=0;z<4;z++){
  const [ii,ww]=X[x];let v=0;
  for(let i=0;i<4;i++)v+=src[(y*w+ii[i])*4+z]*ww[i];
  buf[(y*W+x)*4+z]=v;
 }
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const [ii,ww]=Y[y];let idx=4*(y*W+x),a=0;
  for(let z=3;z>=0;z--){let sum=0;
    for(let k=0;k<4;k++)sum+=buf[(ii[k]*W+x)*4+z]*ww[k];
    if(z===3){a=sum;out.data[idx+z]=sum}else out.data[idx+z]=a>1?sum*255/a:0;
  }
 }
 ctx.putImageData(out,0,0);return cv;
}

const skinCache=new Map();
export function skinAssets(skinId='newyear'){
 if(skinCache.has(skinId))return skinCache.get(skinId);
 const meta=SKIN_BY_ID[skinId];
 if(!meta)throw Error('Unknown skin: '+skinId);
 const dir=spineRoot+skinId+'/';
 let raw;
 const atlas=()=>raw??=png.PNG.sync.read(fs.readFileSync(dir+meta.code+'.png'));
 const timing=JSON.parse(fs.readFileSync(dir+'timing.json'));
 const tiles=new Map(),bank=new Map();
 const track=index=>{
  if(!bank.has(index))bank.set(index,JSON.parse(fs.readFileSync(dir+'timeline/'+index+'.json')));
  return bank.get(index);
 };
 const tile=row=>{
  const [slot,name,x,y,w,h]=row;const key=[x,y,w,h].join('_');
  if(!tiles.has(key)){
   const pma=new Uint8Array(w*h*4),{width:aw,data:ad}=atlas();
   for(let yy=0;yy<h;yy++){
    const sOff=((y+yy)*aw+x)*4,dOff=yy*w*4;
    pma.set(ad.subarray(sOff,sOff+w*4),dOff);
   }
   tiles.set(key,fine(pma,w,h));
  }
  return tiles.get(key);
 };
 const paint=(c,row)=>{
  const [slot,name,x,y,w,h,a,b,d,e,ox,oy,alpha,bx,by,blend]=row;
  if(Math.abs(a*e-b*d)<.01)return;
  c.save();c.globalAlpha*=alpha>.995?1:alpha;
  if(blend==='Additive')c.globalCompositeOperation='lighter';
  c.transform(a,b,d,e,ox,oy);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  c.drawImage(tile(row),0,0,w,h);c.restore();
 };
 const entry={id:skinId,dir,get atlasPng(){return atlas()},timing,track,tile,paint};
 skinCache.set(skinId,entry);
 return entry;
}
