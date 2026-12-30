import fs from 'node:fs';
import {stickers} from './stickers.mjs';
import {SKINS} from './skins.mjs';
import {skinLibrary} from './library.mjs';
const dir=new URL('../app/',import.meta.url);
const read=n=>JSON.parse(fs.readFileSync(new URL(n+'.json',dir)));
const write=(n,d)=>fs.writeFileSync(new URL(n+'.json',dir),JSON.stringify(d,null,2)+'\n');
const pack=read('saren-config'),l=read('lines');
const states=['thinking','working','result','waiting','success','error'];
const workAnims=['idle','charge','result','waiting',['success','five'],'error'];

const nyLib=skinLibrary('newyear');
const baseKeys=['morning','noon','night','aside','working','thinking',...nyLib.library.map(row=>row[0])];
const lines=Object.fromEntries(baseKeys.map(k=>[k,l[k]]));
lines.bySkin={};
lines.dress={};

const bySkin={};
const skinsMeta=[];
for(const meta of SKINS){
 const lib=skinLibrary(meta.id);
 const badge=id=>id==='error'?'坐姿改编':id==='startle'?'融合动作':(lib.blends[id]&&(lib.blends[id].intro||lib.blends[id].outro))?'平滑衔接':'原动作';
 bySkin[meta.id]=lib.library.map(([id,label,secs,index,group])=>[
  id,label,'',secs,group,index,badge(id),id==='startle'?['000000_noWeapon_idle + '+meta.combatPrefix+'_damage']:lib.names(id)
 ]);
 lines.bySkin[meta.id]=Object.fromEntries(Object.entries(meta.specials).map(([id,sp])=>[id,sp.lines]));
 lines.dress[meta.id]=meta.greet;
 skinsMeta.push({id:meta.id,name:meta.name,short:meta.short,seal:meta.seal,roman:meta.roman,scene:meta.scene,reveal:meta.reveal,theme:meta.theme,greetMeme:meta.greetMeme});
 const used=lib.library.flatMap(([id])=>[...new Set(lib.keys(id))]);
 if(new Set(used).size!==used.length)throw Error('重复轨道 '+meta.id);
}

pack.pets[0].name='咲恋桌宠';
pack.animations={
 idle:['idle'],turn:['turn'],drag:['drag'],clicks:['startle'],impacts:['startle'],
 moves:{default:pack.animations.moves.default,actions:[{name:'walk'},{name:'run',params:{minDist:235,maxDist:365}},{name:'dash',params:{minDist:315,maxDist:450}},{name:'charge',params:{minDist:245,maxDist:375}}]},
 categories:[{id:'专属',weight:12,actions:['wish','fan']},{id:'日常',weight:10,actions:['shy','five']},{id:'工作',weight:2,actions:['waiting']}],
 events:{workStatus:workAnims,balance:[],whisper:[]},sleep:[]
};
pack.workStatusTexts=states.map(id=>lines[id]);
pack.memes=Object.fromEntries(stickers.map(([name,description])=>[name,description]));
pack.memeLines=Object.fromEntries(stickers.map(([name,,text])=>[name,text]));
pack.memeMetaBySkin=Object.fromEntries(SKINS.map(s=>[s.id,Object.fromEntries(Object.entries(s.memeOverrides||{}).map(([k,v])=>[k,{caption:v.caption,desc:v.desc}]))]));
pack.memeLinesBySkin=Object.fromEntries(SKINS.map(s=>[s.id,Object.fromEntries(Object.entries(s.memeOverrides||{}).map(([k,v])=>[k,v.line]))]));
pack.whisperImageEnabled=true;
pack.memeFor={
 thinking:'让我想想',waiting:'等你确认哦',success:'搞定收工',
 startle:'别突然戳我呀',error:'好像没跑通',working:'正在忙活呢',
 run:'正在忙活呢',charge:'正在忙活呢',dash:'正在忙活呢',result:'先记下来',
 five:'配合满分',morning:'元气问候',noon:'喝口茶冷静一下',night:'别太拼歇会儿',
 fan:'赏雪摸鱼中',wish:'喝口茶冷静一下',idle:'我在这儿守着'
};
pack.memeForBySkin=Object.fromEntries(SKINS.map(s=>[s.id,s.memeFor||{}]));
const validKey=k=>k in pack.memes;
if(Object.keys(pack.memes).length!==18||!Object.values(pack.memeFor).every(validKey)||!SKINS.every(s=>Object.keys(s.memeOverrides||{}).every(validKey)&&Object.values(s.memeFor||{}).every(validKey)))throw Error('贴纸映射有误');
delete pack.sleepStartTexts;delete pack.sleepEndTexts;delete pack.sleepRefuseTexts;
pack.whisperPrompt='你是主人桌面上的咲恋，温柔可靠、会照顾人，偶尔带点俏皮与害羞。说话自然随意、短短一句（20字以内），说人话不啰嗦，不要解释你自己，不要提你是AI。';

write('catalog',{skins:skinsMeta,bySkin});
write('saren-config',pack);
write('lines',lines);
console.log('skins',skinsMeta.length,'perSkin',bySkin.newyear.length,'visible',bySkin.newyear.filter(r=>r[4]!=='过渡').length);
