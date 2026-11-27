<#
  Regenerates the favicon set in assets/img/favicons from two SVGs:
    - assets/img/favicons/favicon.svg  (simplified shield + JF, for small browser icons)
    - assets/img/avatar.svg            (full logo, for phone home-screen / app icons)
  Uses headless Microsoft Edge or Chrome to render the SVGs; no other tools needed.
  Run from the repo root:  powershell -File tools\make-favicons.ps1
#>
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'assets\img\favicons'
$small = Join-Path $out 'favicon.svg'
$full = Join-Path $root 'assets\img\avatar.svg'

$browser = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'Microsoft Edge or Google Chrome is required.' }

$work = Join-Path ([IO.Path]::GetTempPath()) ('favicons-' + [guid]::NewGuid())
New-Item -ItemType Directory $work | Out-Null

function Render-Png([string]$svg, [int]$size, [string]$dest) {
  $html = Join-Path $work "r$size.html"
  $uri = ([Uri]$svg).AbsoluteUri
  "<!doctype html><html><body style='margin:0;background:transparent'><img src='$uri' style='display:block;width:${size}px;height:${size}px'></body></html>" |
    Set-Content $html -Encoding utf8
  $shot = Join-Path $work "shot$size.png"
  $profileDir = Join-Path $work 'profile'
  $ErrorActionPreference = 'Continue'   # the browser writes progress to stderr
  & $browser --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files `
    "--user-data-dir=$profileDir" --default-background-color=00000000 `
    "--window-size=$size,$size" "--screenshot=$shot" ([Uri]$html).AbsoluteUri 2>$null | Out-Null
  for ($i = 0; $i -lt 50 -and -not (Test-Path $shot); $i++) { Start-Sleep -Milliseconds 200 }
  if (-not (Test-Path $shot)) { throw "Rendering $size px failed." }
  Copy-Item $shot $dest -Force
}

# browser-tab icons from the simplified SVG
Render-Png $small 96 (Join-Path $out 'favicon-96x96.png')
$icoSizes = 16, 32, 48
foreach ($s in $icoSizes) { Render-Png $small $s (Join-Path $work "ico$s.png") }

# phone / app icons from the full logo
Render-Png $full 180 (Join-Path $out 'apple-touch-icon.png')
Render-Png $full 192 (Join-Path $out 'web-app-manifest-192x192.png')
Render-Png $full 512 (Join-Path $out 'web-app-manifest-512x512.png')

# favicon.ico holding 16, 32 and 48 px PNG images
$images = $icoSizes | ForEach-Object { , [IO.File]::ReadAllBytes((Join-Path $work "ico$_.png")) }
$ms = New-Object IO.MemoryStream
$bw = New-Object IO.BinaryWriter $ms
$bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]$icoSizes.Count)
$offset = 6 + 16 * $icoSizes.Count
for ($i = 0; $i -lt $icoSizes.Count; $i++) {
  $s = $icoSizes[$i]; $len = $images[$i].Length
  $bw.Write([byte]$s); $bw.Write([byte]$s); $bw.Write([byte]0); $bw.Write([byte]0)
  $bw.Write([uint16]1); $bw.Write([uint16]32); $bw.Write([uint32]$len); $bw.Write([uint32]$offset)
  $offset += $len
}
foreach ($img in $images) { $bw.Write($img) }
$bw.Flush()
[IO.File]::WriteAllBytes((Join-Path $out 'favicon.ico'), $ms.ToArray())

Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
Get-ChildItem $out | Select-Object Name, Length
