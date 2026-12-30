import {skinAssets} from './pose.mjs';
import {skinLibrary} from './library.mjs';
import {SKIN_BY_ID} from './skins.mjs';
import {createCanvas} from '../../build/node_modules/@napi-rs/canvas/index.js';

const wrapRad=a=>{while(a>Math.PI)a-=Math.PI*2;while(a<-Math.PI)a+=Math.PI*2;return a};
const rowAng=r=>Math.atan2(r[7],r[6]);
const detSign=r=>Math.sign(r[6]*r[9]-r[7]*r[8]);
const smooth=u=>{const t=Math.max(0,Math.min(1,u));return t*t*(3-2*t)};

function transformRow(row,px,py,dx,dy,rad){
 const out=row.slice();
 const c=Math.cos(rad),s=Math.sin(rad);
 const [a,b,d,e,ox,oy]=out.slice(6,12),bx=out[13],by=out[14];
 out[6]=c*a-s*b;out[7]=s*a+c*b;
 out[8]=c*d-s*e;out[9]=s*d+c*e;
 out[10]=px+dx+c*(ox-px)-s*(oy-py);
 out[11]=py+dy+s*(ox-px)+c*(oy-py);
 out[13]=px+dx+c*(bx-px)-s*(by-py);
 out[14]=py+dy+s*(bx-px)+c*(by-py);
 return out;
}
function shiftRows(rows,dx){
 if(!dx)return rows;
 return rows.map(r=>{const o=r.slice();o[10]+=dx;o[13]+=dx;return o});
}

// Topological bone hierarchy matching 133531/110331/114531/127531.skel (all 4 share exact bone tree).
const BONE_TREE=[
 ['shadow',null],
 ['skirtB',null],['skirtF',null],['hipF','skirtF'],
 ['thighB','skirtF'],['legB','thighB'],
 ['thighF','skirtF'],['legF','thighF'],
 ['body',null],
 ['weaponCase','body'],['acce03','body'],['shoulderF','body'],
 ['armB','body'],['handB','armB'],
 ['armF','body'],['handF','armF'],
 ['head','body'],
 ['headB','head'],['hairB','head'],['face','head'],['hairF','head'],
 ['hairSideF','head'],['hairSideB','head'],['hairTail','head'],['acce01','head']
];
const rotVec=(x,y,a)=>{const c=Math.cos(a),s=Math.sin(a);return [c*x-s*y,s*x+c*y]};

function hasMirrorFlip(rowsA,rowsB){
 const mA=Object.fromEntries(rowsA.map(r=>[r[0],r]));
 for(const rB of rowsB){
  const rA=mA[rB[0]];
  if(rA&&detSign(rA)!==detSign(rB))return true;
 }
 return false;
}

