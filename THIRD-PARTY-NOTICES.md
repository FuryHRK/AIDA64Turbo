# Composants tiers

| Composant | Rôle | Licence |
|---|---|---|
| [LibreHardwareMonitorLib](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) 0.9.6 | Lecture des capteurs | MPL-2.0 |
| DiskInfoToolkit, BlackSharp.Core, RAMSPDToolkit-NDD | Dépendances de LibreHardwareMonitorLib | voir leurs paquets NuGet |
| [HidSharp](https://www.zer7.com/software/hidsharp) | Dépendance de LibreHardwareMonitorLib | Apache-2.0 |
| System.Memory, System.Buffers, System.Numerics.Vectors, System.Runtime.CompilerServices.Unsafe, System.CodeDom, System.Threading.AccessControl, System.Security.* | Bibliothèques .NET | MIT |
| [PawnIO](https://pawnio.eu) (`PawnIO_setup.exe`) | Pilote noyau signé utilisé par LibreHardwareMonitor pour les capteurs CPU, redistribué sans modification | voir pawnio.eu |
| [Electron](https://www.electronjs.org) | Application | MIT |
| Oxanium, IBM Plex Mono | Polices | SIL OFL 1.1 |

Les binaires ne sont pas versionnés dans git : `npm run fetch-deps` les télécharge (NuGet et GitHub).
