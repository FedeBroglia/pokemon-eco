# Import only the frames used by the field. Run from the project root.
param([Parameter(Mandatory)][string]$Sheet)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$src = [Drawing.Bitmap]::FromFile((Resolve-Path -LiteralPath $Sheet).Path)
$target = Join-Path $PSScriptRoot '../assets/field'
[void][IO.Directory]::CreateDirectory($target)
function Export-FieldFrames([string]$name, [int]$y, [int[]]$frames, [int]$height=24) {
    # The supplied sheet has a one-pixel gutter and a color key per cell.
    # Match the field renderer's 16x32 foot alignment, or a 16x16 UI tile.
    $stride = if ($height -eq 24) {32} else {16}
    $dst = [Drawing.Bitmap]::new(16*$frames.Count,$stride)
    try {
        for ($n=0; $n -lt $frames.Count; $n++) {
            $x = 9+17*$frames[$n]
            $key = $src.GetPixel($x,$y).ToArgb()
            if ($key -notin @($orange,$green)) {throw "Unexpected key on $name frame $n"}
            for ($j=0; $j -lt $height; $j++) {
                for ($i=0; $i -lt 16; $i++) {
                    $pixel = $src.GetPixel($x+$i,$y+$j)
                    if ($pixel.ToArgb() -ne $key) { $dst.SetPixel(16*$n+$i,$stride-$height+$j,$pixel) }
                }
            }
        }
        $dst.Save((Join-Path $target "$name.png"),[Drawing.Imaging.ImageFormat]::Png)
    } finally { $dst.Dispose() }
}
try {
    if ($src.Width -ne 238 -or $src.Height -ne 2967) { throw 'Expected the 238x2967 FRLG Overworld NPCs sheet.' }
    $orange = [Drawing.Color]::FromArgb(255,127,39).ToArgb()
    $green = $src.GetPixel(26,342).ToArgb()
    # Match the existing trainer order. Right is mirrored in the renderer.
    Export-FieldFrames pewter_camper 825 @(1,4,7,0,2,3,5,6,8)
    Export-FieldFrames pewter_picnicker 850 @(1,4,7,0,2,3,5,6,8)
    Export-FieldFrames fisherman 1184 @(1,4,7,0,2,3,5,6,8)
    Export-FieldFrames chef 1359 @(1,4,7,10)
    Export-FieldFrames caretaker 775 @(1,4,7,10)
    Export-FieldFrames fossil_maniac 242 @(1,4,7,10)
    Export-FieldFrames alert 2667 @(2) 16
    Export-FieldFrames question 2684 @(2) 16
    Export-FieldFrames smile 2684 @(5) 16
    Export-FieldFrames favorite 2701 @(12) 16
    Export-FieldFrames up 2701 @(0) 16
} finally { $src.Dispose() }
