param([string]$Binary = 'bloodforge.exe')
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path $PSScriptRoot)
try {
    $version = [regex]::Match((Get-Content package.blood -Raw), 'version: "(\d+\.\d+\.\d+)"').Groups[1].Value
    if (!$version) { throw 'Missing version in package.blood' }
    $sdk = Split-Path (Split-Path (Get-Command blood.exe).Source)
    $dist = New-Item -ItemType Directory -Force -Path dist
    $name = "bloodforge-v$version-windows-x64.zip"
    $zip = Join-Path $dist.FullName $name
    $stage = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid().ToString()))
    try {
        Copy-Item -LiteralPath $Binary -Destination "$stage/bloodforge.exe"
        Copy-Item -LiteralPath README.md,LICENSE,CHANGELOG.md,CONTRIBUTING.md -Destination $stage.FullName
        $examples = New-Item -ItemType Directory "$stage/examples"
        Copy-Item -LiteralPath examples/health.json,examples/stages.json,examples/health.baseline.json -Destination $examples.FullName
        $docs = New-Item -ItemType Directory "$stage/docs"
        Copy-Item -LiteralPath docs/dashboard.png,docs/benchmarks.md,docs/comparison.csv -Destination $docs.FullName
        $notices = New-Item -ItemType Directory "$stage/licenses/blood" -Force
        foreach ($file in 'LICENSE','THIRD-PARTY-NOTICES.md','UNICODE-LICENSE.txt') {
            Copy-Item -LiteralPath (Join-Path $sdk $file) -Destination $notices.FullName
        }
        Compress-Archive -Path "$stage/*" -DestinationPath $zip -Force
        $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash.ToLowerInvariant()
        "$hash  $name" | Set-Content "$zip.sha256" -Encoding ascii
        Write-Output "$hash  $name"
    } finally {
        # Only remove this invocation's staging directory.
        $expected = [IO.Path]::GetFullPath((Join-Path $env:TEMP $stage.Name))
        if ($stage.FullName -eq $expected -and $stage.Name -match '^[a-f0-9-]{36}$') {
            Remove-Item -LiteralPath $stage.FullName -Recurse -Force
        }
    }
} finally {
    Pop-Location
}
