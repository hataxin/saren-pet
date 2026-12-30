#Requires -Version 5.1
param([string]$Destination = (Join-Path $PSScriptRoot 'dist'))
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$destinationPath=[IO.Path]::GetFullPath($Destination)
if (-not (Test-Path -LiteralPath $destinationPath)) {
    New-Item -ItemType Directory -Path $destinationPath | Out-Null
}
$sourceBase=Join-Path $destinationPath 'Saren-1.0-source'
$binaryBase=Join-Path $destinationPath 'Saren-1.0'
$built=Join-Path $PSScriptRoot 'release\Saren-1.0'
if(-not (Test-Path -LiteralPath "$built\resources\app.asar")) {throw 'Build the Windows package first.'}
foreach ($item in 'Saren-1.0-source','Saren-1.0-Windows-x64.zip','Saren-1.0-source.zip') {
    if(Test-Path -LiteralPath (Join-Path $destinationPath $item)){throw "Please choose a fresh destination for $item"}
}
if(Test-Path -LiteralPath $binaryBase) {
    $files=Get-ChildItem -LiteralPath $built -File -Recurse
    if ($files.Count -ne @(Get-ChildItem -LiteralPath $binaryBase -File -Recurse).Count) {throw 'Different existing release'}
    foreach ($file in $files) {
        $rel=$file.FullName.Substring($built.Length+1)
        if ((Get-FileHash -LiteralPath $file.FullName).Hash -ne (Get-FileHash -LiteralPath (Join-Path $binaryBase $rel)).Hash) {throw "Different existing file $rel"}
    }
} else {
    Copy-Item -LiteralPath $built -Destination $destinationPath -Recurse
}
foreach ($sub in 'build','src','pure','pure\qa') {
    New-Item -ItemType Directory -Path (Join-Path $sourceBase $sub) -Force | Out-Null
}
foreach($file in 'Build.ps1','Package.ps1','README.md','build\package.json','build\package-lock.json','src\SarenLink.cs','pure\bench.cjs','pure\start-bench.ps1'){
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination (Join-Path $sourceBase $file)
}
Get-ChildItem -LiteralPath "$PSScriptRoot\pure" -File -Filter '*.md' | Copy-Item -Destination "$sourceBase\pure"
foreach ($sub in 'app','build','spine') {
    Copy-Item -LiteralPath "$PSScriptRoot\pure\$sub" -Destination "$sourceBase\pure" -Recurse
}
foreach($file in 'verified.json','latency.json','perf-before.json','perf.json','memes-1.png','memes-2.png','memes-3.png'){
    $p=Join-Path "$PSScriptRoot\pure\qa" $file
    if(Test-Path -LiteralPath $p){ Copy-Item -LiteralPath $p -Destination "$sourceBase\pure\qa" }
}
$summary=@()
foreach($item in @(@('Saren-1.0','Saren-1.0-Windows-x64.zip'),@('Saren-1.0-source','Saren-1.0-source.zip'))) {
    $base=Join-Path $destinationPath $item[0]
    $target=Join-Path $destinationPath $item[1]
    [IO.Compression.ZipFile]::CreateFromDirectory($base,$target,[IO.Compression.CompressionLevel]::Optimal,$true,[Text.Encoding]::UTF8)
    $archive=[IO.Compression.ZipFile]::OpenRead($target)
    $sha=[Security.Cryptography.SHA256]::Create()
    try {
        $seen=@{}
        foreach($entry in $archive.Entries){
            if(!$entry.Name){continue}
            $rel=$entry.FullName.Replace('\','/')
            if(!$rel.StartsWith($item[0]+'/') -or $rel -match '(\.\.|:|/qa/(dev-|profile-|hook-check-)|/node_modules/|/\.git/)' -or $seen.ContainsKey($rel)){throw "Unexpected entry $rel"}
            $seen[$rel]=$true
            $file=Join-Path $destinationPath $rel
            $disk=(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
            $stream=$entry.Open()
            try{$hash=[BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','')}finally{$stream.Dispose()}
            if($hash -ne $disk){throw $rel}
        }
        if($seen.Count -ne @(Get-ChildItem -LiteralPath $base -Recurse -File -Force).Count){throw 'File count mismatch'}
        Write-Output "Verified $($seen.Count) files in $($item[1])"
    } finally { $archive.Dispose();$sha.Dispose() }
    $summary+=((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()+'  '+$item[1])
}
$summary | Set-Content -LiteralPath (Join-Path $destinationPath 'Saren-1.0-SHA256.txt') -Encoding Ascii
Write-Output $summary
