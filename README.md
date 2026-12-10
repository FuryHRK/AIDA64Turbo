# Orbit Dashboard

Dashboard capteurs pour l'écran 1920×480 du boîtier, design **Orbit** (série bleue) : planète et halo, lune, étoiles en parallaxe, horloge au centre, CPU à gauche, GPU à droite.
Les valeurs viennent d'**AIDA64** (mémoire partagée), avec **LibreHardwareMonitor** en solution de repli.

![Aperçu](docs/apercu.png)

---

## 1. Réglages AIDA64 (à faire une seule fois)

1. Ouvrir AIDA64 → **Fichier › Préférences**.
2. **Surveillance matérielle › Applications externes** (*Hardware Monitoring › External Applications*) :
   - cocher **Activer la mémoire partagée** (*Enable shared memory*) ;
   - dans la liste en dessous, **cocher tous les éléments** (clic droit › *Tout cocher* si disponible). AIDA64 n'exporte que les valeurs cochées. Le minimum utile :
     - Système : *Utilisation CPU*, *Utilisation CPU1…CPU24*, *Horloge CPU*, *Horloges des cœurs*, *Mémoire utilisée*, *Utilisation GPU*, *Horloge GPU*, *Mémoire dédiée GPU utilisée*, *Débit téléchargement / envoi* de la carte réseau ;
     - Températures : *CPU Package* (ou *CPU*), *GPU*, *GPU Hotspot* ;
     - Puissances : *CPU Package*, *GPU*.
3. **Général** : cocher **Charger AIDA64 au démarrage de Windows** et **Démarrer réduit**, pour que les capteurs soient disponibles dès l'ouverture de session.
4. Valider avec **OK**.

> La version d'essai d'AIDA64 masque certaines valeurs : une licence (Extreme ou Engineer) est nécessaire pour tout afficher.
>
> **IPS** : la case affiche le nombre d'images par seconde seulement si AIDA64 en publie un (élément *FPS*, présent quand RivaTuner Statistics Server tourne). Sinon elle affiche « — ».

Le dashboard essaie la mémoire partagée, puis le registre (*Applications externes › Registre*) si vous préférez cette option.

## 2. Installation

1. Décompresser `Orbit-Dashboard-1.0.0-win-x64.zip` n'importe où.
2. Double-cliquer **`Installer.cmd`**. Il copie l'application dans `%LOCALAPPDATA%\Programs\Orbit Dashboard`, ajoute un raccourci au menu Démarrer et lance le dashboard.
   - L'application n'est pas signée : si Windows SmartScreen s'affiche, cliquer **Informations complémentaires › Exécuter quand même**.
3. Au premier lancement, le dashboard **s'inscrit au démarrage de Windows**. Il trouve tout seul l'écran allongé (rapport largeur/hauteur ≥ 2,8) et s'y affiche en plein écran, sans bordure, sans prendre le focus (aucun effet sur les jeux en plein écran sur l'écran principal).

Pour désinstaller : **`Desinstaller.cmd`**.

### Côté Windows

- L'écran du boîtier doit être en mode **Étendre** (Paramètres › Système › Écran).
- Orientation **Paysage** de préférence. Si Windows le déclare en 480×1920 (portrait), le dashboard pivote le contenu automatiquement ; sinon, régler *Rotation* dans le menu.
- La mise à l'échelle Windows (100 %, 125 %…) n'a pas d'importance : le rendu s'adapte.

## 3. Menu de la zone de notification

Clic sur l'icône Orbit près de l'horloge Windows :

| Entrée | Effet |
|---|---|
| Écran | Automatique, ou choisir l'écran à la main |
| Rotation | Automatique, 0°, 90°, 180°, 270° |
| Source des capteurs | Automatique (AIDA64 puis LHM), AIDA64, LibreHardwareMonitor, Démo |
| Mode éco | Supprime le flou des panneaux et ralentit les étoiles (moins de GPU) |
| Toujours au premier plan | Garde le dashboard au-dessus si une fenêtre est déplacée sur cet écran |
| Lancer au démarrage de Windows | Active ou désactive le lancement automatique |
| Diagnostic capteurs… | Liste tous les capteurs reçus et ceux utilisés pour chaque case |
| Ouvrir la configuration | Ouvre `config.json` |

