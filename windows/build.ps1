param([string]$Output = "bloodforge.exe")
$ErrorActionPreference = "Stop"
Push-Location (Split-Path $PSScriptRoot)
try {
    $exe = [IO.Path]::GetFullPath((Join-Path $PWD "bloodforge-$([guid]::NewGuid()).exe"))
    blood build --release -o $exe
    if ($LASTEXITCODE) { throw "Blood build failed" }

    # Blood 0.0.23 has no icon flag. Preserve its manifest and version resources.
    if (-not ('BloodforgeResources' -as [type])) {
        Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class BloodforgeResources {
    [DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern IntPtr BeginUpdateResource(string path, bool deleteExisting);
    [DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern bool UpdateResource(IntPtr h, IntPtr type, IntPtr id, ushort lang, byte[] data, uint size);
    [DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern bool EndUpdateResource(IntPtr h, bool discard);
}
'@
    }
    $ico = [IO.File]::ReadAllBytes("$PSScriptRoot/bloodforge.ico")
    $count = [BitConverter]::ToUInt16($ico, 4)
    $group = New-Object IO.MemoryStream
    $group.Write($ico, 0, 6)
    $handle = [BloodforgeResources]::BeginUpdateResource($exe, $false)
    if ($handle -eq [IntPtr]::Zero) { throw "Cannot open executable resources" }
    $discard = $true
    try {
        for ($i = 0; $i -lt $count; $i++) {
            # RT_GROUP_ICON replaces each ICO file offset with an RT_ICON resource ID.
            $entry = 6 + 16 * $i
            $size = [BitConverter]::ToUInt32($ico, $entry + 8)
            $offset = [BitConverter]::ToUInt32($ico, $entry + 12)
            $group.Write($ico, $entry, 12)
            $group.Write([BitConverter]::GetBytes([uint16]($i + 1)), 0, 2)
            $png = $ico[$offset..($offset + $size - 1)]
            if (![BloodforgeResources]::UpdateResource($handle, 3, ($i + 1), 0, $png, $size)) {
                throw "Cannot embed icon image $i"
            }
        }
        if (![BloodforgeResources]::UpdateResource($handle, 14, 1, 0, $group.ToArray(), $group.Length)) {
            throw "Cannot embed icon group"
        }
        $discard = $false
    } finally {
        $group.Dispose()
        if (![BloodforgeResources]::EndUpdateResource($handle, $discard)) { throw "Cannot finalize resources" }
    }
    Copy-Item -LiteralPath $exe -Destination $Output -Force
} finally {
    if ($exe -and (Test-Path -LiteralPath $exe)) { Remove-Item -LiteralPath $exe }
    Pop-Location
}
