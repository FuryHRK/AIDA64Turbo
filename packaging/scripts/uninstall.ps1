# Orbit Dashboard - desinstallation
$ErrorActionPreference = 'SilentlyContinue'
$dest = Join-Path $env:LOCALAPPDATA 'Programs\Orbit Dashboard'

Get-Process -Name 'Orbit Dashboard' | Stop-Process -Force
Start-Sleep -Milliseconds 800

# Lancement automatique (cle Run de l'utilisateur)
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$approved = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run'
foreach ($k in @($run, $approved)) {
  $item = Get-ItemProperty -Path $k
  if ($item) {
    $item.PSObject.Properties | Where-Object { $_.Name -like '*Orbit Dashboard*' -or $_.Name -like '*orbit-dashboard*' -or $_.Name -like '*fr.orbit.dashboard*' } |
      ForEach-Object { Remove-ItemProperty -Path $k -Name $_.Name }
  }
}

Remove-Item (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Orbit Dashboard.lnk') -Force
Remove-Item $dest -Recurse -Force

$answer = Read-Host '  Supprimer aussi la configuration (config.json) ? (o/N)'
if ($answer -match '^[oOyY]') { Remove-Item (Join-Path $env:APPDATA 'Orbit Dashboard') -Recurse -Force }

Write-Host '  Orbit Dashboard a ete desinstalle.' -ForegroundColor Green
