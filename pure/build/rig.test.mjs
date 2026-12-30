import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {SKINS} from './skins.mjs';
import {skinAssets} from './pose.mjs';
import {skinLibrary} from './library.mjs';
import {frameSpecAt} from './costume.mjs';

// Byte reference from the 2.4.3 raw PMA decoder, before any Canvas conversion.
const rgba={
  newyear:'64f4a187cfe3154f488d2cd01c4bd56568e623c63ba525d270d7c0ce0d46edbb',
  summer:'677560596a3b20f808b13d31cdc42f6a556bb3c8ffde4f1042586ec97954a141',
  xmas:'5f05491bb03c66d2537b97b786215fba73672298c5d0b93f738c3c1d424d6d4f',
  flame:'c84f8a0d73923115643f6ac22f9da225b41ff07049889eebdd94f71aa18dca40'
};
const sign=r=>Math.sign(r[6]*r[9]-r[7]*r[8]);
for(const {id:skin,seatedFaces} of SKINS)test(skin+' raw atlas, contact point, transitions, sword and shadow filtering',()=>{
  const lib=skinLibrary(skin);
  const raw=skinAssets(skin).atlasPng;
  assert.equal(createHash('sha256').update(raw.data).digest('hex'),rgba[skin]);
  let toe;
  const faces=new Set();
  for(const [id] of lib.library){
    for(let k=0;k<lib.totalTicks(id);k++){
      const f=frameSpecAt(skin,id,k),where=skin+'/'+id+'/'+k;
      if(f.crossfade)assert.ok(f.f>0&&f.f<1,where);
      for(const rows of f.crossfade?[f.a,f.b]:[f]){
        for(const row of rows){
          assert.ok(row.slice(6,15).every(Number.isFinite),where);
          assert.ok(row[12]>=0&&row[12]<=1.001,where);
          assert.notEqual(row[1],'weaponMain',where);
          if(id==='drag')assert.notEqual(row[0],'shadow',where);
        }
        if(id==='idle'){
          const r=rows.find(r=>r[0]==='legF');
          const x=r[10]+50*r[6]+11*r[8],y=r[11]+50*r[7]+11*r[9];
          toe??={x,y};
          assert.ok(Math.hypot(x-toe.x,y-toe.y)<1e-8,where);
        }
        if(id==='error'){
          const face=rows.find(r=>r[0]==='face'),head=rows.find(r=>r[0]==='head');
          const start=frameSpecAt(skin,'idle',0);
          assert.equal(sign(face),sign(start.find(r=>r[0]==='face')),where);
          assert.equal(sign(head),sign(start.find(r=>r[0]==='head')),where);
          faces.add(face[1]);
        }
      }
    }
  }
  assert.deepEqual(faces,new Set(seatedFaces));
});
