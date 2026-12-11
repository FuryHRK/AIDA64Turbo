# Orbit Dashboard

Dashboard capteurs pour l'écran 1920×480 du boîtier, design **Orbit** (série bleue) : grands anneaux de charge CPU et GPU, barre de mémoire, réseau et IPS au centre, sur un fond spatial animé au choix (trou noir vu de près, système de planètes en orbite, ou horizon planétaire).

**Source par défaut : [HWiNFO64](https://www.hwinfo.com)** (gratuit), lu via sa mémoire partagée. Si HWiNFO n'est pas lancé, ou si sa mémoire partagée s'arrête (limite de 12 h de la version gratuite), le dashboard bascule tout seul sur [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor), intégré à l'application. AIDA64 reste utilisable en option.

![Aperçu](docs/apercu.png)

---

## 1. Installation

1. Décompresser `Orbit-Dashboard-1.3.0-win-x64.zip` n'importe où.
2. Double-cliquer **`Installer.cmd`** et accepter la demande d'autorisation Windows (une seule fois). L'installeur :
   - copie l'application dans `%LOCALAPPDATA%\Programs\Orbit Dashboard` ;
   - installe le pilote **PawnIO** (gratuit, signé, le même que LibreHardwareMonitor et FanControl) : il donne accès aux températures, à la puissance et aux fréquences du CPU ;
   - crée la tâche planifiée **Orbit Dashboard**, qui lance le dashboard à l'ouverture de session **avec les droits administrateur, sans invite UAC** (indispensable pour les capteurs CPU) ;
   - ajoute un raccourci au menu Démarrer et lance le dashboard.
3. L'application n'est pas signée : si Windows SmartScreen s'affiche, cliquer **Informations complémentaires › Exécuter quand même**.

Le dashboard trouve tout seul l'écran allongé (rapport largeur/hauteur ≥ 2,8) et s'y affiche en plein écran, sans bordure, sans prendre le focus : aucun effet sur les jeux en plein écran de l'écran principal.

Pour désinstaller : **`Desinstaller.cmd`** (il propose aussi de retirer PawnIO).

### Réglages HWiNFO64 (source par défaut)

1. Installer [HWiNFO64](https://www.hwinfo.com/download/) (version gratuite).
2. Au lancement, cocher **Sensors-only**, puis **Start**.
3. Ouvrir **Settings** (roue dentée en bas de la fenêtre Sensors, ou *Configure* au démarrage) :
   - onglet **General / User Interface** : cocher **Shared Memory Support** ;
   - cocher **Auto Start** (lancement avec Windows), **Minimize Main Window on Startup**, **Minimize Sensors on Startup** et **Show Sensors on Startup** ;
   - **OK**, puis redémarrer HWiNFO.
4. C'est tout : le dashboard le détecte en moins d'une seconde (menu › *Diagnostic capteurs* affiche « HWiNFO : actif »).

> **Limite de la version gratuite** : HWiNFO coupe la mémoire partagée au bout de 12 h. Le dashboard passe alors sur les capteurs intégrés et affiche discrètement « HWiNFO en pause · capteurs intégrés » sous le titre. Il revient sur HWiNFO dès que celui-ci est relancé (ou à la prochaine ouverture de session). La version Pro de HWiNFO n'a pas cette limite.

### IPS (images par seconde) — optionnel

La case **IPS** se remplit si **RivaTuner Statistics Server** tourne (gratuit, installé avec MSI Afterburner) : le dashboard lit le compteur du jeu au premier plan. À défaut, il utilise la valeur *Framerate* de HWiNFO si elle existe. Sinon la case affiche « — ».

### Côté Windows

- L'écran du boîtier doit être en mode **Étendre** (Paramètres › Système › Écran).
- Orientation **Paysage** de préférence. Si Windows le déclare en 480×1920 (portrait), le dashboard pivote le contenu automatiquement ; sinon, régler *Rotation* dans le menu.
- La mise à l'échelle Windows (100 %, 125 %…) n'a pas d'importance : le rendu s'adapte.

## 2. Sources de capteurs

| Source | Coût | Remarque |
|---|---|---|
| **HWiNFO64** (par défaut) | Gratuit | Mémoire partagée activée dans HWiNFO, voir plus haut |
| **Capteurs intégrés** (repli automatique) | Gratuit | LibreHardwareMonitorLib embarquée (`OrbitSensors.exe`), rien à configurer |
| AIDA64 | Payant | Optionnel : *Préférences › Surveillance matérielle › Applications externes › Activer la mémoire partagée* |
| Appli LibreHardwareMonitor | Gratuit | Si vous la faites déjà tourner : *Options › Remote Web Server › Run* (port 8085) |

En mode *Automatique*, le dashboard prend la première source qui répond, dans cet ordre.

Si la ligne ambre « Températures CPU : … » apparaît sous le titre :
- *relancer avec les droits administrateur* : le dashboard a été ouvert sans passer par la tâche planifiée. Menu › **Relancer avec les droits administrateur**, ou utiliser le raccourci du menu Démarrer ;
- *pilote PawnIO non installé* : relancer `Installer.cmd`.

## 3. Menu de la zone de notification

Clic sur l'icône Orbit près de l'horloge Windows :

| Entrée | Effet |
|---|---|
| Écran | Automatique, ou choisir l'écran à la main |
| Rotation | Automatique, 0°, 90°, 180°, 270° |
| Fond | Station métallique (par défaut), Trou noir, Système (planètes en orbite), Orbite (horizon planétaire) |
| Source des capteurs | Automatique (HWiNFO, sinon intégrés), HWiNFO64 uniquement, Capteurs intégrés, AIDA64, Appli LibreHardwareMonitor, Démo |
| Mode éco | Supprime le flou des panneaux et ralentit les étoiles (moins de GPU) |
| Toujours au premier plan | Garde le dashboard au-dessus si une fenêtre est déplacée sur cet écran |
| Lancer au démarrage de Windows | Active ou désactive la tâche planifiée |
| Relancer avec les droits administrateur | Visible seulement si le dashboard tourne sans droits admin |
| Diagnostic capteurs… | Liste tous les capteurs reçus et ceux utilisés pour chaque case |
| Ouvrir la configuration | Ouvre `config.json` |

## 4. Configuration (`%APPDATA%\Orbit Dashboard\config.json`)

Le fichier est créé au premier lancement. Les modifications sont appliquées dès l'enregistrement, sans redémarrer.

```jsonc
{
  "source": "auto",            // "auto" | "hwinfo" | "lhmlib" (intégrés) | "aida64" | "lhm" | "demo"
  "display": "auto",           // ou numéro d'écran : 1, 2, 3…
  "rotate": "auto",            // ou 0, 90, 180, 270
  "performance": "full",       // "eco" = sans flou
  "background": "station",     // "station" | "blackhole" | "planets" | "orbit"
  "title": "ORBIT · STATION 4090",
  "cpuName": "Core i7-13700KF",
  "gpuName": "RTX 4090 Gaming Trio",
  "vramTotalGB": 24,
  "ramTotalGB": 64,            // pleine échelle de la barre de mémoire
  "gpuPowerMaxW": 450,         // pleine échelle de l'anneau ambre (puissance GPU)
  "cpuTopology": { "pCores": 8, "eCores": 8, "pThreadsPerCore": 2 },
  "network": "auto",           // carte réseau : "auto" (la plus active) ou une partie de son nom
  "alerts": { "cpuTemp": 85, "gpuTemp": 80, "gpuHotspot": 95 },  // seuils, valeur en ambre
  "sensors": {}                // forcer un capteur, ex. { "cpuTemp": "/intelcpu/0/temperature/0" }
}
```

### Une case reste sur « — » ?

1. Menu › **Diagnostic capteurs…**
2. La table *Valeurs affichées* indique en ambre ce qui n'est pas trouvé.
3. Chercher le bon capteur dans *Tous les capteurs* (filtre en haut), noter son **identifiant** (ex. `CPU [#0]: Intel Core i7-13700KF: DTS / CPU Package` avec HWiNFO, `/intelcpu/0/temperature/0` avec les capteurs intégrés) et l'ajouter dans `"sensors"` du `config.json`.
   Clés possibles : `cpuLoad`, `cpuTemp`, `cpuPower`, `cpuClockP`, `cpuClockE`, `gpuLoad`, `gpuTemp`, `gpuHotspot`, `gpuPower`, `gpuClock`, `gpuVram`, `ramUsed`, `fps`.
4. Le bouton **Copier tout** permet de m'envoyer la liste si besoin.

## 5. Pourquoi Electron

- **Fenêtre au pixel près** sur l'écran secondaire : placement, plein écran sans bordure, pas de focus, repositionnement automatique quand l'écran apparaît en retard au démarrage ou change de résolution.
- **Lancement au démarrage**, menu de zone de notification et rechargement de la config intégrés.
- **Le design de la maquette tourne tel quel** (HTML/CSS) : flou des panneaux, halo, parallaxe.
- **Capteurs sans module natif Node** : un petit exécutable .NET Framework (`OrbitSensors.exe`, fourni avec Windows 10/11) lit HWiNFO (ou LibreHardwareMonitorLib) et RivaTuner, et envoie une ligne JSON par seconde à l'application.

Coût : environ 120 Mo sur disque et 100 à 150 Mo de RAM. Le rendu passe par le GPU, avec des animations limitées aux transformations et opacités, ce qui reste négligeable pour une RTX 4090. Le *Mode éco* réduit encore la charge.

## 6. Développement

```bash
npm install
npm run fetch-deps    # LibreHardwareMonitorLib + dépendances (NuGet), PawnIO_setup.exe
npm run build:helper  # compile OrbitSensors.exe (csc.exe de Windows, ou mono)
npm run demo          # valeurs simulées
npm start             # capteurs réels
npm run build:win     # dist/win-unpacked
npm run release       # release/Orbit-Dashboard-<version>-win-x64.zip
```

`renderer/index.html` s'ouvre aussi directement dans un navigateur (mode démo, `?rotate=90` pour tester la rotation).

```
main.js                  fenêtre, écran cible, zone de notification, démarrage auto
preload.js               pont sécurisé vers l'interface
src/config.js            config.json (valeurs par défaut + rechargement)
sensor-helper/OrbitSensors.cs  lecteur de capteurs (HWiNFO, sinon LibreHardwareMonitorLib ; + RivaTuner)
src/sensors/embedded.js  lance OrbitSensors.exe (source par défaut)
src/sensors/aida-reader.ps1  lecture mémoire partagée / registre AIDA64 (optionnel)
src/sensors/aida64.js    source AIDA64 (optionnelle)
src/sensors/lhm.js       source appli LibreHardwareMonitor (HTTP JSON)
packaging/               Installer.cmd, Desinstaller.cmd, scripts PowerShell
tools/                   téléchargement des dépendances, compilation, release
src/sensors/mapper.js    capteurs bruts → valeurs affichées
renderer/                interface Orbit (HTML/CSS/JS, polices embarquées)
```

Composants tiers et licences : [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
