# Build and byte-check the independent preview. No files outside this directory are referenced.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$names = @('index.html','双击预览.html','试讲使用.txt','actors.js','cover.js','eye.js','folder.js','player.js','shots.js','screen.css','preview.mp4','evidence/cover-1920.png','evidence/goals-1920.png')
$names += Get-ChildItem -LiteralPath (Join-Path $root 'assets') -Recurse -File | ForEach-Object { $_.FullName.Substring($root.Length+1).Replace('\','/') }
$path = Join-Path $root 'AG06-opening.zip'
$stream = [System.IO.File]::Open($path,[System.IO.FileMode]::Create)
$zip = [System.IO.Compression.ZipArchive]::new($stream,[System.IO.Compression.ZipArchiveMode]::Create,$false,[System.Text.Encoding]::UTF8)
try {
  foreach ($name in $names) {
    $src = Join-Path $root $name
    [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$src,$name,[System.IO.Compression.CompressionLevel]::Fastest)
  }
} finally { $zip.Dispose(); $stream.Dispose() }
$zip = [System.IO.Compression.ZipFile]::OpenRead($path)
try {
  if ($zip.Entries.Count -ne $names.Count) { throw 'Missing files' }
  foreach ($name in $names) {
    $stream = $zip.GetEntry($name).Open()
    try {
      $got = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash
      $want = (Get-FileHash -LiteralPath (Join-Path $root $name) -Algorithm SHA256).Hash
      if ($got -ne $want) { throw $name }
    } finally { $stream.Dispose() }
  }
  Write-Output "Verified $($zip.Entries.Count) files"
} finally { $zip.Dispose() }
Get-FileHash -LiteralPath $path -Algorithm SHA256 | Select-Object -ExpandProperty Hash
