param(
    [Parameter(Mandatory = $true)]
    [string] $SkinArchive,
    [string] $BundlePath = (Join-Path $PSScriptRoot '../web/default-skin.json')
)

# Preserve the original skin's RGBA pixels without requiring browser support
# for TIFF files or textures taller than 8192 pixels. Each consecutive vertical
# strip is stored beside the previous one; source dimensions remain in metadata.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Read-BitmapPixels([System.Drawing.Bitmap] $Bitmap) {
    $rectangle = [System.Drawing.Rectangle]::new(0, 0, $Bitmap.Width, $Bitmap.Height)
    $locked = $Bitmap.LockBits($rectangle, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try {
        $pixels = [byte[]]::new($Bitmap.Width * $Bitmap.Height * 4)
        for ($row = 0; $row -lt $Bitmap.Height; $row++) {
            [Runtime.InteropServices.Marshal]::Copy([IntPtr]::Add($locked.Scan0, $row * $locked.Stride), $pixels, $row * $Bitmap.Width * 4, $Bitmap.Width * 4)
        }
        return ,$pixels
    }
    finally { $Bitmap.UnlockBits($locked) }
}

function Get-PixelHash([byte[]] $Pixels) {
    $hasher = [Security.Cryptography.SHA256]::Create()
    try { return [Convert]::ToHexString($hasher.ComputeHash($Pixels)).ToLowerInvariant() }
    finally { $hasher.Dispose() }
}

$bundleFile = [IO.Path]::GetFullPath($BundlePath)
$bundle = [IO.File]::ReadAllText($bundleFile) | ConvertFrom-Json -AsHashtable
$archive = [IO.Compression.ZipFile]::OpenRead([IO.Path]::GetFullPath($SkinArchive))
$report = @()
try {
    foreach ($assetPath in @('4k/holdbody.png', '7k/lntail7g.png')) {
        $entry = $archive.Entries | Where-Object { $_.FullName.Replace('\', '/').ToLowerInvariant() -eq $assetPath } | Select-Object -First 1
        if (-not $entry) { throw "Original skin is missing $assetPath" }
        $sourceStream = [IO.MemoryStream]::new()
        $entryStream = $entry.Open()
        try { $entryStream.CopyTo($sourceStream) }
        finally { $entryStream.Dispose() }
        $sourceStream.Position = 0
        $original = [Drawing.Bitmap]::FromStream($sourceStream)
        $atlas = $null
        $pngStream = [IO.MemoryStream]::new()
        $decoded = $null
        try {
            $nativeWidth = $original.Width
            $nativeHeight = $original.Height
            $stripHeight = 8192
            $strips = [int][Math]::Ceiling($nativeHeight / [double]$stripHeight)
            $atlasWidth = $nativeWidth * $strips
            $atlasHeight = [Math]::Min($stripHeight, $nativeHeight)
            if ($atlasWidth -gt 8192) { throw "Strip atlas is too wide for $assetPath" }
            $sourcePixels = Read-BitmapPixels $original
            $atlasPixels = [byte[]]::new($atlasWidth * $atlasHeight * 4)
            for ($strip = 0; $strip -lt $strips; $strip++) {
                $rows = [Math]::Min($stripHeight, $nativeHeight - $strip * $stripHeight)
                for ($row = 0; $row -lt $rows; $row++) {
                    $sourceOffset = (($strip * $stripHeight + $row) * $nativeWidth) * 4
                    $destinationOffset = ($row * $atlasWidth + $strip * $nativeWidth) * 4
                    [Buffer]::BlockCopy($sourcePixels, $sourceOffset, $atlasPixels, $destinationOffset, $nativeWidth * 4)
                }
            }
            $atlas = [Drawing.Bitmap]::new($atlasWidth, $atlasHeight, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
            $rectangle = [Drawing.Rectangle]::new(0, 0, $atlasWidth, $atlasHeight)
            $locked = $atlas.LockBits($rectangle, [Drawing.Imaging.ImageLockMode]::WriteOnly, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
            try {
                for ($row = 0; $row -lt $atlasHeight; $row++) {
                    [Runtime.InteropServices.Marshal]::Copy($atlasPixels, $row * $atlasWidth * 4, [IntPtr]::Add($locked.Scan0, $row * $locked.Stride), $atlasWidth * 4)
                }
            }
            finally { $atlas.UnlockBits($locked) }
            $atlas.Save($pngStream, [Drawing.Imaging.ImageFormat]::Png)
            $pngBytes = $pngStream.ToArray()
            $pngStream.Position = 0
            $decoded = [Drawing.Bitmap]::FromStream($pngStream)
            $decodedPixels = Read-BitmapPixels $decoded
            $reconstructedPixels = [byte[]]::new($sourcePixels.Length)
            for ($strip = 0; $strip -lt $strips; $strip++) {
                $rows = [Math]::Min($stripHeight, $nativeHeight - $strip * $stripHeight)
                for ($row = 0; $row -lt $rows; $row++) {
                    $sourceOffset = ($row * $atlasWidth + $strip * $nativeWidth) * 4
                    $destinationOffset = (($strip * $stripHeight + $row) * $nativeWidth) * 4
                    [Buffer]::BlockCopy($decodedPixels, $sourceOffset, $reconstructedPixels, $destinationOffset, $nativeWidth * 4)
                }
            }
            $originalHash = Get-PixelHash $sourcePixels
            $restoredHash = Get-PixelHash $reconstructedPixels
            if ($originalHash -ne $restoredHash) { throw "PNG round-trip changed original pixels for $assetPath" }
            $asset = $bundle.files[$assetPath]
            if (-not $asset) { throw "Bundled skin is missing $assetPath" }
            $asset.data = [Convert]::ToBase64String($pngBytes)
            $asset.size = $pngBytes.Length
            $asset.sourceWidth = $nativeWidth
            $asset.sourceHeight = $nativeHeight
            $asset.stripHeight = $stripHeight
            $report += [ordered]@{ path = $assetPath; sourceWidth = $nativeWidth; sourceHeight = $nativeHeight; atlasWidth = $atlasWidth; atlasHeight = $atlasHeight; decodedBytes = $atlasPixels.Length; pngBytes = $pngBytes.Length; originalPixelSha256 = $originalHash; reconstructedPixelSha256 = $restoredHash }
        }
        finally {
            if ($decoded) { $decoded.Dispose() }
            if ($atlas) { $atlas.Dispose() }
            $original.Dispose()
            $pngStream.Dispose()
            $sourceStream.Dispose()
        }
    }
}
finally { $archive.Dispose() }

[IO.File]::WriteAllText($bundleFile, ($bundle | ConvertTo-Json -Depth 100 -Compress) + "`n", [Text.UTF8Encoding]::new($false))
$report | ConvertTo-Json -Depth 5
