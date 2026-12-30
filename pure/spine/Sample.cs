using System;
using System.Collections.Generic;
using System.Linq;
using System.IO;
using System.Text.Json;
using Spine3_6_39;
using SkiaSharp;

public class Sample: TextureLoader {
 public void Load(AtlasPage page,string path){page.width=page.height=1024;page.rendererObject=path;}
 public void Unload(object texture) {}
 public static SkeletonData data;
 public static Skeleton sk;
 public static void Eval(Animation a,float t){
   sk.SetToSetupPose();
   a.Apply(sk,0,t,false,null,1,MixPose.Setup,MixDirection.In);
   sk.UpdateWorldTransform();
 }
 public static int Main(string[] args) {
   var atlas=new Atlas("133531.atlas",new Sample());
   data=new SkeletonBinary(atlas).ReadSkeletonData("133531.skel");
   sk=new Skeleton(data);
   var all=data.Animations.ToArray();
   if(args.Length>0&&args[0]=="timing"){
     var report=new List<object>();
     foreach(var anim in all){
       var times=new List<double>();
       foreach(var tl in anim.Timelines){
         var cl=tl.GetType();
         if(!(cl.GetProperty("Frames")?.GetValue(tl) is float[] frames))continue;
         int length=(int)cl.GetProperty("FrameCount").GetValue(tl);
         for(int k=0;k<length;k++) times.Add(frames[k*(frames.Length/length)]);
       }
       var grid=times.Distinct().OrderBy(t=>t).ToArray();
       report.Add(new{anim.Name,anim.Duration,keys=times.Count,instants=grid.Length,off30=times.Count(t=>Math.Abs(30*t-Math.Round(30*t))>.0001),off60=times.Count(t=>Math.Abs(60*t-Math.Round(60*t))>.0001),step=grid.Length<2?0:grid.Zip(grid.Skip(1),(a,b)=>b-a).Min()});
     }
     File.WriteAllText("timing.json",JsonSerializer.Serialize(report));return 0;
   }
   if(args.Length>0)return Render(args);
   Console.WriteLine($"Version {data.Version} bones={data.Bones.Count}, slots={data.Slots.Count}, skins={data.Skins.Count}, anims={all.Length}");
   int index=0;
   foreach(var a in all)Console.WriteLine($"{index++,2} {a.Name,-35} {a.Duration:0.00} s");
   Console.WriteLine("bones="+String.Join(",",data.Bones.Select(b=>b.Name)));
   File.WriteAllText("motions.json",JsonSerializer.Serialize(all.Select(a=>new{a.Name,a.Duration})));
   Eval(all.First(a=>a.Name.Contains("noWeapon_idle")),.13f);
   foreach(var s in sk.DrawOrder)if(s.Attachment!=null&&s.A>0)Console.WriteLine($"{s.Data.Name} {s.Attachment.Name} {s.Bone.Data.Name} {s.Attachment.GetType().Name} {s.Bone.WorldX:0},{s.Bone.WorldY:0} {s.A:0.0}");
   return 0;
 }
 static int Render(string[] args){
   Directory.CreateDirectory("timeline");
   var aa=data.Animations.ToArray();
   for(int idx=0;idx<aa.Length;idx++){
     Animation a=aa[idx];
     var frames=new List<object>();var slots=new List<object>();
     int n=(int)Math.Round(a.Duration*60);
     for(int frame=0;frame<=n;frame++){
       Eval(a,(float)frame/60f);slots=new List<object>();
       foreach(var s in sk.DrawOrder){
         if(s.A<.001f||s.Attachment==null)continue;
         if(s.Attachment is MeshAttachment)throw new Exception("mesh");
         if(!(s.Attachment is RegionAttachment r))continue;
         var ar=(AtlasRegion)r.RendererObject;
         if(ar.width<2||ar.height<2)continue;
         float[] xy = new float[8];r.ComputeWorldVertices(s.Bone,xy,0);
         var i=ar.rotate?6:4;var j=(i+2)%8;var k=(i+6)%8;
         var w=ar.rotate?ar.height:ar.width;var h=ar.rotate?ar.width:ar.height;
         slots.Add(new object[]{s.Data.Name,r.Name,ar.x,ar.y,w,h,
           (xy[j]-xy[i])/w,(xy[j+1]-xy[i+1])/w,(xy[k]-xy[i])/h,(xy[k+1]-xy[i+1])/h,xy[i],xy[i+1],
           s.A*r.A,s.Bone.WorldX,s.Bone.WorldY,s.Data.BlendMode.ToString(),s.R,s.G,s.B});
       }
       frames.Add(slots);
     }
     File.WriteAllText("timeline/"+idx+".json",JsonSerializer.Serialize(frames));
   }
   return 0;
 }
}
