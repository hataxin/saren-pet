import fs from 'node:fs';
const avg=arr=>arr.reduce((n,x)=>n+x,0)/arr.length;
const round=x=>Math.round(x*1000)/1000;
export function stats(name){
 const read=f=>{try{return fs.readFileSync(new URL('../qa/'+name+'/'+f+'.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).filter(Boolean).map(JSON.parse)}catch{return[]}};
 const data=read('trace'),gpu=read('gpu'),meta=data[0].meta;
 const results={};
 for(let tag of new Set(data.filter(d=>d.tag&&d.tag!=='warmup').map(d=>d.tag))){
  const rows=data.filter(d=>d.tag===tag),a=rows[0],b=rows.at(-1),seconds=(b.time-a.time)/1000;
  if(seconds<.4)continue;
  const scene=tag.split('-')[1];
  const aux=gpu.filter(d=>d.ts>=a.ts&&d.ts<=b.ts&&d.privateWs>0);
  const g=aux.map(d=>d['Running Time']).filter(Number.isFinite);
  const f=b.frames-a.frames,d=b.drops-a.drops;
  const calc={sec:round(seconds),cpu:round((b.cpu-a.cpu)*100/meta.logical/seconds),private:round(avg(rows.map(r=>r.privateMB))),ram:round(avg(aux.map(r=>r.privateWs))),peak:round(Math.max(...aux.map(r=>r.privateWs))),memSamples:aux.length,ws:round(avg(rows.map(r=>r.ws))),gpu:g.length<2||g.at(-1)<g[0]?null:round((g.at(-1)-g[0])*.01/(aux.at(-1).ts-aux[0].ts)),vram:round(avg(aux.map(d=>d['Dedicated Usage']/1048576))),shared:round(avg(aux.map(d=>d['Shared Usage']/1048576))),frames:f,drops:d,fps:round((f-d)/seconds),dropPct:f?round(d*100/f):0,moves:round((b.pulses-a.pulses)/seconds)};
  (results[scene]??=[]).push(calc);
 }
 const agg={};
 for (const [scene,values] of Object.entries(results)){
   agg[scene]=Object.fromEntries(Object.keys(values[0]).map(k=>[k,round(avg(values.map(a=>a[k]).filter(Number.isFinite)))]));
 }
 return {name,results,agg};
}
for(let name of process.argv.slice(2)){
 let a=stats(name);console.log(name);for(let [k,x] of Object.entries(a.agg))console.log(k,'CPU',x.cpu,'RAM',x.ram,'Priv',x.private,'gpu',x.gpu,x.vram,x.shared,'fps',x.fps,'drop',x.dropPct,'pos',x.moves);
}
