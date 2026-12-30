import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {createCanvas,loadImage} from '../../build/node_modules/@napi-rs/canvas/index.js';
import {stickers} from './stickers.mjs';
import {SKIN_IDS} from './skins.mjs';
const app=new URL('../app/',import.meta.url);
const json=path=>JSON.parse(readFileSync(path));
export async function checkStickers(){
 const pack=json(new URL('saren-config.json',app)),keys=stickers.map(r=>r[0]),seen=new Set();
 assert.equal(keys.length,18);
 assert.deepEqual(Object.keys(pack.memes),keys);assert.deepEqual(Object.keys(pack.memeLines),keys);
 assert.deepEqual(readdirSync(new URL('memes/',app)).sort(),[...SKIN_IDS].sort());
 const c=createCanvas(256,256).getContext('2d'),report=[];
 for(const skin of SKIN_IDS){
   assert.deepEqual(readdirSync(new URL('memes/'+skin+'/',app)).sort(),keys.map(s=>s+'.png').sort(),skin);
   for(const key of keys){
     assert.ok(pack.memes[key].trim()&&pack.memeLines[key].trim());
     const b=readFileSync(new URL('memes/'+skin+'/'+key+'.png',app)),hash=createHash('sha256').update(b).digest('hex');
     assert.ok(!seen.has(hash),skin+'/'+key+' duplicate');seen.add(hash);
     assert.equal(b[24],8);assert.equal(b[25],6);
     const img=await loadImage(b);assert.equal(img.width,256);assert.equal(img.height,256);
     c.clearRect(0,0,256,256);c.drawImage(img,0,0);
     const rgba=c.getImageData(0,0,256,256).data;
     let border=256,solid=0,clear=0;
     for(let y=0;y<256;y++)for(let x=0;x<256;x++){
       const a=rgba[4*(y*256+x)+3];
       if(a)border=Math.min(border,x,y,255-x,255-y);else clear++;
       if(a>240)solid++;
     }
     assert.ok(border>=8&&clear>10000&&solid>11000,skin+'/'+key+' border '+border);
     report.push({skin,key,border,solid,clear,hash});
   }
 }
 assert.equal(report.length,SKIN_IDS.length*18);
 return report;
}
export async function checkScenes(){
 const seen=new Set(),report=[];
 assert.deepEqual(readdirSync(new URL('ui/scenes/',app)).sort(),SKIN_IDS.map(s=>s+'.png').sort());
 for(const skin of SKIN_IDS){
   const b=readFileSync(new URL('ui/scenes/'+skin+'.png',app)),hash=createHash('sha256').update(b).digest('hex');
   assert.ok(!seen.has(hash),skin+' scene duplicate');seen.add(hash);
   const img=await loadImage(b);
   assert.equal(img.width,1024,skin+' scene width');
   assert.equal(img.height,1536,skin+' scene height');
   report.push({skin,width:img.width,height:img.height,hash});
 }
 return report;
}
