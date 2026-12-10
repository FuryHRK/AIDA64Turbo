# Orbit Dashboard - installation
# - copie l'application dans %LOCALAPPDATA%\Programs\Orbit Dashboard
# - installe le pilote PawnIO (gratuit, signe) pour les temperatures CPU
# - cree la tache planifiee "Orbit Dashboard" : lancement a l'ouverture de session
#   avec les droits administrateur, sans invite UAC
# - ajoute un raccourci au menu Demarrer

# Relance en administrateur si besoin (une seule invite UAC, maintenant).
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  exit
}

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$src  = Join-Path $root 'app'
$dest = Join-Path $env:LOCALAPPDATA 'Programs\Orbit Dashboard'
$exe  = Join-Path $dest 'Orbit Dashboard.exe'
$task = 'Orbit Dashboard'

function Step($t) { Write-Host "  > $t" -ForegroundColor Cyan }
function Ok($t)   { Write-Host "    $t" -ForegroundColor Green }
function Warn($t) { Write-Host "    $t" -ForegroundColor Yellow }

try {
  Write-Host ''
  Write-Host '  ORBIT DASHBOARD - installation' -ForegroundColor Cyan
  Write-Host ''

  if (-not (Test-Path (Join-Path $src 'Orbit Dashboard.exe'))) { throw "Dossier 'app' introuvable a cote de Installer.cmd" }

  # Fichiers telecharges : retire le blocage "provenant d'Internet"
  Get-ChildItem -Path $root -Recurse -File | Unblock-File -ErrorAction SilentlyContinue

  Step 'Fermeture d''une version deja lancee'
  Get-Process -Name 'Orbit Dashboard', 'OrbitSensors' -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Milliseconds 800

  Step "Copie vers $dest"
  if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
  New-Item -ItemType Directory -Path $dest -Force | Out-Null
  Copy-Item -Path (Join-Path $src '*') -Destination $dest -Recurse -Force
  Ok 'OK'

  Step 'Pilote PawnIO (temperatures et puissance CPU)'
  $pawnKey = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\PawnIO'
  if (Test-Path $pawnKey) {
    Ok 'Deja installe'
  } else {
    $setup = Join-Path $PSScriptRoot 'PawnIO_setup.exe'
    $p = Start-Process -FilePath $setup -ArgumentList '-install', '-silent' -Wait -PassThru
    if (Test-Path $pawnKey) { Ok 'Installe' }
    else { Warn "Echec (code $($p.ExitCode)) : le dashboard fonctionnera, sans les temperatures CPU." }
  }

  Step 'Lancement automatique a l''ouverture de session (droits administrateur)'
  $user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
  $action    = New-ScheduledTaskAction -Execute $exe -WorkingDirectory $dest
  $trigger   = New-ScheduledTaskTrigger -AtLogOn -User $user
  $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Highest
  $settings  = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -StartWhenAvailable
  Register-ScheduledTask -TaskName $task -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Orbit Dashboard - ecran de boitier 1920x480' -Force | Out-Null
  Ok "Tache planifiee '$task' creee pour $user"

  # Ancienne methode de demarrage (version 1.0) : remplacee par la tache
  $run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
  (Get-ItemProperty -Path $run -ErrorAction SilentlyContinue).PSObject.Properties |
    Where-Object { $_.Name -like '*fr.orbit.dashboard*' -or $_.Name -like '*Orbit Dashboard*' } |
    ForEach-Object { Remove-ItemProperty -Path $run -Name $_.Name -ErrorAction SilentlyContinue }

  Step 'Raccourci menu Demarrer'
  $lnkPath = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Orbit Dashboard.lnk'
  $shell = New-Object -ComObject WScript.Shell
  $lnk = $shell.CreateShortcut($lnkPath)
  $lnk.TargetPath = Join-Path $env:WINDIR 'System32\schtasks.exe'
  $lnk.Arguments = "/Run /TN `"$task`""
  $lnk.IconLocation = "$exe,0"
  $lnk.WindowStyle = 7
  $lnk.Description = 'Lancer Orbit Dashboard'
  $lnk.Save()
  Ok 'OK'

  Step 'Demarrage du dashboard'
  Start-ScheduledTask -TaskName $task
  Write-Host ''
  Write-Host '  Termine ! Le dashboard s''ouvre sur l''ecran 1920x480.' -ForegroundColor Green
  Write-Host '  Reglages : icone Orbit dans la zone de notification (pres de l''horloge).'
} catch {
  Write-Host ''
  Write-Host "  ERREUR : $($_.Exception.Message)" -ForegroundColor Red
}
Write-Host ''
Read-Host '  Appuyez sur Entree pour fermer'
