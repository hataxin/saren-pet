import {createCanvas} from '../../build/node_modules/@napi-rs/canvas/index.js';
import {character} from './costume.mjs';
import {SKIN_IDS} from './skins.mjs';
import {skinLibrary} from './library.mjs';
import fs from 'node:fs';
const fitPath=new URL('./fit.json',import.meta.url);
const existing=fs.existsSync(fitPath)?JSON.parse(fs.readFileSync(fitPath)):{};
const results=existing.newyear?existing:{newyear:existing};
const targets=process.argv.slice(2).length?process.argv.slice(2):SKIN_IDS;
const cv=createCanvas(640,600),c=cv.getContext('2d');
for(const skinId of targets){
 const {acts}=skinLibrary(skinId);
 results[skinId]={};
 for(const id of Object.keys(acts)){
  c.resetTransform();c.clearRect(0,0,640,600);c.save();c.translate(320,300);c.scale(.5,.5);c.translate(-320,-180);
  const n=Math.round(acts[id]*60);
  for(let i=0;i<n;i++)character(c,skinId,id,i/n,true);
  c.restore();
  let top=999,bottom=-999,margin=0;
  let a=c.getImageData(0,0,640,600).data;
  for(let y=0;y<600;y++)for(let x=0;x<640;x++)if(a[(y*640+x)*4+3]>1){top=Math.min(top,180+(y-300)*2);bottom=Math.max(bottom,180+(y+1-300)*2);margin=Math.max(margin,Math.abs(320-x)*2+2)}
  let factor=Math.min(1,344/(bottom-top),312/margin);
  const offset=Math.round(Math.min(351-(bottom-330)*factor,Math.max(330,9-(top-330)*factor)));
  const width=Math.ceil((margin*factor+7)/4)*8;
  results[skinId][id]={width,factor,offset,top,bottom};
  console.log(skinId,id,width,top,bottom,Math.round(factor*100),offset);
 }
}
fs.writeFileSync(fitPath,JSON.stringify(results,null,2));
