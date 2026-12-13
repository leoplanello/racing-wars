# Monta o teaser a partir dos quadros gravados com tools/capture (so desenvolvimento).
# Uso: pwsh tools/capture/edit.ps1 [-Variant 16x9|9x16]
#   16x9 le local-assets/teaser/<tomada>/   e gera public/host/teaser/teaser-16x9.{mp4,webm} + poster-16x9.jpg
#   9x16 le local-assets/teaser/<tomada>-v/ e gera public/host/teaser/teaser-9x16.{mp4,webm} + poster-9x16.jpg
param([ValidateSet('16x9', '9x16')][string]$Variant = '16x9')
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot/../.."
$src = Join-Path $root 'local-assets/teaser'
$out = Join-Path $root 'public/host/teaser'
$tmp = Join-Path $src '_build'
New-Item -ItemType Directory -Force $out, $tmp | Out-Null
$ff = if (Get-Command ffmpeg -ErrorAction SilentlyContinue) { 'ffmpeg' } else { 'C:\ffmpeg\bin\ffmpeg.exe' }

$vert = $Variant -eq '9x16'
$W, $H = if ($vert) { 720, 1280 } else { 1280, 720 }
$suffix = if ($vert) { '-v' } else { '' }
$FPS = 60
$X = 0.3 # duracao de cada transicao (s)

# Roteiro: tomada, primeiro quadro, quantos quadros (a 60 fps). O letreiro (text) vira uma deixa do teaser.vtt sobre a tomada:
# a pagina mostra o texto em HTML (o video fica escurecido e cortado pelo object-fit, o texto nao).
$shots = @(
  @{ dir = 'mtn-open';     from = 0;  n = 168 }
  @{ dir = 'mtn-beach';    from = 0;  n = 104; text = 'Até 15 jogadores' }
  @{ dir = 'test-ducks';   from = 20; n = 140 }
  @{ dir = 'test-ice';     from = 92; n = 108; text = 'O celular é o volante' }
  @{ dir = 'mtn-missile';  from = 24; n = 180 }
  @{ dir = 'mtn-push';     from = 0;  n = 192; text = 'Tire o rival da pista' }
  @{ dir = 'farm-jump';    from = 40; n = 132 }
  @{ dir = 'test-whomp';   from = 16; n = 144 }
  @{ dir = 'mtn-crash';    from = 12; n = 212 }
  @{ dir = 'ice-jump';     from = 16; n = 168 }
  @{ dir = 'test-boom';    from = 52; n = 104; text = 'Escaneie o QR e corra' }
  @{ dir = 'test-barrage'; from = 36; n = 138 }
)
$poster = 'test-boom'; $posterAt = 1.2 # quadro do poster: segundos dentro dessa tomada
$endLen = 1.8 # cartela final com o logo

$font = 'C\:/Windows/Fonts/trebucbi.ttf'
$fs = [int]($W * ($(if ($vert) { 0.064 } else { 0.05 })))
$ffin = @('-y', '-v', 'warning', '-nostats')
$fc = New-Object System.Collections.Generic.List[string]
$i = 0
foreach ($s in $shots) {
  $ffin += @('-framerate', $FPS, '-start_number', $s.from, '-i', (Join-Path $src "$($s.dir)$suffix/%05d.png"))
  $fc.Add("[$i]trim=end_frame=$($s.n),setpts=PTS-STARTPTS,scale=${W}:${H}:flags=lanczos,format=yuv420p,setsar=1[v$i]")
  $i++
}
# cartela final: fundo escuro, logo e "Jogue agora"
$ffin += @('-loop', '1', '-framerate', $FPS, '-t', $endLen, '-i', (Join-Path $root 'public/host/logo.png'))
$logoW = [int]([Math]::Min($W, $H) * 0.36)
$fc.Add("color=c=0x0b0e16:s=${W}x${H}:r=${FPS}:d=$endLen[bg];[$i]scale=${logoW}:-1[lg];[bg][lg]overlay=(W-w)/2:(H-h)/2-H*0.06:shortest=1," +
  "drawtext=fontfile='$font':text='JOGUE AGORA':fontsize=$([int]($fs*0.9)):fontcolor=0xffd60a:borderw=5:bordercolor=0x0a1a44:x=(w-text_w)/2:y=h/2+$([int]($logoW*0.62))," +
  "format=yuv420p,setsar=1[v$i]")