function blendPose(rowsA,rowsB,f){
 if(f<=0)return rowsA;
 if(f>=1)return rowsB;
 const mA=Object.fromEntries(rowsA.map(r=>[r[0],r]));
 const mB=Object.fromEntries(rowsB.map(r=>[r[0],r]));
 const solved={};

 for(const [slot,parent] of BONE_TREE){
  const rA=mA[slot],rB=mB[slot];
  if(!rA&&!rB)continue;
  if(rA&&!rB){
   const o=rA.slice();o[12]*=(1-f);
   solved[slot]={bx:o[13],by:o[14],ang:rowAng(o),row:o};continue;
  }
  if(!rA&&rB){
   const o=rB.slice();o[12]*=f;
   solved[slot]={bx:o[13],by:o[14],ang:rowAng(o),row:o};continue;
  }
  const pA=parent?mA[parent]:null,pB=parent?mB[parent]:null,pNow=parent?solved[parent]:null;
  const sameAttach=rA[1]===rB[1];
  let bx,by,ang;
  if(pA&&pB&&pNow){
   const pAngA=rowAng(pA),pAngB=rowAng(pB);
   const [lxA,lyA]=rotVec(rA[13]-pA[13],rA[14]-pA[14],-pAngA);
   const [lxB,lyB]=rotVec(rB[13]-pB[13],rB[14]-pB[14],-pAngB);
   const lx=lxA+(lxB-lxA)*f,ly=lyA+(lyB-lyA)*f;
   const [wx,wy]=rotVec(lx,ly,pNow.ang);
   bx=pNow.bx+wx;by=pNow.by+wy;
   if(sameAttach){
    const relA=wrapRad(rowAng(rA)-pAngA),relB=wrapRad(rowAng(rB)-pAngB);
    ang=pNow.ang+relA+wrapRad(relB-relA)*f;
   }else{
    const useB=f>=0.5,src=useB?rB:rA,pSrc=useB?pB:pA;
    const dAng=wrapRad(pNow.ang-rowAng(pSrc));
    const carried=transformRow(src,pSrc[13],pSrc[14],pNow.bx-pSrc[13],pNow.by-pSrc[14],dAng);
    solved[slot]={bx:carried[13],by:carried[14],ang:rowAng(carried),row:carried};
    continue;
   }
  }else{
   bx=rA[13]+(rB[13]-rA[13])*f;
   by=rA[14]+(rB[14]-rA[14])*f;
   if(sameAttach){
    ang=rowAng(rA)+wrapRad(rowAng(rB)-rowAng(rA))*f;
   }else{
    const src=f>=0.5?rB:rA;
    const carried=src.slice();
    const dx=bx-src[13],dy=by-src[14];
    carried[10]+=dx;carried[11]+=dy;carried[13]=bx;carried[14]=by;
    solved[slot]={bx,by,ang:rowAng(carried),row:carried};
    continue;
   }
  }
  const sxA=Math.hypot(rA[6],rA[7]),sxB=Math.hypot(rB[6],rB[7]);
  const syA=Math.hypot(rA[8],rA[9]),syB=Math.hypot(rB[8],rB[9]);
  const sx=sxA+(sxB-sxA)*f,sy=syA+(syB-syA)*f;
  const skewA=wrapRad(Math.atan2(rA[9],rA[8])-rowAng(rA));
  const skewB=wrapRad(Math.atan2(rB[9],rB[8])-rowAng(rB));
  const ang1=ang+skewA+wrapRad(skewB-skewA)*f;
  const [oxA,oyA]=rotVec(rA[10]-rA[13],rA[11]-rA[14],-rowAng(rA));
  const [oxB,oyB]=rotVec(rB[10]-rB[13],rB[11]-rB[14],-rowAng(rB));
  const [wox,woy]=rotVec(oxA+(oxB-oxA)*f,oyA+(oyB-oyA)*f,ang);
  const out=rA.slice();
  out[6]=sx*Math.cos(ang);out[7]=sx*Math.sin(ang);
  out[8]=sy*Math.cos(ang1);out[9]=sy*Math.sin(ang1);
  out[10]=bx+wox;out[11]=by+woy;
  out[12]=rA[12]+(rB[12]-rA[12])*f;
  out[13]=bx;out[14]=by;
  solved[slot]={bx,by,ang,row:out};
 }

 const out=[],emitted=new Set();
 const carryExtra=(r,srcMap,alphaScale)=>{
  const s=r[0];
  let host=null;
  if(s==='weaponMainF'||s==='weaponMain_away')host='handF';
  else if(s==='weaponMainB')host='handB';
  else if(s.startsWith('acce'))host='body';
  let row=r.slice();
  if(host&&srcMap[host]&&solved[host]){
   const pSrc=srcMap[host],pNow=solved[host];
   row=transformRow(row,pSrc[13],pSrc[14],pNow.bx-pSrc[13],pNow.by-pSrc[14],wrapRad(pNow.ang-rowAng(pSrc)));
  }
  row[12]*=alphaScale;
  return row[12]>0.004?row:null;
 };
 const order=f>=0.5?rowsB:rowsA;
 const other=f>=0.5?rowsA:rowsB;
 for(const r of order){
  const s=r[0];
  if(emitted.has(s))continue;
  emitted.add(s);
  if(solved[s]){out.push(solved[s].row);continue}
  const extra=carryExtra(r,f>=0.5?mB:mA,f>=0.5?f:1-f);
  if(extra)out.push(extra);
 }
 for(const r of other){
  const s=r[0];
  if(emitted.has(s))continue;
  emitted.add(s);
  if(solved[s]){out.push(solved[s].row);continue}
  const extra=carryExtra(r,f>=0.5?mA:mB,f>=0.5?1-f:f);
  if(extra)out.push(extra);
 }
 return out;
}

