'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {buildDeskGeometry}=require('../app/helper/desktop-geometry');
const {ignorePointer}=require('../app/helper/pointer-target');
const P=require('../app/policy'),pack=require('../app/saren-config'),catalog=require('../app/catalog');
const reels=require('../app/media'),lines=require('../app/lines');
const skins=catalog.skins.map(s=>s.id);
const seed=Number(process.env.SAREN_SEED||243);
function random(n){
  let x=(seed+n)>>>0;
  return limit=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return Math.floor(x/4294967296*limit)};
}
function display(x,y,width,height,scaleFactor=1,id=1){
  return {id,workArea:{x,y,width,height},bounds:{x,y,width,height},scaleFactor};
}
function world(size=392,displays=[display(0,0,1920,1080)]){
  const frames=[],bounds=[],clock=new Map(),animation=new Map();
  let id=0;
  function el(){
    const flags=new Set();
    return {style:{setProperty(){}},classList:{contains:s=>flags.has(s),add:s=>flags.add(s),
      remove:s=>flags.delete(s),toggle:(s,on)=>on?flags.add(s):flags.delete(s)},
      append(){},setAttribute(){},replaceChildren(){},removeAttribute(){},load(){},readyState:0,
      getVideoPlaybackQuality:()=>({totalVideoFrames:60,droppedVideoFrames:0}),
      pause(){this.paused=true},play(){this.paused=false;return new Promise(()=>{})},
      requestVideoFrameCallback(fn){frames.push(fn);return frames.length},cancelVideoFrameCallback(){}};
  }
  const rng=random(10);
  const ctx=vm.createContext({console:{warn(){},error:console.error},URL,Saren:P,location:{href:'file:///helper/index.html'},performance:{now:()=>100},
    devicePixelRatio:1,Math:Object.assign(Object.create(Math),{random:()=>rng(65536)/65536}),
    window:{addEventListener(){},petControl:{ready(){},read:()=>new Promise(()=>{}),setBounds:b=>bounds.push(b),
      setInputBusy(){},setInteractive(){},pose(){}},SarenDressFx:{run({onSwap}){onSwap();return ()=>{}}}},
    document:{getElementById:el,createElement:el,createTextNode:el},
    setTimeout(fn){clock.set(++id,fn);return id},clearTimeout(i){clock.delete(i)},
    requestAnimationFrame(fn){animation.set(++id,fn);return id},cancelAnimationFrame(i){animation.delete(i)},
    data:{size,pack:structuredClone(pack),geo:buildDeskGeometry(displays,1),session:{catalog,lines,reels}}});
  const run=s=>vm.runInContext(s,ctx);
  for(const f of ['shared-core','sprite','sprite/window-fit','sprite/input','sprite/motion','sprite/playback','renderer']){
    run(fs.readFileSync(path.join(__dirname,'../app/helper',f+'.js'),'utf8'));
  }
  const w=run('pack=data.pack; session=data.session; book=buildBook("newyear"); preferences={...Saren.defaults,size:data.size}; applyDeskGeometry(data.geo);current=new PetSprite(pack.pets[0]);current.skin="newyear";sync(preferences);({S,s:current,signal,pausePet,sync,view:VIEW,areas:AREAS})');
  const settle=()=>{
    const v=w.s.front===0?w.s.videoB:w.s.videoA;
    if(w.s.pending){v.readyState=4;frames.at(-1)()}
  };
  return {...w,frames,settle,clock,bounds,animation,run};
}
test('finite settings domains, normalization and rejected deltas, seed '+seed,()=>{
  const rnd=random(1),opts={...P.defaults};
  for(let i=0;i<10000;i++){
    const delta={size:rnd(24000)/10-1200,alpha:rnd(400)-100,roam:rnd(2)===1,unknown:i,
      quality:['auto','eco','balanced','hd','oops'][rnd(5)],skin:skins[rnd(5)]};
    P.validate(opts,delta,skins);
    assert.ok(opts.size>=224&&opts.size<=656&&opts.size%8===0);
    assert.ok(Number.isInteger(opts.alpha)&&opts.alpha>=35&&opts.alpha<=100);
    assert.ok(!('unknown' in opts)&&skins.includes(opts.skin));
    const copy={...opts};
    P.validate(opts,delta,skins);
    P.validate(opts,{size:NaN,alpha:Infinity,skin:'toString',top:'false',quality:'constructor'},skins);
    assert.deepEqual(opts,copy);
    assert.equal(P.pose({rx:NaN,ry:i}),null);
  }
  for(let size=224;size<=656;size+=8)for(let alpha=35;alpha<=100;alpha++){
    const raw={...P.defaults,size,alpha};
    P.validate(opts,raw,skins);assert.deepEqual(opts,raw);
    for(const dpr of [1,1.25,1.5,2,3])for(const battery of [true,false])for(const cooling of [true,false]){
      const q=P.quality(opts,dpr,battery,cooling);
      assert.equal(q,(size*301*dpr>393*640&&!battery&&!cooling)?'hd':'balanced');
      for(const quality of ['eco','balanced','hd'])assert.equal(P.quality({...opts,quality},dpr,battery,cooling),quality);
    }
  }
});
test('all sizes, 3 display layouts, negative origins, holes, seam pinning, reachability and #403',()=>{
  const rnd=random(2);
  const primary=display(0,0,1600,900);
  for(const layout of [[primary],[display(-1280,-100,1280,720,1.5,2),primary],[primary,display(1750,500,1200,900,2,3)]]){
    const g=buildDeskGeometry(layout,1);
    assert.deepEqual(g.scaleSeams,layout[0]===primary?[]:[0]);
    for(let size=224;size<=656;size+=8){
      const {s,S,areas,view,bounds}=world(size,layout);
      s.position();assert.equal(s.pos.x+view.x,1600-size-8);
      for(let i=0;i<55;i++){
        s.sendBounds(rnd(5000)-1000,i?rnd(2800)-1000:-500);
        const c=s.center(),b=bounds.at(-1),h=b.hit;
        assert.ok(S.rectAtPoint(areas,c.x,c.y),JSON.stringify({size,pos:s.pos,c,areas}));
        assert.ok(h.x>=0&&h.y>=0&&h.x+h.w<=b.width+.001&&h.y+h.h<=b.height+.001);
        assert.equal(b.x+h.x,s.pos.x+view.x+s.hitRect.x);
        assert.ok(Math.abs(b.y+h.y-s.pos.y-view.y-s.hitRect.y)<1e-6);
        const inside={x:b.x+h.x+h.w/2,y:b.y+h.y+h.h/2};
        assert.equal(ignorePointer(b,inside,h,false,true,800),false);
        const outside={x:b.x-5,y:b.y};
        assert.equal(ignorePointer(b,outside,h,false,false,0),true);
        assert.equal(ignorePointer(b,outside,h,true,true,500),false);
        const n=bounds.length;
        s.sendBounds(s.pos.x,s.pos.y);
        assert.equal(bounds.length,n);
        const target={x:100,y:100};
        const rebased=S.rebaseCenter({x:target.x-view.x,y:target.y-view.y},view,{x:0,y:0},[primary.workArea]);
        assert.deepEqual({...rebased},target);
      }
    }
  }
});
test('disabled toss still follows the pointer, stale releases stop, bounded launch and single-screen impacts',()=>{
  const rnd=random(3),{s,S,sync,animation,areas}=world();
  s.position();sync({...P.defaults,toss:false});
  for(let i=0;i<120;i++){
    const x=s.pos.x,dx=x>800?-30:30;
    s.onPointerDown({button:0,pointerId:i,screenX:x,screenY:500});
    s.onPointerMove({pointerId:i,screenX:x+dx,screenY:500});
    const fn=animation.get(s.dragFollow);animation.delete(s.dragFollow);fn(120);
    assert.ok((s.pos.x-x)*dx>0);
    s.onPointerUp({pointerId:i});assert.equal(s.throwRef,null);
    assert.equal(s.pos.x,x+dx);
  }
  const space=S.throwSpace({areas,size:s.size,sideAllow:s.sideAllow});
  for(let i=0;i<3000;i++){
    const x=rnd(10000)-5000,y=rnd(10000)-5000;
    const trail=[{t:0,x:0,y:0},{t:60,x,y}];
    assert.equal(S.estimateReleaseVelocity(trail,211),null);
    assert.equal(S.estimateReleaseVelocity(trail,60,s.physics),null);
    const speed=S.slingshotVelocity(S.pullAngle(x,y),S.slingshotPower(Math.hypot(x,y),s.size),.9);
    assert.ok(Math.hypot(speed.vx,speed.vy)<=S.MAX_THROW_SPEED+1e-8);
    assert.ok(speed.vx*x+speed.vy*y<=1e-8);
    const a=S.throwFrameRegion({x,y,...speed},rnd(1000)/1000,space);
    assert.ok([a.x,a.y,a.vx,a.vy].every(Number.isFinite));
    const b=space.bounds[0];assert.ok(a.x>=b.minX&&a.x<=b.maxX&&a.y>=b.minY&&a.y<=b.maxY);
  }
});
test('pause during decode, resume, A-B-A, cancellation, load failures and stale callbacks',()=>{
  const {s,frames,settle,pausePet,signal,sync,clock}=world(),rnd=random(4);
  s.playOnce('idle');settle();
  signal('working-mid');const stale=frames.at(-1);
  pausePet(true);pausePet(false);settle();stale();
  assert.equal(s.pending,null);assert.ok(s.video.src.endsWith('/charge-balanced.webm'));
  s.playOnce('fan');const pending=s.pending;
  (s.front?s.videoA:s.videoB).onerror();
  assert.equal(s.pending,null);assert.equal(s.anim,'charge');assert.equal(s.video.paused,false);
  pending.cancel();
  const options={...P.defaults};
  for(let i=0;i<6000;i++){
    const action=rnd(10);
    if(action===0)pausePet(!s.parked);
    else if(action===1){options.skin=skins[rnd(4)];sync({...options})}
    else if(action===2){options.quality=['eco','balanced','hd'][rnd(3)];sync({...options})}
    else if(action===3)settle();
    else if(action===4&&frames.length>=2){
      const before=s.video;
      frames[rnd(frames.length-1)]();
      assert.equal(s.video,before);
    }else signal([null,'thinking','working-low','working-mid','working-high','result','waiting','success','error'][rnd(9)]);
    if(s.parked)assert.ok(!s.pending&&s.videoA.paused&&s.videoB.paused);
    if(i%11===0){
      pausePet(false);settle();
      assert.ok(!s.pending&&s.video.src.endsWith(reels[options.skin][s.anim][options.quality==='auto'?'balanced':options.quality].name));
      assert.ok(!s.video.paused&&s.video.loop===!s.once);
      assert.ok(clock.size<=6,'timer leak '+clock.size);
    }
  }
});
test('exhaustive success memory transition, including intervening nonterminal signals',()=>{
  const {s,signal,settle,run}=world();
  const states=[null,'success','five'],inputs=[null,...Object.keys(P.labels).filter(k=>k!=='idle')];
  for(const previous of states)for(const value of inputs)for(const choice of [0,.999]){
    run('Math.random=()=>'+choice);
    s.lastSuccess=previous;signal(value);settle();
    assert.equal(s.workState,value);
    if(value==='success'){
      assert.ok(['success','five'].includes(s.anim)&&s.anim!==previous);
      assert.equal(s.lastSuccess,s.anim);
    }else assert.equal(s.lastSuccess,previous);
    assert.equal(s.video.loop,!!value&&!P.terminal(value));
    assert.ok(Object.hasOwn(reels.newyear,s.anim));
    if(value==='error'){s.handleEnded();assert.ok(s.errorHold);signal(null);assert.ok(!s.errorHold)}
  }
});

