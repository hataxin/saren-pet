param([string]$Label,[string]$Variant='new',[int]$Seconds=24,[int]$Rounds=3,[int]$Warm=30,[string]$Quality='balanced',[string]$Scenes='idle,walk,fan,working,success,hidden',[int]$Size=392)
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
public class PetPerf {
 [DllImport("psapi.dll",SetLastError=true)] static extern bool GetProcessMemoryInfo(IntPtr h, byte[] info, int cb);
 public static double Read(int id){
   using(var p=Process.GetProcessById(id)){
     byte[] mem=new byte[96];
     if(!GetProcessMemoryInfo(p.Handle,mem,mem.Length))return -1;
     return BitConverter.ToUInt64(mem,80)/1048576.0;
   }
 }
}
'@
$env:ELECTRON_RUN_AS_NODE=$null
$qa=Join-Path $PSScriptRoot "qa\$Label"
$exe=(Resolve-Path -LiteralPath "$PSScriptRoot\..\pkg\electron.exe").Path
$trace=Join-Path $qa 'trace.jsonl'
if(Test-Path -LiteralPath $trace){throw 'Please choose a fresh label'}
$p=Start-Process -FilePath $exe -WorkingDirectory $PSScriptRoot -ArgumentList @('bench.cjs',$Label,$Variant,$Seconds,$Rounds,$Warm,$Quality,$Scenes,$Size) -WindowStyle Hidden -PassThru
$gpu=$true
while(-not $p.WaitForExit(2000)){
 if($gpu -and (Test-Path -LiteralPath $trace)){
  try {
   $s=Get-Content -LiteralPath $trace -Tail 1 | ConvertFrom-Json
   if(!$s.pids){continue}
   $re='^pid_('+($s.pids -join '|')+')_'
   $resident=($s.pids | ForEach-Object {try{[PetPerf]::Read($_)}catch{0}} | Measure-Object -Sum).Sum
   $data=Get-Counter -Counter '\GPU Engine(*)\Running Time','\GPU Process Memory(*)\Dedicated Usage','\GPU Process Memory(*)\Shared Usage' -MaxSamples 1 -ErrorAction SilentlyContinue
   $own=$data.CounterSamples | Where-Object {$_.InstanceName -match $re}
   if ($own) {
    $out=[ordered]@{ts=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();tag=$s.tag;pid=$p.Id;privateWs=$resident}
    foreach($f in 'Running Time','Dedicated Usage','Shared Usage'){
     $out[$f]=($own | Where-Object {$_.Path.EndsWith($f,[StringComparison]::OrdinalIgnoreCase)} | Measure-Object -Property RawValue -Sum).Sum
    }
    ([pscustomobject]$out | ConvertTo-Json -Compress) | Add-Content -LiteralPath "$qa\gpu.jsonl"
   }
  }catch{ $_.Exception.Message | Add-Content -LiteralPath "$qa\gpu-error.txt" }
 }
}
Get-Content -LiteralPath $trace -Tail 2
exit $p.ExitCode