const skinRuntimeCache=new Map();
function getSkinRuntime(skinId){
 if(skinRuntimeCache.has(skinId))return skinRuntimeCache.get(skinId);
 const meta=SKIN_BY_ID[skinId];
 const lib=skinLibrary(skinId);
 const {track,paint,timing}=skinAssets(skinId);
 const swordless=new Set(meta.swordless);
 const idleIdx=lib.sources.idle,dmgIdx=lib.sources.startle,dieIdx=lib.sources.error;

 // Scan timelines to recover all face attachments paired with their exact same-frame un-flipped head bone
 const idle0Raw=track(idleIdx)[0];
 const idleHeadSign=detSign(idle0Raw.find(x=>x[0]==='head'));
 const facePairs={},needed=new Set(meta.seatedFaces);
 const faceSign=detSign(idle0Raw.find(x=>x[0]==='face'));
 for(let i=0;i<timing.length&&needed.size;i++){
  const frames=track(i);
  for(let j=0;j<frames.length;j++){
   const f=frames[j].find(x=>x[0]==='face'),h=frames[j].find(x=>x[0]==='head');
   if(!f||!h||!needed.has(f[1]))continue;
   if(detSign(h)!==idleHeadSign||detSign(f)!==faceSign)continue;
   facePairs[f[1]]={face:f,head:h};needed.delete(f[1]);
  }
 }
 const toe=r=>[r[10]+50*r[6]+11*r[8],r[11]+50*r[7]+11*r[9]];
 const restLeg=idle0Raw.find(r=>r[0]==='legF');
 const restToe=restLeg?toe(restLeg):null;
 const planted=rows=>{
  if(!restToe)return rows;
  const [x,y]=restToe;
  return rows.map(r=>{
   if(r[0]!=='legF')return r;
   const [u,v]=toe(r);return transformRow(r,0,0,x-u,y-v,0);
  });
 };
 const IDLE_REST=planted(idle0Raw);

 function fusedStartle(k){
  const idleBase=IDLE_REST,dmgTrack=track(dmgIdx),dmg0=dmgTrack[0],dmgK=dmgTrack[Math.min(k,dmgTrack.length-1)];
  const bySlot=rows=>Object.fromEntries(rows.map(r=>[r[0],r]));
  const d0=bySlot(dmg0),dk=bySlot(dmgK),ib=bySlot(idleBase);
  const delta=name=>{
   const a=d0[name],b=dk[name];
   if(!a||!b)return {dx:0,dy:0,da:0};
   return {dx:b[13]-a[13],dy:b[14]-a[14],da:wrapRad(rowAng(b)-rowAng(a))};
  };
  const bodyD=delta('body'),skirtD=delta('skirtF');
  const bodyP=[ib.body[13],ib.body[14]],skirtP=[ib.skirtF[13],ib.skirtF[14]];
  const carry=(row,piv,del,extraPivot,extraAng)=>{
   let r=transformRow(row,piv[0],piv[1],del.dx,del.dy,del.da);
   if(extraPivot&&extraAng)r=transformRow(r,extraPivot[0],extraPivot[1],0,0,extraAng);
   return r;
  };
  const armFBody=transformRow(ib.armF,bodyP[0],bodyP[1],bodyD.dx,bodyD.dy,bodyD.da);
  const armFLoc=wrapRad(delta('armF').da-bodyD.da)*.35;
  const armFPose=transformRow(armFBody,armFBody[13],armFBody[14],0,0,armFLoc);
  const handFBody=carry(ib.handF,bodyP,bodyD,[armFBody[13],armFBody[14]],armFLoc);
  const handFLoc=wrapRad(delta('handF').da-delta('armF').da)*.35;
  const handFPose=transformRow(handFBody,handFBody[13],handFBody[14],0,0,handFLoc);

  const armBBody=transformRow(ib.armB,bodyP[0],bodyP[1],bodyD.dx,bodyD.dy,bodyD.da);
  const armBLoc=wrapRad(delta('armB').da-bodyD.da)*.45;
  const armBPose=transformRow(armBBody,armBBody[13],armBBody[14],0,0,armBLoc);
  const handBBody=carry(ib.handB,bodyP,bodyD,[armBBody[13],armBBody[14]],armBLoc);
  const handBLoc=wrapRad(delta('handB').da-delta('armB').da)*.45;
  const handBPose=transformRow(handBBody,handBBody[13],handBBody[14],0,0,handBLoc);

  const thighFBase=transformRow(ib.thighF,skirtP[0],skirtP[1],skirtD.dx,skirtD.dy,skirtD.da);
  const thighFLoc=wrapRad(delta('thighF').da-skirtD.da)*.35;
  const thighFPose=transformRow(thighFBase,thighFBase[13],thighFBase[14],0,0,thighFLoc);
  const legFBase=carry(ib.legF,skirtP,skirtD,[thighFBase[13],thighFBase[14]],thighFLoc);
  const legFLoc=wrapRad(delta('legF').da-delta('thighF').da)*.35;
  const legFPose=transformRow(legFBase,legFBase[13],legFBase[14],0,0,legFLoc);

  const thighBBase=transformRow(ib.thighB,skirtP[0],skirtP[1],skirtD.dx,skirtD.dy,skirtD.da);
  const thighBLoc=wrapRad(delta('thighB').da-skirtD.da)*.35;
  const thighBPose=transformRow(thighBBase,thighBBase[13],thighBBase[14],0,0,thighBLoc);
  const legBBase=carry(ib.legB,skirtP,skirtD,[thighBBase[13],thighBBase[14]],thighBLoc);
  const legBLoc=wrapRad(delta('legB').da-delta('thighB').da)*.35;
  const legBPose=transformRow(legBBase,legBBase[13],legBBase[14],0,0,legBLoc);

  const overrides={armF:armFPose,handF:handFPose,armB:armBPose,handB:handBPose,thighF:thighFPose,legF:legFPose,thighB:thighBPose,legB:legBPose};
  if(ib.acce03)overrides.acce03=transformRow(ib.acce03,bodyP[0],bodyP[1],bodyD.dx,bodyD.dy,bodyD.da);
  const faceShiftX=ib.face[13]-d0.face[13],faceShiftY=ib.face[14]-d0.face[14];
  const out=[];
  for(const r of idleBase){
   const s=r[0];
   if(overrides[s]){out.push(overrides[s]);continue}
   if(s==='face'&&dk.face){
    const f=dk.face.slice();
    f[10]+=faceShiftX;f[11]+=faceShiftY;f[13]+=faceShiftX;f[14]+=faceShiftY;
    out.push(f);continue;
   }
   const del=delta(s);
   out.push(transformRow(r,r[13],r[14],del.dx,del.dy,del.da));
  }
  return out;
 }

 function seated(k){
  const t=Math.min(1,Math.max(0,(k-12)/71)),sample=30+33*t*t*(3-2*t);
  const idle=Object.fromEntries(IDLE_REST.map(r=>[r[0],r]));
  const dieFrames=track(dieIdx);
  const baseRows=dieFrames[Math.floor(sample)];
  const next=Object.fromEntries(dieFrames[Math.min(dieFrames.length-1,Math.ceil(sample))].map(r=>[r[0],r]));
  const u=Math.min(k/12,1),f=u*u*(3-2*u);
  const [fNorm,fBlink,fMid,fEnd]=meta.seatedFaces;
  // Compute interpolated head first so face attaches rigidly to head regardless of atlas rotation/scale
  const interpRow=row=>{
   const s=row[0],r=row.slice(),b=next[s],a=idle[s];
   if(b)for(let j=6;j<=14;j++)r[j]+=(b[j]-r[j])*(sample%1);
   if(s==='shadow')return a;
   if(f<1)for(let j=6;j<=14;j++)r[j]=a[j]+(r[j]-a[j])*f;
   return r;
  };
  const headRaw=baseRows.find(r=>r[0]==='head');
  const curHead=headRaw&&idle.head?interpRow(headRaw):idle.head;
  return baseRows.filter(r=>idle[r[0]]).map(row=>{
    if(row[0]==='face'){
      const name=k<12?fNorm:k<22||k>=62&&k<70?fBlink:k<51?fMid:fEnd;
      const pair=facePairs[name]||facePairs[fNorm];
      const sh=pair.head;
      return transformRow(pair.face,sh[13],sh[14],curHead[13]-sh[13],curHead[14]-sh[14],wrapRad(rowAng(curHead)-rowAng(sh)));
    }
    return interpRow(row);
  });
 }

 const filterSlots=(id,rows)=>rows.filter(r=>(!swordless.has(id)||r[1]!=='weaponMain')&&(id!=='drag'||r[0]!=='shadow'));
 const rawPoseAt=(id,k)=>{
  for(const i of lib.keys(id)){
   if(k<lib.length(i))return track(i)[k];
   k-=lib.length(i);
  }
  throw Error(skinId+'/'+id+' raw frame out of bounds: '+k);
 };

 function frameSpec(id,k){
  if(id==='error')return seated(k);
  if(id==='idle')return planted(track(idleIdx)[k%lib.length(idleIdx)]);
  if(id==='startle')return fusedStartle(k);
  const off=meta.offsets[id]??0;
  const spec=lib.blends[id];
  if(!spec||(!spec.intro&&!spec.outro))return filterSlots(id,shiftRows(rawPoseAt(id,k),-off));

  const rawTotal=lib.keys(id).reduce((n,i)=>n+lib.length(i),0);
  const trimS=spec.trimStart||0,trimE=spec.trimEnd||0;
  const intro=spec.intro||0,outro=spec.outro||0;
  const coreLen=rawTotal-trimS-trimE;

  if(k<intro){
   const f=smooth(k/intro);
   if(f<=0)return IDLE_REST;
   const target=filterSlots(id,shiftRows(rawPoseAt(id,trimS),-off));
   if(!hasMirrorFlip(IDLE_REST,target))return blendPose(IDLE_REST,target,f);
   const bA=IDLE_REST.find(r=>r[0]==='body')?.[13]??0,bB=target.find(r=>r[0]==='body')?.[13]??0;
   const dx=bB-bA;
   return {crossfade:true,a:shiftRows(IDLE_REST,dx*f*0.85),b:shiftRows(target,-dx*(1-f)*0.85),f};
  }
  const coreIdx=k-intro;
  if(coreIdx<coreLen){
   return filterSlots(id,shiftRows(rawPoseAt(id,trimS+coreIdx),-off));
  }
  const outIdx=coreIdx-coreLen;
  const f=smooth((outIdx+1)/outro);
  if(f>=1)return IDLE_REST;
  const source=filterSlots(id,shiftRows(rawPoseAt(id,trimS+coreLen-1),-off));
  if(!hasMirrorFlip(source,IDLE_REST))return blendPose(source,IDLE_REST,f);
  const bA=source.find(r=>r[0]==='body')?.[13]??0,bB=IDLE_REST.find(r=>r[0]==='body')?.[13]??0;
  const dx=bB-bA;
  return {crossfade:true,a:shiftRows(source,dx*f*0.85),b:shiftRows(IDLE_REST,-dx*(1-f)*0.85),f};
 }

 const rt={lib,paint,swordless,frameSpec};
 skinRuntimeCache.set(skinId,rt);
 return rt;
}

