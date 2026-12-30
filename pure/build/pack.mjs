import {createPackage,listPackage} from '../../build/node_modules/@electron/asar/lib/asar.js';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {rcedit} from '../../build/node_modules/rcedit/lib/index.js';
import {SKIN_IDS} from './skins.mjs';
const root=path.join(fileURLToPath(new URL('.',import.meta.url)),'..');
const {version}=JSON.parse(fs.readFileSync(path.join(root,'app/package.json')));
const out=path.resolve(process.argv[2]||path.join(root,'../release/Saren-'+version));
const app=path.join(root,'app'),pkg=path.join(root,'../pkg');
if(!fs.readFileSync(path.join(app,'ui/index.html'),'utf8').includes('咲恋桌宠 '+version+'</div>'))throw Error('Settings version mismatch');
const catalog=JSON.parse(fs.readFileSync(path.join(app,'catalog.json')));
const pack=JSON.parse(fs.readFileSync(path.join(app,'saren-config.json')));
const keys=Object.keys(pack.memes);
if(keys.length!==18)throw Error('Bad sticker key count');
for(const skinId of SKIN_IDS){
 const mdir=path.join(app,'memes',skinId);
 if(fs.readdirSync(mdir).length!==18||keys.some(k=>!fs.existsSync(path.join(mdir,k+'.png'))))throw Error('Bad sticker set '+skinId);
 if(!fs.existsSync(path.join(app,'ui/scenes',skinId+'.png')))throw Error('Missing scene '+skinId);
}
const media=JSON.parse(fs.readFileSync(path.join(app,'media.json')));
if(fs.existsSync(path.join(app,'media'))||catalog.skins.length!==SKIN_IDS.length)throw Error('Unexpected catalog');
let totalClips=0;
for(const skinId of SKIN_IDS){
 const rows=catalog.bySkin[skinId];
 if(!rows||rows.length!==16)throw Error('Bad skin catalog '+skinId);
 if(fs.readdirSync(path.join(app,'reel',skinId)).length!==48)throw Error('Bad reel count '+skinId);
 if(fs.readdirSync(path.join(app,'portraits',skinId)).length!==16)throw Error('Bad portrait count '+skinId);
 for(const [key,,,sec] of rows)for(const [q,r] of Object.entries(media[skinId][key])){
  if(!fs.existsSync(path.join(app,'reel',r.name))||r.frames!==Math.round(sec*r.fps)||r.fps!==(q==='eco'?30:60))throw Error(r.name);
  totalClips++;
 }
}
for(const dir of [out,path.join(out,'locales'),path.join(out,'resources')])fs.mkdirSync(dir,{recursive:true});
const exe=path.join(out,'咲恋桌宠.exe');
for(const file of fs.readdirSync(pkg,{withFileTypes:true})){
 if(file.isFile())fs.copyFileSync(path.join(pkg,file.name),file.name==='electron.exe'?exe:path.join(out,file.name));
}
for(const loc of fs.readdirSync(path.join(pkg,'locales'))){
 if(/^(en-US|zh-CN|zh-TW|ja)(\.|_)/.test(loc))fs.copyFileSync(path.join(pkg,'locales',loc),path.join(out,'locales',loc));
}
fs.copyFileSync(path.join(app,'LICENSE-dsh-pet.txt'),path.join(out,'LICENSE-dsh-pet.txt'));
await createPackage(app,path.join(out,'resources/app.asar'));
const entries=listPackage(path.join(out,'resources/app.asar'));
if(entries.filter(n=>n.endsWith('.webm')).length!==totalClips)throw Error('Bad asar webm count');
if(entries.filter(n=>/[\\/]memes[\\/][^\\/]+[\\/].+\.png$/i.test(n)).length!==SKIN_IDS.length*18)throw Error('Missing stickers');
if(entries.filter(n=>/[\\/]ui[\\/]scenes[\\/][^\\/]+\.png$/i.test(n)).length!==SKIN_IDS.length)throw Error('Missing scenes');
await rcedit(exe,{icon:path.join(app,'icons/saren.ico'),'file-version':version,'product-version':version,'version-string':{ProductName:'咲恋桌宠',FileDescription:'咲恋桌宠 · 四装扮 AI 桌面伴侣',OriginalFilename:'咲恋桌宠.exe',InternalName:'SarenPet',CompanyName:'Saren Desktop',LegalCopyright:'dsh-pet contributors · personal fan project'}});
fs.copyFileSync(path.join(root,'使用说明.md'),path.join(out,'使用说明.md'));
console.log(exe,'clips:',totalClips);
