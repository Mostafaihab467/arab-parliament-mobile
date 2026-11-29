# Re-download Twemoji PNGs used in member_app_prototype.html (same emoji glyphs).
$ErrorActionPreference = 'Stop'
$dir = Join-Path $PSScriptRoot '..\assets\icons'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$base = 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72'
$map = @{
  'nav-calendar.png'    = '1f4c5.png'
  'nav-microphone.png'  = '1f399.png'
  'nav-ballot.png'      = '1f5f3.png'
  'floor-microphone.png'= '1f399.png'
  'floor-scales.png'    = '2696.png'
  'doc-page.png'        = '1f4c4.png'
  'vote-lock.png'       = '1f512.png'
}
foreach ($name in $map.Keys) {
  Invoke-WebRequest -Uri "$base/$($map[$name])" -OutFile (Join-Path $dir $name) -UseBasicParsing
  Write-Host "OK $name"
}