export function frameSpecAt(skinId,id,k){return getSkinRuntime(skinId).frameSpec(id,k)}
export function poseAt(skinId,id,k){
 const res=frameSpecAt(skinId,id,k);
 return res.crossfade?(res.f<0.5?res.a:res.b):res;
}

const scratch={w:0,h:0,ca:null,cb:null,co:null};
function getScratch(w,h){
 if(scratch.w!==w||scratch.h!==h){
  scratch.w=w;scratch.h=h;
  scratch.ca=createCanvas(w,h);scratch.cb=createCanvas(w,h);scratch.co=createCanvas(w,h);
 }
 return scratch;
}

function drawRows(ctx,rt,skinId,id,rows,left){
 const s=.661;
 ctx.save();ctx.translate(320,330);ctx.scale(left?-s:s,-s);
 ctx.translate(0,id==='drag'?-315:0);
 for(const r of rows){
  if(rt.swordless.has(id)&&r[1]==='weaponMain')continue;
  if(id==='drag'&&r[0]==='shadow')continue;
  rt.paint(ctx,r);
 }
 ctx.restore();
}

export function character(ctx,skinId,id,u,left=true){
 const rt=getSkinRuntime(skinId);
 const n=Math.round(rt.lib.acts[id]*60),k=Math.max(0,Math.min(n-1,Math.round(n*u)));
 const spec=rt.frameSpec(id,k);
 if(!spec.crossfade){
  drawRows(ctx,rt,skinId,id,spec,left);return;
 }
 const w=ctx.canvas.width,h=ctx.canvas.height,m=ctx.getTransform();
 const {ca,cb,co}=getScratch(w,h);
 const ga=ca.getContext('2d'),gb=cb.getContext('2d'),go=co.getContext('2d');
 ga.setTransform(1,0,0,1,0,0);ga.clearRect(0,0,w,h);ga.setTransform(m);drawRows(ga,rt,skinId,id,spec.a,left);
 gb.setTransform(1,0,0,1,0,0);gb.clearRect(0,0,w,h);gb.setTransform(m);drawRows(gb,rt,skinId,id,spec.b,left);
 const da=ga.getImageData(0,0,w,h).data,db=gb.getImageData(0,0,w,h).data;
 const out=go.createImageData(w,h),od=out.data;
 const f=spec.f,g=1-f;
 for(let i=0;i<da.length;i+=4){
  const aA=da[i+3],aB=db[i+3];
  if(!aA&&!aB)continue;
  const wA=g*aA,wB=f*aB,aOut=wA+wB;
  if(aOut<0.5)continue;
  const inv=1/aOut;
  od[i]=Math.round((wA*da[i]+wB*db[i])*inv);
  od[i+1]=Math.round((wA*da[i+1]+wB*db[i+1])*inv);
  od[i+2]=Math.round((wA*da[i+2]+wB*db[i+2])*inv);
  od[i+3]=Math.min(255,Math.round(aOut));
 }
 go.putImageData(out,0,0);
 ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(co,0,0);ctx.restore();
}