$nEnd = $i

# encadeia com xfade e calcula onde cada tomada comeca no video final
$t = 0.0; $starts = @(); $prev = 'v0'
for ($k = 0; $k -le $nEnd; $k++) {
  $len = if ($k -eq $nEnd) { $endLen } else { $shots[$k].n / $FPS }
  $starts += $t
  if ($k -gt 0) {
    $off = [Math]::Round($t, 3)
    $fc.Add("[$prev][v$k]xfade=transition=fade:duration=${X}:offset=$off[x$k]")
    $prev = "x$k"
  }
  $t += $len - $X
}
$total = $t + $X

# letreiros: deixas WebVTT (entram 0,3 s depois do inicio da tomada e ficam pelo menos 2,2 s)
$fmt = { param($x) ([TimeSpan]::FromSeconds($x)).ToString('hh\:mm\:ss\.fff') }
$vtt = @('WEBVTT', '')
for ($k = 0; $k -lt $shots.Count; $k++) {
  if (-not $shots[$k].text) { continue }
  $a = $starts[$k] + 0.3; $b = [Math]::Max($starts[$k] + $shots[$k].n / $FPS - 0.2, $a + 2.2)
  $vtt += @("$(& $fmt $a) --> $(& $fmt $b)", $shots[$k].text, '')
}
[IO.File]::WriteAllText((Join-Path $out 'teaser.vtt'), ($vtt -join "`n"), (New-Object Text.UTF8Encoding $false))
$fade = "fade=t=in:st=0:d=0.4,fade=t=out:st=$([Math]::Round($total-0.4,2)):d=0.4"
$fc.Add("[$prev]$fade[outv]")

$script = Join-Path $tmp "filter-$Variant.txt"
[IO.File]::WriteAllText($script, ($fc -join ";`n"), (New-Object Text.UTF8Encoding $false))
$master = Join-Path $tmp "master-$Variant.mp4"
& $ff @ffin -filter_complex_script $script -map '[outv]' -r $FPS -c:v libx264 -crf 12 -preset slow -pix_fmt yuv420p $master
if ($LASTEXITCODE) { throw 'falhou a montagem' }

# versoes para a pagina: sem audio, ate ~3 MB cada
$mp4 = Join-Path $out "teaser-$Variant.mp4"; $webm = Join-Path $out "teaser-$Variant.webm"; $jpg = Join-Path $out "poster-$Variant.jpg"
& $ff -y -v error -i $master -an -c:v libx264 -preset veryslow -crf 30 -maxrate 850k -bufsize 1700k -profile:v high -pix_fmt yuv420p -movflags +faststart $mp4
& $ff -y -v error -i $master -an -c:v libvpx-vp9 -b:v 850k -crf 38 -row-mt 1 -deadline good -cpu-used 2 -pass 1 -f null NUL
& $ff -y -v error -i $master -an -c:v libvpx-vp9 -b:v 850k -crf 38 -row-mt 1 -deadline good -cpu-used 2 -pass 2 $webm
Remove-Item -ErrorAction SilentlyContinue ffmpeg2pass-0.log
& $ff -y -v error -ss ([Math]::Round($starts[[array]::IndexOf(@($shots.dir), $poster)] + $posterAt, 2)) -i $master -frames:v 1 -q:v 4 $jpg
"{0}: {1:N1} s" -f $Variant, $total
Get-ChildItem $mp4, $webm, $jpg | ForEach-Object { '{0,-22} {1,8:N0} KB' -f $_.Name, ($_.Length / 1KB) }
