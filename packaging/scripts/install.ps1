# Orbit Dashboard - installation (utilisateur courant, sans droits administrateur)
$ErrorActionPreference = 'Stop'
$src  = Join-Path (Split-Path -Parent $PSScriptRoot) 'app'
$dest = Join-Path $env:LOCALAPPDATA 'Programs\Orbit Dashboard'
$exe  = Join-Path $dest 'Orbit Dashboard.exe'

Write-Host ''
Write-Host '  ORBIT DASHBOARD - installation' -ForegroundColor Cyan
Write-Host ''

if (-not (Test-Path (Join-Path $src 'Orbit Dashboard.exe'))) { throw "Dossier 'app' introuvable a cote de Installer.cmd" }

# Ferme une instance deja lancee (mise a jour)
Get-Process -Name 'Orbit Dashboard' -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 800

Write-Host "  Copie vers $dest ..."
if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
New-Item -ItemType Directory -Path $dest -Force | Out-Null
Copy-Item -Path (Join-Path $src '*') -Destination $dest -Recurse -Force

# Raccourci menu Demarrer
$startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Orbit Dashboard.lnk'
$shell = New-Object -ComObject WScript.Shell
$lnk = $shell.CreateShortcut($startMenu)
$lnk.TargetPath = $exe
$lnk.WorkingDirectory = $dest
$lnk.Description = 'Dashboard capteurs pour ecran de boitier'
$lnk.Save()
Write-Host '  Raccourci ajoute au menu Demarrer.'

# Lancement : au premier demarrage l'app s'inscrit au lancement automatique de Windows
Start-Process -FilePath $exe -WorkingDirectory $dest
Write-Host ''
Write-Host '  Termine ! Le dashboard s''ouvre sur l''ecran 1920x480.' -ForegroundColor Green
Write-Host '  Reglages : icone Orbit dans la zone de notification (pres de l''horloge).'
Write-Host ''
