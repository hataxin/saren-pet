#Requires -Version 5.1
param(
  [string]$ElectronZip,
  [switch]$Render,
  [switch]$SkipInstall
)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
function Invoke-SarenStep([string]$Program,[string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program returned $LASTEXITCODE" }
}
try {
    if (-not $SkipInstall) { Invoke-SarenStep npm.cmd @('ci','--prefix','build','--ignore-scripts','--no-audit','--no-fund') }
    if (-not $ElectronZip) {
        $ElectronZip = Join-Path $PSScriptRoot 'build\electron-v45.5.0-win32-x64.zip'
        if (-not (Test-Path -LiteralPath $ElectronZip)) {
            Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/electron/electron/releases/download/v45.5.0/electron-v45.5.0-win32-x64.zip' -OutFile $ElectronZip
        }
    }
    if ((Get-FileHash -LiteralPath $ElectronZip -Algorithm SHA256).Hash -ne '20155C8B8AA5B1F575F3757BDF21490E0BAC2F19A65A26CE9BA99BCF9F2C69BD') { throw 'Please use the unmodified Electron v45.5.0 Windows x64 ZIP.' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zipPath = (Resolve-Path -LiteralPath $ElectronZip).Path
    $archive = [IO.Compression.ZipFile]::OpenRead($zipPath)
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        foreach ($entry in $archive.Entries) {
            if (-not $entry.Name) { continue }
            $target = Join-Path (Join-Path $PSScriptRoot 'pkg') $entry.FullName
            [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
            if (Test-Path -LiteralPath $target) {
                $stream = $entry.Open()
                try { $digest = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','') }
                finally { $stream.Dispose() }
                if ((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -eq $digest) { continue }
            }
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$target,$true)
        }
    } finally { $archive.Dispose(); $sha.Dispose() }
    if ($Render) {
        Invoke-SarenStep node @('pure/build/fit.mjs')
        Invoke-SarenStep node @('pure/build/bake.mjs','eco','balanced','hd')
    }
    Invoke-SarenStep node @('pure/build/catalog.mjs')
    Invoke-SarenStep node @('pure/build/icon.mjs')
    Invoke-SarenStep node @('--test','pure/build/properties.test.cjs','pure/build/rig.test.mjs')
    if ($Render) { Invoke-SarenStep node @('pure/build/verify.mjs') }
    $compiler = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    if (-not (Test-Path -LiteralPath $compiler)) { $compiler = Join-Path $env:windir 'Microsoft.NET\Framework\v4.0.30319\csc.exe' }
    Invoke-SarenStep $compiler @('/nologo','/target:winexe','/optimize+','/codepage:65001','/win32icon:pure\app\icons\saren.ico','/r:System.Web.Extensions.dll','/out:pkg\SarenLink.exe','src\SarenLink.cs')
    Invoke-SarenStep node @('pure/build/pack.mjs','release/Saren-1.0')
    Write-Output 'Built release\Saren-1.0'
} finally { Pop-Location }