test('generated hook trees preserve other handlers, including command lookalikes and BOM',t=>{
  const {integration}=require('../app/agent');
  const parentDir=path.resolve(__dirname,'../qa');
  fs.mkdirSync(parentDir,{recursive:true});
  const temp=fs.mkdtempSync(path.join(parentDir,'hook-check-'));
  t.after(()=>{
    assert.equal(path.dirname(fs.realpathSync(temp)),fs.realpathSync(parentDir));
    fs.rmSync(temp,{recursive:true,force:true});
  });
  const h=integration(temp,temp,{});
  fs.writeFileSync(h.local,'');
  const rnd=random(5);
  for(const [provider,file] of Object.entries(h.files)){
    const parent=path.dirname(file);
    fs.mkdirSync(parent,{recursive:true});
    for(let i=0;i<24;i++){
      const orig={plugins:[rnd(100),{text:'原始设置 '+i}],enabled:i%2===0};
      if(provider!=='agy')orig.hooks={Stop:Array.from({length:1+rnd(6)},(_,j)=>({
        matcher:'tool-'+j,hooks:[{command:'echo "C:/SarenLink.exe" --hook '+provider},{command:'other-'+rnd(20)}]
      })),Custom:[{arbitrary:true}]};
      if(provider!=='agy'&&i%4===0)orig.hooks.Stop=[];
      if(provider!=='agy'&&i%4===1)orig.hooks={};
      const base=(i%2?'\uFEFF':'')+JSON.stringify(orig);
      fs.writeFileSync(file,base);
      h.update(provider,true);assert.ok(h.installed(provider));
      const bytes=fs.readFileSync(file,'utf8'),count=fs.readdirSync(parent).length;
      h.update(provider,true);
      assert.equal(fs.readFileSync(file,'utf8'),bytes);assert.equal(fs.readdirSync(parent).length,count);
      h.update(provider,false);h.update(provider,false);
      assert.ok(!h.installed(provider));
      assert.equal(fs.readFileSync(file,'utf8'),base);
    }
    fs.writeFileSync(file,'{"custom":2}');
    h.update(provider,true);
    const edited=JSON.parse(fs.readFileSync(file));edited.custom=3;
    fs.writeFileSync(file,JSON.stringify(edited));
    h.update(provider,false);
    assert.deepEqual(JSON.parse(fs.readFileSync(file)),{custom:3});
    const invalid=provider==='agy'?{'saren-newyear-companion':{custom:42}}:{hooks:{Stop:null}};
    for(const raw of ['null','{broken','[]','"scalar"',JSON.stringify(invalid)]){
      fs.writeFileSync(file,raw);
      assert.throws(()=>h.update(provider,true));
      assert.equal(fs.readFileSync(file,'utf8'),raw);
    }
    assert.ok(fs.readdirSync(parent).every(n=>!n.endsWith('.tmp')));
  }
});
test('every gallery, sticker and animation reference resolves in all 4 skins and all 3 tiers',()=>{
  const {animations:a}=pack,names=new Set(),keys=Object.keys(pack.memes);
  assert.equal(keys.length,18);assert.equal(new Set(skins).size,4);
  for(const skin of skins){
    const rows=catalog.bySkin[skin],ids=rows.map(r=>r[0]);
    assert.equal(new Set(ids).size,16);
    assert.deepEqual(rows.filter(r=>r[4]==='过渡').map(r=>r[0]).sort(),['drag','turn']);
    assert.deepEqual(['日常','跑动','工作','专属'].map(k=>rows.filter(r=>r[4]===k).length),[5,3,4,2]);
    const meta=catalog.skins.find(s=>s.id===skin);
    for(const action of [meta.reveal,...a.events.workStatus.flat(),...Object.values(P.speed),...a.moves.actions.map(m=>m.name),
      ...a.categories.flatMap(c=>c.actions),...a.clicks,...a.idle,...a.drag,...a.impacts,...a.turn])assert.ok(ids.includes(action));
    for(const key of [meta.greetMeme,...Object.values(pack.memeFor),...Object.values(pack.memeForBySkin[skin]),
      ...Object.keys(pack.memeMetaBySkin[skin])]){
      assert.ok(keys.includes(key));assert.ok(pack.memeLinesBySkin[skin][key]||pack.memeLines[key]);
    }
    for(const [id,,,sec] of rows){
      assert.ok((lines.bySkin[skin][id]||lines[id]).every(x=>x.trim()));
      for(const [tier,height] of [['eco',360],['balanced',540],['hd',720]]){
        const clip=reels[skin][id][tier];
        assert.equal(clip.h,height);assert.equal(clip.name,skin+'/'+id+'-'+tier+'.webm');
        assert.equal(clip.fps,tier==='eco'?30:60);assert.equal(clip.frames,Math.round(sec*clip.fps));
        assert.ok(!names.has(clip.name));names.add(clip.name);
      }
    }
  }
  assert.equal(names.size,192);
});
test('all 55 × 55 size transitions preserve the foot line and return without pixel drift',()=>{
  const {s,signal,settle}=world();
  s.sendBounds(650,420);signal('working-high');settle();
  const video=s.video;
  for(let from=224;from<=656;from+=8){
    s.resize(from);const before={...s.pos};
    for(let to=224;to<=656;to+=8){
      s.resize(to);
      assert.equal(s.pos.x+s.halfW,846);
      assert.ok(Math.abs(s.pos.y+s.height-(420+392*9/16))<=.5);
      s.resize(from);assert.deepEqual({...s.pos},before);
      assert.equal(s.video,video);assert.equal(s.anim,'dash');
    }
  }
});

