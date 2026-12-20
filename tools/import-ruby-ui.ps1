# Import the supplied Ruby/Sapphire UI tiles with palette index zero transparent.
param([Parameter(Mandatory)][string]$Graphics)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$target = Join-Path $PSScriptRoot '../assets/field'
[void][IO.Directory]::CreateDirectory($target)
function Export-UiTile($source,$name,[int]$width,[int]$height,[int]$top=0) {
    $png = (Resolve-Path -LiteralPath (Join-Path $Graphics "$source.png")).Path
    $src = [Drawing.Bitmap]::FromFile($png)
    try {
        if ($src.Width -ne $width -or $src.Height -lt $top+$height) {throw "Invalid dimensions for $source"}
        $palette = $src.Palette
        $palette.Entries[0] = [Drawing.Color]::Transparent
        $src.Palette = $palette
        $dst = [Drawing.Bitmap]::new($width,$height)
        try {
            for ($y=0;$y -lt $height;$y++) {
                for ($x=0;$x -lt $width;$x++) {
                    $dst.SetPixel($x,$y,$src.GetPixel($x,$top+$y))
                }
            }
            $dst.Save((Join-Path $target "$name.png"),[Drawing.Imaging.ImageFormat]::Png)
        } finally { $dst.Dispose() }
    } finally { $src.Dispose() }
}
Export-UiTile pokenav/icon pokenav 32 32
Export-UiTile misc/bag_male bag 64 64
Export-UiTile contest/heart heart 8 8
Export-UiTile unused/music_notes note 16 16
foreach ($type in 'bug','dark','dragon','electric','fight','fire','flying','ghost','grass','ground','ice','normal','poison','psychic','rock','steel','water') {
    Export-UiTile "types/$type" "type-$type" 32 16
}
foreach ($status in 'slp','psn','par','frz','brn') {
    Export-UiTile "battle_interface/status_$status" "status-$status" 24 8
}
