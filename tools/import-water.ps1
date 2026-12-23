# Pack the supplied primary tileset's open water and two current strips.
param([Parameter(Mandatory)][string]$Source)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$rows = @(0,72,104)
$out = [Drawing.Bitmap]::new(128,48)
try {
    foreach ($i in 0..7) {
        $src = [Drawing.Bitmap]::FromFile((Join-Path $Source "$i.png"))
        try {
            for ($r=0; $r -lt $rows.Count; $r++) {
                foreach ($y in 0..15) {
                    foreach ($x in 0..15) {
                        $out.SetPixel(16*$i+$x,16*$r+$y,$src.GetPixel($x,$rows[$r]+$y))
                    }
                }
            }
        } finally { $src.Dispose() }
    }
    $out.Save((Join-Path $PSScriptRoot '../assets/field/water-frames.png'),[Drawing.Imaging.ImageFormat]::Png)
} finally { $out.Dispose() }
