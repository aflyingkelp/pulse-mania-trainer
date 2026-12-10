param([Parameter(Mandatory=$true)][string]$Manifest)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
function Pixels([Drawing.Bitmap]$Image){
 $rect=[Drawing.Rectangle]::new(0,0,$Image.Width,$Image.Height)
 $locked=$Image.LockBits($rect,[Drawing.Imaging.ImageLockMode]::ReadOnly,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
 try{$bytes=[byte[]]::new($Image.Width*$Image.Height*4);for($y=0;$y -lt $Image.Height;$y++){[Runtime.InteropServices.Marshal]::Copy([IntPtr]::Add($locked.Scan0,$y*$locked.Stride),$bytes,$y*$Image.Width*4,$Image.Width*4)};return ,$bytes}finally{$Image.UnlockBits($locked)}
}
$manifestFile=[IO.Path]::GetFullPath($Manifest)
$items=[IO.File]::ReadAllText($manifestFile)|ConvertFrom-Json -AsHashtable
foreach($item in $items){
 $inputBytes=[IO.File]::ReadAllBytes($item.input)
 $inputStream=[IO.MemoryStream]::new($inputBytes,$false)
 $original=[Drawing.Bitmap]::FromStream($inputStream)
 $atlas=$null;$decoded=$null;$png=[IO.MemoryStream]::new()
 try{
  $width=$original.Width;$height=$original.Height;$stripHeight=8192
  $strips=[int][Math]::Ceiling($height/[double]$stripHeight)
  $atlasWidth=$width*$strips;$atlasHeight=[Math]::Min($height,$stripHeight)
  if($atlasWidth -gt 8192 -or $atlasWidth*$atlasHeight -gt 16*1048576){throw "Unsupported atlas dimensions for $($item.input)"}
  $source=Pixels $original;$packed=[byte[]]::new($atlasWidth*$atlasHeight*4)
  for($strip=0;$strip -lt $strips;$strip++){for($row=0;$row -lt [Math]::Min($stripHeight,$height-$strip*$stripHeight);$row++){[Buffer]::BlockCopy($source,(($strip*$stripHeight+$row)*$width)*4,$packed,($row*$atlasWidth+$strip*$width)*4,$width*4)}}
  $atlas=[Drawing.Bitmap]::new($atlasWidth,$atlasHeight,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $rect=[Drawing.Rectangle]::new(0,0,$atlasWidth,$atlasHeight)
  $locked=$atlas.LockBits($rect,[Drawing.Imaging.ImageLockMode]::WriteOnly,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
  try{for($row=0;$row -lt $atlasHeight;$row++){[Runtime.InteropServices.Marshal]::Copy($packed,$row*$atlasWidth*4,[IntPtr]::Add($locked.Scan0,$row*$locked.Stride),$atlasWidth*4)}}finally{$atlas.UnlockBits($locked)}
  $atlas.Save($png,[Drawing.Imaging.ImageFormat]::Png)
  $png.Position=0;$decoded=[Drawing.Bitmap]::FromStream($png);$decodedPixels=Pixels $decoded;$restored=[byte[]]::new($source.Length)
  for($strip=0;$strip -lt $strips;$strip++){for($row=0;$row -lt [Math]::Min($stripHeight,$height-$strip*$stripHeight);$row++){[Buffer]::BlockCopy($decodedPixels,($row*$atlasWidth+$strip*$width)*4,$restored,(($strip*$stripHeight+$row)*$width)*4,$width*4)}}
  $hash=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($source)).ToLowerInvariant()
  if($hash -ne [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($restored)).ToLowerInvariant()){throw "Pixel verification failed for $($item.input)"}
  [IO.File]::WriteAllBytes($item.output,$png.ToArray())
  $item.sourceWidth=$width;$item.sourceHeight=$height;$item.stripHeight=$stripHeight;$item.pixelSha256=$hash
 }finally{if($decoded){$decoded.Dispose()};if($atlas){$atlas.Dispose()};$original.Dispose();$inputStream.Dispose();$png.Dispose()}
}
[IO.File]::WriteAllText($manifestFile,($items|ConvertTo-Json -Depth 10 -Compress),[Text.UTF8Encoding]::new($false))