test('exhaustive report transition for all 3200 source/state/second pairs with a virtual clock',()=>{
  const main=require.resolve('../app/main'),local=require('node:module').createRequire(main);
  const app={setName(){},setAppUserModelId(){},disableHardwareAcceleration(){},commandLine:{appendSwitch(){}},
    getPath:()=>__dirname,requestSingleInstanceLock:()=>false,quit(){}};
  const noop=()=>{},events=[],updates=[],active=new Set();
  let time;
  const ctx=vm.createContext({
    __dirname:path.dirname(main),process:{env:{},argv:[]},module:{},console,events,updates,
    require:id=>id==='electron'?{app}:id==='node:fs'?{existsSync:()=>false,readFileSync:()=>{throw Error('absent')}}:local(id),
    Date:class extends Date{static now(){return time}},
    setTimeout(fn,ms){
      const lease={ms,refresh(){this.until=time+ms},fire(){active.delete(this);fn()}};
      lease.refresh();active.add(lease);return lease;
    },
    clearTimeout:t=>active.delete(t),noop
  });
  vm.runInContext(fs.readFileSync(main,'utf8'),ctx);
  const api=vm.runInContext('opts.agent=true;group={win:{isDestroyed:()=>false,webContents:{send:(c,m)=>events.push(m.data)}}};'+
    'panel={isDestroyed:()=>false,webContents:{send:(c,v)=>updates.push(v.last)}};'+
    '({report,reset:()=>{clearTimeout(timer);last="";status=null},get:()=>status})',ctx);
  const sources=Object.keys(require('../app/agent').clients),states=Object.keys(P.labels);
  assert.equal(sources.length*states.length,40);
  let count=0;
  for(const a of sources)for(const b of states)for(const c of sources)for(const d of states)for(const dt of [100,1000]){
    api.reset();time=10000;api.report(a,b);
    events.length=updates.length=0;
    time+=dt;api.report(c,d);count++;
    const next=d==='idle'?null:d;
    assert.equal(api.get(),next);
    const replay=b!==d||['success','error'].includes(d);
    assert.deepEqual(events,replay?[next]:[]);
    assert.equal(updates.length,Number(replay||a!==c||dt===1000));
    assert.equal(active.size,Number(next!==null));
    if(next){
      const [timer]=active;
      assert.equal(timer.until,time+(['success','error'].includes(d)?8000:d==='waiting'?900000:240000));
      timer.fire();assert.equal(api.get(),null);assert.equal(events.at(-1),null);
    }
  }
  assert.equal(count,3200);
});
