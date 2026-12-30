using System;
using System.IO;
using System.IO.Pipes;
using System.Text;
using System.Globalization;
using System.Web.Script.Serialization;
using System.Collections.Generic;
using System.Reflection;
[assembly: AssemblyTitle("SarenLink")]
[assembly: AssemblyDescription("Saren - local state events")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0")]
[assembly: AssemblyInformationalVersion("1.0")]

class SarenLink {
  static string Get(Dictionary<string,object> d,string k) {
    object val;
    return d!=null && d.TryGetValue(k,out val) && val!=null ? val.ToString() : "";
  }
  static bool TryNum(Dictionary<string,object> d,string k,out double num) {
    num=0;
    object val;
    if(d==null||!d.TryGetValue(k,out val)||val==null)return false;
    return double.TryParse(Convert.ToString(val,CultureInfo.InvariantCulture),NumberStyles.Float,CultureInfo.InvariantCulture,out num)
      && num>=0 && !double.IsInfinity(num);
  }
  static Dictionary<string,object> Obj(Dictionary<string,object> d,string k) {
    object val;
    return d!=null&&d.TryGetValue(k,out val) ? val as Dictionary<string,object> : null;
  }
  static string SpeedAction(double tps) {
    if(tps>=80)return "working-high";
    if(tps>=30)return "working-mid";
    return "working-low";
  }
  static bool TryExtractTps(Dictionary<string,object> e,out double tps) {
    tps=0;
    var scopes=new[]{e,Obj(e,"usage"),Obj(e,"metrics"),Obj(e,"response"),Obj(Obj(e,"response"),"usage")};
    foreach(var s in scopes) {
      if(s==null)continue;
      if(TryNum(s,"tokens_per_second",out tps)||TryNum(s,"tps",out tps)||TryNum(s,"tok_per_sec",out tps)) {
        return true;
      }
      double tokens,ms;
      if((TryNum(s,"output_tokens",out tokens)||TryNum(s,"completion_tokens",out tokens)) && tokens>0) {
        if((TryNum(s,"duration_ms",out ms)||TryNum(s,"elapsed_ms",out ms)||TryNum(s,"latency_ms",out ms)) && ms>0) {
          tps=tokens*1000.0/ms;
          if(tps>0 && !double.IsInfinity(tps))return true;
        }
        double sec;
        if((TryNum(s,"duration_sec",out sec)||TryNum(s,"duration",out sec)) && sec>0) {
          tps=tokens/sec;
          if(tps>0 && !double.IsInfinity(tps))return true;
        }
      }
    }
    return false;
  }
  // Handle only structured metadata. No stdout, approval decisions, transcripts, or network requests.
  static string ReadHook() {
    const int limit=1024*1024;
    var buf=new byte[4096];int n;
    Dictionary<string,object> e;
    using(var input=Console.OpenStandardInput())
    using(var body=new MemoryStream()) {
      while((n=input.Read(buf,0,buf.Length))>0) {
        if(body.Length+n>limit) { while(input.Read(buf,0,buf.Length)>0){} return ""; }
        body.Write(buf,0,n);
      }
      var json=Encoding.UTF8.GetString(body.GetBuffer(),0,(int)body.Length).TrimStart('\uFEFF');
      e=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(json);
    }
    if(e==null)return "";
    string name=Get(e,"hook_event_name");
    if(name=="")name=Get(e,"hookEventName");
    double tps;
    switch(name) {
      case "PreInvocation":return "thinking";
      case "UserPromptSubmit": return "thinking";
      case "PreToolUse": return TryExtractTps(e,out tps)?SpeedAction(tps):"working";
      case "PostToolUse":
        if(!String.IsNullOrEmpty(Get(e,"error")))return "error";
        object val; int code;
        if(e.TryGetValue("tool_response", out val)) {
          var r=val as Dictionary<string,object>;
          if(Get(r,"isError")=="True"||Get(r,"is_error")=="True"||
            (int.TryParse(Get(r,"exit_code"),out code)&&code!=0)) return "error";
        }
        return "result";
      case "PermissionRequest": return "waiting";
      case "Stop":
        string reason=Get(e,"terminationReason");
        if(reason=="USER_CANCELED")return "idle";
        if(reason=="ERROR"||reason.StartsWith("MAX_")||Get(e,"error")!="")return "error";
        return Get(e,"fullyIdle")=="False"?(TryExtractTps(e,out tps)?SpeedAction(tps):"working"):"success";
      case "PostModelRequest":
        if(Get(e,"status")=="failed")return "error";
        return TryExtractTps(e,out tps)?SpeedAction(tps):"";
      case "PostToolUseFailure": case "StopFailure":return "error";
      case "Interrupt": return "idle";
    }
    return "";
  }
  static string ParseCli(string[] args) {
    if(args.Length==1)return args[0];
    double tps;
    if(args.Length==2&&(args[0]=="tps"||args[0]=="working")&&double.TryParse(args[1],NumberStyles.Float,CultureInfo.InvariantCulture,out tps)&&tps>=0&&!double.IsInfinity(tps)) {
      return SpeedAction(tps);
    }
    return "";
  }
  static int Main(string[] args) {
    bool hook=args.Length>0&&args[0]=="--hook";
    string source=hook&&args.Length==2?args[1]:"cli";
    if(source!="codex"&&source!="agy"&&source!="claude")source="cli";
    try {
      string action=hook?ReadHook():ParseCli(args);
      if(!Array.Exists(new[]{"thinking","working","working-low","working-mid","working-high","result","waiting","success","error","idle"},s=>s==action)) return hook?0:64;
      using(var pipe=new NamedPipeClientStream(".","NewYearSaren.State.v1",PipeDirection.Out,PipeOptions.None,System.Security.Principal.TokenImpersonationLevel.Identification)) {
        pipe.Connect(80);
        byte[] bytes=Encoding.ASCII.GetBytes(source+" "+action+"\n");
        pipe.Write(bytes,0,bytes.Length);pipe.Flush();
      }
      return 0;
    } catch {return hook?0:3;}
    finally { if(hook&&source=="agy")try{Console.WriteLine("{}");}catch{} }
  }
}
