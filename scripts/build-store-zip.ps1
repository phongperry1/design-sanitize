Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$RootDir = Split-Path -Parent $PSScriptRoot
$ExtDir = Join-Path $RootDir "extension"
$DistDir = Join-Path $RootDir "dist"

$ManifestPath = Join-Path $ExtDir "manifest.json"
if (-not (Test-Path $ManifestPath)) {
  Write-Error "Khong tim thay manifest.json tai: $ManifestPath"
  exit 1
}

$Manifest = Get-Content $ManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
$Version = $Manifest.version
$ZipName = "designsanitize-v$Version.zip"
$ZipPath = Join-Path $DistDir $ZipName

# Kiem tra gioi han ky tu Chrome Web Store
if ($Manifest.name.Length -gt 75) {
  Write-Error "manifest.name vuot qua 75 ky tu ($($Manifest.name.Length))"
  exit 1
}
if ($Manifest.description.Length -gt 132) {
  Write-Error "manifest.description vuot qua 132 ky tu ($($Manifest.description.Length))"
  exit 1
}

New-Item -ItemType Directory -Force -Path $DistDir | Out-Null
if (Test-Path $ZipPath) {
  Remove-Item $ZipPath -Force
}

$ExcludedNames = @(".DS_Store", "Thumbs.db", "desktop.ini")
$ExcludedExts = @(".log", ".bak", ".tmp", ".map")

$ZipStream = [System.IO.File]::Open($ZipPath, [System.IO.FileMode]::Create)
$Archive = New-Object System.IO.Compression.ZipArchive($ZipStream, [System.IO.Compression.ZipArchiveMode]::Create)

try {
  $Files = Get-ChildItem -Path $ExtDir -Recurse -File | Sort-Object FullName
  foreach ($File in $Files) {
    if ($ExcludedNames -contains $File.Name) { continue }
    if ($ExcludedExts -contains $File.Extension.ToLower()) { continue }
    if ($File.Name -match "\.(test|spec)\.js$") { continue }

    # Dung dau '/' de dam bao tuong thich 100% voi Chrome Web Store
    $RelativePath = $File.FullName.Substring($ExtDir.Length + 1).Replace("\", "/")
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
      $Archive,
      $File.FullName,
      $RelativePath,
      [System.IO.Compression.CompressionLevel]::Optimal
    ) | Out-Null
  }
} finally {
  $Archive.Dispose()
  $ZipStream.Dispose()
}

$ZipInfo = Get-Item $ZipPath
Write-Host "Da dong goi thanh cong: $ZipPath ($([math]::Round($ZipInfo.Length / 1KB, 1)) KB)" -ForegroundColor Green
