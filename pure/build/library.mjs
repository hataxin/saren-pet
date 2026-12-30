import {SKIN_BY_ID} from './skins.mjs';
import {skinAssets} from './pose.mjs';
export const loops={idle:3,walk:4,run:4,dash:4,charge:4};

const cache=new Map();
export function skinLibrary(skinId='newyear'){
 if(cache.has(skinId))return cache.get(skinId);
 const meta=SKIN_BY_ID[skinId];
 const {timing}=skinAssets(skinId);
 const byName=Object.fromEntries(timing.map((t,i)=>[t.Name,i]));
 const find=name=>{
  if(name in byName)return byName[name];
  throw Error(`Track ${name} missing in skin ${skinId}`);
 };
 const p=meta.combatPrefix;
 const rows=[
  ['idle','待机发呆',find('000000_noWeapon_idle'),'日常',.09],
  ['walk','随便走走',find(p+'_walk'),'日常',.18],
  ['startle','被吓一跳',find(p+'_damage'),'日常',.22],
  ['five','开心击掌',find('000000_friend_hightouch'),'日常',.40],
  ['shy','害羞偷笑',find('000000_noWeapon_joy_short'),'日常',.38],
  ['run','轻快小跑',find('000000_noWeapon_run'),'跑动',.17],
  ['charge','加速快跑',find(p+'_run'),'跑动',.11],
  ['dash','全力冲刺',find('000000_noWeapon_run_super'),'跑动',.16],
  ['result','鞠躬',find('000000_stamina_karin_ojigi'),'工作',.43],
  ['waiting','等你确认',find('000000_dear_smile'),'工作',.49],
  ['success','开心欢呼',find('000000_dear_jump'),'工作',.46],
  ['error','坐下叹气',find(p+'_die'),'工作',.84],
  ['fan',meta.specials.fan.label,find(meta.specials.fan.track),'专属',meta.specials.fan.thumb],
  ['wish',meta.specials.wish.label,find(meta.specials.wish.track),'专属',meta.specials.wish.thumb],
  ['drag','被拎起来',find('000000_balloon_flying_loop'),'过渡',.44],
  ['turn','东张西望',find('000000_balloon_in'),'过渡',.4]
 ];
 const sources=Object.fromEntries(rows.map(([id,,i])=>[id,i]));
 const keys=id=>Array(loops[id]||1).fill(sources[id]);
 const length=i=>Math.round(timing[i].Duration*60);
 const names=id=>[...new Set(keys(id))].map(i=>timing[i].Name);
 const blends=meta.blends;
 const totalTicks=id=>{
  const raw=keys(id).reduce((n,i)=>n+length(i),0);
  const b=blends[id];
  if(!b)return raw;
  return raw-(b.trimStart||0)-(b.trimEnd||0)+(b.intro||0)+(b.outro||0);
 };
 const library=rows.map(([id,name,idx,group,thumb])=>[id,name,totalTicks(id)/60,idx,group,thumb]);
 const acts=Object.fromEntries(library.map(([id,,t])=>[id,t]));
 const out={skinId,meta,timing,rows,sources,keys,length,names,blends,totalTicks,library,acts};
 cache.set(skinId,out);
 return out;
}
