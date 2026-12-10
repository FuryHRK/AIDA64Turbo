# Orbit Dashboard - desinstallation
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  exit
}

$ErrorActionPreference = 'SilentlyContinue'
$dest = Join-Path $env:LOCALAPPDATA 'Programs\Orbit Dashboard'

Get-Process -Name 'Orbit Dashboard', 'OrbitSensors' | Stop-Process -Force
Start-Sleep -Milliseconds 800

Unregister-ScheduledTask -TaskName 'Orbit Dashboard' -Confirm:$false

$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
(Get-ItemProperty -Path $run).PSObject.Properties |
  Where-Object { $_.Name -like '*fr.orbit.dashboard*' -or $_.Name -like '*Orbit Dashboard*' } |
  ForEach-Object { Remove-ItemProperty -Path $run -Name $_.Name }

Remove-Item (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Orbit Dashboard.lnk') -Force
Remove-Item $dest -Recurse -Force
Write-Host '  Orbit Dashboard a ete desinstalle.' -ForegroundColor Green

$a = Read-Host '  Supprimer aussi la configuration (config.json) ? (o/N)'
if ($a -match '^[oOyY]') { Remove-Item (Join-Path $env:APPDATA 'Orbit Dashboard') -Recurse -Force }

$pawnKey = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\PawnIO'
if (Test-Path $pawnKey) {
  $a = Read-Host '  Desinstaller aussi le pilote PawnIO ? (inutile si FanControl ou LibreHardwareMonitor l''utilisent) (o/N)'
  if ($a -match '^[oOyY]') {
    $loc = (Get-ItemProperty $pawnKey).InstallLocation
    $un = Join-Path $loc 'uninstall.exe'
    if (Test-Path $un) { Start-Process $un -ArgumentList '-uninstall', '-silent' -Wait; Write-Host '  PawnIO desinstalle.' }
  }
}
Read-Host '  Appuyez sur Entree pour fermer'
