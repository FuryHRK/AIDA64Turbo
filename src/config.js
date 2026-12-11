'use strict';
// Configuration : %APPDATA%\Orbit Dashboard\config.json (creee au premier lancement).

const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  // "auto" (HWiNFO64, sinon capteurs integres LHM, puis AIDA64, puis LHM externe),
  // "hwinfo", "lhmlib" (integres), "aida64", "lhm" (appli LibreHardwareMonitor) ou "demo"
  source: 'auto',
  intervalMs: 1000,
  lhmUrl: 'http://localhost:8085/data.json',

  // Ecran cible : "auto" (l'ecran tres allonge, type 1920x480), ou numero d'ecran (1, 2, 3...)
  display: 'auto',
  // Rotation du contenu : "auto" (pivote si l'ecran est declare en portrait), 0, 90, 180 ou 270
  rotate: 'auto',
  alwaysOnTop: false,
  autoStart: true,
  // "full" = flou et animations complets, "eco" = sans flou, animations ralenties
  performance: 'full',
  // Fond anime : "orbit" (horizon planetaire), "planets" (systeme en orbite) ou "blackhole" (trou noir)
  background: 'blackhole',

  // Textes affiches
  title: 'ORBIT · STATION 4090',
  cpuName: 'Core i7-13700KF',
  gpuName: 'RTX 4090 Gaming Trio',
  vramTotalGB: 24,
  ramTotalGB: 64,
  gpuPowerMaxW: 450,

  // Topologie CPU (13700KF : 8 P-cores avec HT + 8 E-cores)
  cpuTopology: { pCores: 8, eCores: 8, pThreadsPerCore: 2 },
  // Carte reseau : "auto" (la plus active) ou numero AIDA64 (ex. "2") / nom
  network: 'auto',
  // Seuils d'alerte (couleur ambre)
  alerts: { cpuTemp: 85, gpuTemp: 80, gpuHotspot: 95 },

  // Forcer un identifiant de capteur, ex. { "cpuTemp": "TCPU", "fps": "SRTSSFPS" }
  // (identifiants visibles dans la fenetre Diagnostic capteurs)
  sensors: {},
};

function merge(base, over) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object') out[k] = merge(base[k], v);
    else out[k] = v;
  }
  return out;
}

class Config {
  constructor(dir) {
    this.file = path.join(dir, 'config.json');
    this.data = merge(DEFAULTS, {});
    this.load();
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = merge(DEFAULTS, raw);
    } catch (err) {
      if (err.code === 'ENOENT') this.save();
      else console.error('config.json illisible, valeurs par defaut utilisees :', err.message);
    }
    return this.data;
  }

  set(patch) {
    this.data = merge(this.data, patch);
    this.save();
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2), 'utf8');
  }
}

module.exports = { Config, DEFAULTS };