## 4. Configuration (`%APPDATA%\Orbit Dashboard\config.json`)

Le fichier est créé au premier lancement. Les modifications sont appliquées dès l'enregistrement, sans redémarrer.

```jsonc
{
  "source": "auto",            // "auto" | "aida64" | "lhm" | "demo"
  "display": "auto",           // ou numéro d'écran : 1, 2, 3…
  "rotate": "auto",            // ou 0, 90, 180, 270
  "performance": "full",       // "eco" = sans flou
  "title": "ORBIT · STATION 4090",
  "cpuName": "Core i7-13700KF",
  "gpuName": "RTX 4090 Gaming Trio",
  "vramTotalGB": 24,
  "gpuPowerMaxW": 450,         // pleine échelle de l'anneau ambre (puissance GPU)
  "cpuTopology": { "pCores": 8, "eCores": 8, "pThreadsPerCore": 2 },
  "network": "auto",           // carte réseau : "auto" (la plus active) ou numéro AIDA64, ex. "2"
  "alerts": { "cpuTemp": 85, "gpuTemp": 80, "gpuHotspot": 95 },  // seuils, valeur en ambre
  "sensors": {}                // forcer un capteur, ex. { "cpuTemp": "TCPU", "fps": "SRTSSFPS" }
}
```

### Une case reste sur « — » ?

1. Menu › **Diagnostic capteurs…**
2. La table *Valeurs affichées* indique en ambre ce qui n'est pas trouvé.
3. Chercher le bon capteur dans *Tous les capteurs* (filtre en haut), noter son **identifiant** (ex. `TCPU`, `SGPU1USEDDEMEM`) et l'ajouter dans `"sensors"` du `config.json`.
   Clés possibles : `cpuLoad`, `cpuTemp`, `cpuPower`, `cpuClockP`, `cpuClockE`, `gpuLoad`, `gpuTemp`, `gpuHotspot`, `gpuPower`, `gpuClock`, `gpuVram`, `ramUsed`, `fps`.
4. Le bouton **Copier tout** permet de m'envoyer la liste si besoin.

## 5. Solution de repli : LibreHardwareMonitor

Si AIDA64 n'est pas lancé, le dashboard lit LibreHardwareMonitor :

1. Lancer LibreHardwareMonitor **en administrateur**.
2. **Options › Remote Web Server › Run** (port 8085 par défaut).
3. **Options** : cocher *Run On Windows Startup*, *Start Minimized*, *Minimize To Tray*.

LHM ne fournit pas les IPS.

## 6. Pourquoi Electron

- **Fenêtre au pixel près** sur l'écran secondaire : placement, plein écran sans bordure, pas de focus, repositionnement automatique quand l'écran apparaît en retard au démarrage ou change de résolution.
- **Lancement au démarrage**, menu de zone de notification et rechargement de la config intégrés.
- **Le design de la maquette tourne tel quel** (HTML/CSS) : flou des panneaux, halo, parallaxe.
- **Lecture AIDA64 sans module natif** : un petit script PowerShell fourni avec Windows lit la mémoire partagée une fois par seconde.

Coût : environ 120 Mo sur disque et 100 à 150 Mo de RAM. Le rendu passe par le GPU, avec des animations limitées aux transformations et opacités, ce qui reste négligeable pour une RTX 4090. Le *Mode éco* réduit encore la charge.

## 7. Développement

```bash
npm install
npm run demo          # valeurs simulées
npm start             # capteurs réels
npm run build:win     # dossier dist/win-unpacked + zip
```

`renderer/index.html` s'ouvre aussi directement dans un navigateur (mode démo, `?rotate=90` pour tester la rotation).

```
main.js                  fenêtre, écran cible, zone de notification, démarrage auto
preload.js               pont sécurisé vers l'interface
src/config.js            config.json (valeurs par défaut + rechargement)
src/sensors/aida-reader.ps1  lecture mémoire partagée / registre AIDA64
src/sensors/aida64.js    lance le lecteur et parse les valeurs
src/sensors/lhm.js       repli LibreHardwareMonitor (HTTP JSON)
src/sensors/mapper.js    capteurs bruts → valeurs affichées
renderer/                interface Orbit (HTML/CSS/JS, polices embarquées)
```

Polices : Oxanium et IBM Plex Mono, licence SIL OFL (fichiers dans `renderer/fonts`).
