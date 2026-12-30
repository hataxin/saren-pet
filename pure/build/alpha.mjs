import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
// Stream the full-resolution decoded alpha plane. A downscaled probe hides edge ringing.
export async function checkAlpha(file,{w,h,frames}){
 const ff=spawn('ffmpeg',['-v','error','-c:v','libvpx-vp9','-threads','3','-i',file,'-filter_threads','1','-vf','alphaextract','-f','rawvideo','pipe:1'],{stdio:['ignore','pipe','inherit'],windowsHide:true});
 const exit=once(ff,'exit');
 let n=0,ptr=0,outer=0,footMin=h,footMax=0;
 const a=Buffer.alloc(w*h),step=Math.max(1,Math.floor(h/80));
 for await(const bytes of ff.stdout){
   let pos=0;
   while(pos<bytes.length){
     const length=Math.min(bytes.length-pos,a.length-ptr);
     bytes.copy(a,ptr,pos,pos+length);ptr+=length;pos+=length;
     if(ptr<a.length)continue;
     let visible=0,transparent=0;
     for(let i=0;i<a.length;i+=w)outer=Math.max(outer,a[i],a[i+w-1]);
     for(let i=0;i<w;i++)outer=Math.max(outer,a[i],a[a.length-w+i]);
     for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
       const v=a[y*w+x];if(v>=175)visible++;if(v<5)transparent++;
     }
     assert.ok(visible>130&&transparent>150,file+' #'+n+' '+visible+' '+transparent);
     // In the idle-based rig the toe is the lowest opaque point just left of centre (video is mirrored).
     let row=h-1;
     foot: for(;row>=0;row--)for(let x=w/2;x<w/2+Math.round(h*.052);x++)if(a[row*w+x]>128)break foot;
     footMin=Math.min(footMin,row);footMax=Math.max(footMax,row);
     ptr=0;n++;
   }
 }
 assert.equal((await exit)[0],0,file);
 assert.equal(n,frames,file);assert.equal(ptr,0,file);
 return {outer,footMin,footMax}
}
