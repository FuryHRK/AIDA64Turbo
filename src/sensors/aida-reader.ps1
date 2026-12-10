# Orbit Dashboard - lecteur AIDA64
# Lit les capteurs AIDA64 une fois par intervalle et ecrit une ligne par lecture sur stdout :
#   SHM <xml>   -> memoire partagee "AIDA64_SensorValues" (methode recommandee)
#   REG <xml>   -> registre HKCU\Software\FinalWire\AIDA64\SensorValues (repli)
#   NONE        -> aucune source AIDA64 disponible
# Le script s'arrete tout seul si le processus parent (le dashboard) disparait.
param(
  [int]$IntervalMs = 1000,
  [int]$ParentPid = 0
)

$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Core

$names = @('Global\AIDA64_SensorValues', 'AIDA64_SensorValues')
$regPath = 'HKCU:\Software\FinalWire\AIDA64\SensorValues'
$ansi = [System.Text.Encoding]::Default

function Read-Shm {
  foreach ($n in $names) {
    $mmf = $null; $acc = $null
    try {
      $mmf = [System.IO.MemoryMappedFiles.MemoryMappedFile]::OpenExisting($n, [System.IO.MemoryMappedFiles.MemoryMappedFileRights]::Read)
      $acc = $mmf.CreateViewAccessor(0, 0, [System.IO.MemoryMappedFiles.MemoryMappedFileAccess]::Read)
      $len = [int][Math]::Min($acc.Capacity, 1048576)
      $bytes = New-Object byte[] $len
      [void]$acc.ReadArray(0, $bytes, 0, $len)
      $end = [Array]::IndexOf($bytes, [byte]0)
      if ($end -lt 0) { $end = $len }
      if ($end -gt 0) { return $ansi.GetString($bytes, 0, $end) }
    } catch {
    } finally {
      if ($acc) { $acc.Dispose() }
      if ($mmf) { $mmf.Dispose() }
    }
  }
  return $null
}

function Esc([string]$s) { return [System.Security.SecurityElement]::Escape($s) }

function Read-Reg {
  $key = Get-Item -Path $regPath -ErrorAction SilentlyContinue
  if (-not $key) { return $null }
  $sb = New-Object System.Text.StringBuilder
  foreach ($name in $key.GetValueNames()) {
    if ($name -like 'Value.*') {
      $id = $name.Substring(6)
      $label = $key.GetValue('Label.' + $id)
      $value = $key.GetValue($name)
      [void]$sb.Append('<sys><id>' + (Esc $id) + '</id><label>' + (Esc $label) + '</label><value>' + (Esc $value) + '</value></sys>')
    }
  }
  if ($sb.Length -eq 0) { return $null }
  return $sb.ToString()
}

while ($true) {
  if ($ParentPid -gt 0 -and -not (Get-Process -Id $ParentPid -ErrorAction SilentlyContinue)) { exit 0 }

  $line = 'NONE'
  $xml = Read-Shm
  if ($xml) { $line = 'SHM ' + $xml }
  else {
    $xml = Read-Reg
    if ($xml) { $line = 'REG ' + $xml }
  }

  [Console]::Out.WriteLine(($line -replace "[`r`n]", ' '))
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds $IntervalMs
}
