'use strict';
// Orbit Dashboard - processus principal Electron
// Fenetre sans bordure plein ecran sur l'ecran 1920x480, icone dans la zone de
// notification, lancement au demarrage de Windows.

const { app, BrowserWindow, screen, Tray, Menu, nativeImage, ipcMain, shell } = require('electron');
const path = require('path');
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const { Config } = require('./src/config');
const { SensorHub } = require('./src/sensors');

app.setAppUserModelId('fr.orbit.dashboard');
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

let config, hub, win, diagWin, tray;
let lastUpdate = null;
let winDedicated = null;
let quitting = false;
const demoFlag = process.argv.includes('--demo');
const effSource = () => (demoFlag ? 'demo' : config.data.source);

// ------------------------------------------------------------------ ecran ---
function ratio(d) {
  const { width: w, height: h } = d.size;
  return Math.max(w, h) / Math.min(w, h);
}

function pickDisplay() {
  const all = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const want = config.data.display;
  const n = parseInt(want, 10);
  if (!isNaN(n) && all[n - 1]) return { display: all[n - 1], dedicated: true };
  const wide = all.filter((d) => ratio(d) >= 2.8).sort((a, b) => ratio(b) - ratio(a));
  if (wide.length) return { display: wide[0], dedicated: true };
  // Pas d'ecran allonge detecte : fenetre d'apercu sur l'ecran principal.
  return { display: primary, dedicated: false };
}

function rotationFor(display) {
  const r = config.data.rotate;
  if (r !== 'auto' && r !== undefined) return parseInt(r, 10) || 0;
  return display.size.height > display.size.width ? 90 : 0;
}

function placeWindow() {
  if (!win || win.isDestroyed()) return;
  const { display, dedicated } = pickDisplay();
  if (dedicated !== winDedicated) {
    // L'ecran 1920x480 vient d'apparaitre (ou de disparaitre) : on recree la fenetre.
    const old = win;
    win = null;
    old.removeAllListeners('closed');
    old.destroy();
    createWindow();
    return;
  }
  if (dedicated) {
    win.setResizable(true);
    win.setBounds(display.bounds);
    win.setResizable(false);
    win.setAlwaysOnTop(!!config.data.alwaysOnTop, 'screen-saver');
  } else {
    const wa = display.workArea;
    const w = Math.min(1440, wa.width - 80);
    win.setBounds({ x: wa.x + 40, y: wa.y + 40, width: w, height: Math.round(w / 4) });
  }
  win.webContents.send('layout', { rotate: rotationFor(display), dedicated });
  rebuildTray();
}

let placeTimer = null;
function schedulePlace() {
  clearTimeout(placeTimer);
  placeTimer = setTimeout(placeWindow, 600);
}

// ---------------------------------------------------------------- fenetres ---
function createWindow() {
  const { dedicated } = pickDisplay();
  winDedicated = dedicated;
  win = new BrowserWindow({
    width: 1920,
    height: 480,
    show: false,
    frame: !dedicated,
    title: 'Orbit Dashboard',
    backgroundColor: '#01030a',
    skipTaskbar: dedicated,
    focusable: !dedicated, // ne vole jamais le focus (jeux plein ecran)
    resizable: !dedicated,
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => {
    placeWindow();
    win.webContents.send('config', publicConfig());
    if (dedicated) win.showInactive(); else win.show();
  });
  win.webContents.on('render-process-gone', () => setTimeout(() => win && !win.isDestroyed() && win.reload(), 1500));
  win.webContents.on('did-finish-load', () => {
    win.webContents.send('config', publicConfig());
    placeWindow();
    if (lastUpdate) win.webContents.send('sensors', lastUpdate);
  });
  win.on('closed', () => { win = null; if (!quitting) app.quit(); });
}

function openDiagnostics() {
  if (diagWin && !diagWin.isDestroyed()) { diagWin.focus(); return; }
  diagWin = new BrowserWindow({
    width: 980,
    height: 760,
    title: 'Orbit Dashboard - Diagnostic capteurs',
    backgroundColor: '#050b1a',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  diagWin.loadFile(path.join(__dirname, 'renderer', 'diag.html'));
  diagWin.on('closed', () => { diagWin = null; });
}

// ---------------------------------------------------------------- capteurs ---
function publicConfig() {
  const c = config.data;
  return {
    title: c.title, cpuName: c.cpuName, gpuName: c.gpuName,
    vramTotalGB: c.vramTotalGB, ramTotalGB: c.ramTotalGB, gpuPowerMaxW: c.gpuPowerMaxW,
    performance: c.performance, alerts: c.alerts, cpuTopology: c.cpuTopology, background: c.background,
    demo: effSource() === 'demo',
  };
}

function startHub() {
  if (hub) hub.stop();
  hub = new SensorHub({ ...config.data, source: effSource() });
  hub.on('update', (u) => {
    lastUpdate = u;
    if (win && !win.isDestroyed()) win.webContents.send('sensors', u);
  });
  hub.start();
}

ipcMain.handle('diag:snapshot', () => {
  const s = hub ? hub.snapshot() : { raw: [], values: {}, used: {} };
  return { ...s, status: lastUpdate && lastUpdate.message, configFile: config.file };
});
ipcMain.handle('config:get', () => publicConfig());

// ----------------------------------------------------------- demarrage auto ---
// Installe par Installer.cmd : une tache planifiee "Orbit Dashboard" lance l'app
// a l'ouverture de session AVEC les droits administrateur (necessaires aux
// temperatures CPU), sans invite UAC. Sans installeur : demarrage classique.
const TASK = 'Orbit Dashboard';
let hasTask = false;

function run(cmd, args) {
  return new Promise((res) => execFile(cmd, args, { windowsHide: true }, (err, out) => res({ ok: !err, out: String(out || '') })));
}

function legacyLoginItem(on) {
  const opts = { openAtLogin: on };
  if (process.env.PORTABLE_EXECUTABLE_FILE) opts.path = process.env.PORTABLE_EXECUTABLE_FILE;
  else if (!app.isPackaged) { opts.path = process.execPath; opts.args = [path.resolve(__dirname)]; }
  app.setLoginItemSettings(opts);
}

async function initAutoStart() {
  if (process.platform !== 'win32') return;
  hasTask = (await run('schtasks.exe', ['/Query', '/TN', TASK])).ok;
  if (hasTask) legacyLoginItem(false); // la tache planifiee remplace l'ancienne entree "Run"
  else legacyLoginItem(!!config.data.autoStart);
}

async function applyAutoStart() {
  if (process.platform !== 'win32') return;
  const on = !!config.data.autoStart;
  if (!hasTask) { legacyLoginItem(on); return; }
  const flag = on ? '/ENABLE' : '/DISABLE';
  const r = await run('schtasks.exe', ['/Change', '/TN', TASK, flag]);
  if (!r.ok) {
    // Modifier la tache demande les droits admin si l'app ne les a pas.
    await run('powershell.exe', ['-NoProfile', '-Command',
      `Start-Process schtasks.exe -Verb RunAs -WindowStyle Hidden -ArgumentList '/Change','/TN','"${TASK}"','${flag}'`]);
  }
}

/** Relance l'app avec les droits admin (via la tache planifiee si elle existe). */
function relaunchAsAdmin() {
  const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  const cmd = hasTask
    ? `Start-Sleep -Seconds 2; schtasks.exe /Run /TN '${TASK}'`
    : `Start-Sleep -Seconds 2; Start-Process -FilePath '${exe.replace(/'/g, "''")}' -Verb RunAs`;
  spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', cmd], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  app.quit();
}

// ------------------------------------------------------------------- tray ---
function setOpt(patch, { restartHub = false } = {}) {
  config.set(patch);
  if (patch.autoStart !== undefined) applyAutoStart();
  if (restartHub) startHub();
  if (win && !win.isDestroyed()) win.webContents.send('config', publicConfig());
  placeWindow();
}

function rebuildTray() {
  if (!tray) return;
  const c = config.data;
  const displays = screen.getAllDisplays();
  const current = pickDisplay().display;
  const menu = Menu.buildFromTemplate([
    { label: 'Orbit Dashboard', enabled: false },
    { label: (lastUpdate && lastUpdate.message) || 'En attente des capteurs…', enabled: false },
    ...(lastUpdate && lastUpdate.hint ? [{ label: lastUpdate.hint, enabled: false }] : []),
    ...(lastUpdate && lastUpdate.meta && lastUpdate.meta.admin === false
      ? [{ label: 'Relancer avec les droits administrateur', click: relaunchAsAdmin }] : []),
    { type: 'separator' },
    {
      label: 'Écran',
      submenu: [
        { label: 'Automatique (écran allongé)', type: 'radio', checked: c.display === 'auto', click: () => setOpt({ display: 'auto' }) },
        ...displays.map((d, i) => ({
          label: `Écran ${i + 1} : ${d.size.width}×${d.size.height}${d.id === screen.getPrimaryDisplay().id ? ' (principal)' : ''}${d.id === current.id ? '  ●' : ''}`,
          type: 'radio',
          checked: String(c.display) === String(i + 1),
          click: () => setOpt({ display: i + 1 }),
        })),
      ],
    },
    {
      label: 'Rotation',
      submenu: ['auto', 0, 90, 180, 270].map((r) => ({
        label: r === 'auto' ? 'Automatique' : r + '°', type: 'radio', checked: String(c.rotate) === String(r), click: () => setOpt({ rotate: r }),
      })),
    },
    {
      label: 'Source des capteurs',
      submenu: [['auto', 'Automatique (HWiNFO, sinon intégrés)'], ['hwinfo', 'HWiNFO64 uniquement'], ['lhmlib', 'Capteurs intégrés (LibreHardwareMonitor)'], ['aida64', 'AIDA64 (optionnel)'], ['lhm', 'Appli LibreHardwareMonitor'], ['demo', 'Démo (valeurs simulées)']].map(([k, l]) => ({
        label: l, type: 'radio', checked: c.source === k, click: () => setOpt({ source: k }, { restartHub: true }),
      })),
    },
    {
      label: 'Fond',
      submenu: [['station', 'Station métallique'], ['blackhole', 'Trou noir'], ['planets', 'Système (planètes en orbite)'], ['orbit', 'Orbite (horizon planétaire)']].map(([k, l]) => ({
        label: l, type: 'radio', checked: c.background === k, click: () => setOpt({ background: k }),
      })),
    },
    { label: 'Mode éco (sans flou)', type: 'checkbox', checked: c.performance === 'eco', click: (i) => setOpt({ performance: i.checked ? 'eco' : 'full' }) },
    { label: 'Toujours au premier plan', type: 'checkbox', checked: !!c.alwaysOnTop, click: (i) => setOpt({ alwaysOnTop: i.checked }) },
    { label: 'Lancer au démarrage de Windows', type: 'checkbox', checked: !!c.autoStart, click: (i) => setOpt({ autoStart: i.checked }) },
    { type: 'separator' },
    { label: 'Diagnostic capteurs…', click: openDiagnostics },
    { label: 'Ouvrir la configuration', click: () => shell.openPath(config.file) },
    { label: 'Recharger l’affichage', click: () => win && win.reload() },
    { type: 'separator' },
    { label: 'Quitter', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip('Orbit Dashboard');
}

function createTray() {
  const img = nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png'));
  tray = new Tray(img);
  tray.on('click', () => tray.popUpContextMenu());
  rebuildTray();
}

// ------------------------------------------------------------------ cycle ---
app.on('second-instance', () => { if (win) win.reload(); });

app.whenReady().then(() => {
  config = new Config(app.getPath('userData'));
  initAutoStart();
  startHub();
  createTray();
  // Au demarrage de Windows, l'ecran du boitier peut apparaitre quelques
  // secondes apres la session : on l'attend jusqu'a 15 s avant l'apercu.
  const t0 = Date.now();
  (function waitDisplay() {
    if (pickDisplay().dedicated || Date.now() - t0 > 15000 || !app.isPackaged) createWindow();
    else setTimeout(waitDisplay, 1000);
  })();

  screen.on('display-added', schedulePlace);
  screen.on('display-removed', schedulePlace);
  screen.on('display-metrics-changed', schedulePlace);

  // Rechargement a chaud quand config.json est modifie a la main.
  let watchTimer = null;
  fs.watchFile(config.file, { interval: 1500 }, () => {
    clearTimeout(watchTimer);
    watchTimer = setTimeout(() => {
      const before = JSON.stringify([config.data.source, config.data.lhmUrl, config.data.intervalMs, config.data.sensors, config.data.network, config.data.cpuTopology]);
      config.load();
      const after = JSON.stringify([config.data.source, config.data.lhmUrl, config.data.intervalMs, config.data.sensors, config.data.network, config.data.cpuTopology]);
      if (before !== after) startHub();
      if (win) win.webContents.send('config', publicConfig());
      placeWindow();
    }, 300);
  });

  setInterval(rebuildTray, 15000);
});

app.on('window-all-closed', () => { /* reste actif dans la zone de notification */ });
app.on('before-quit', () => { quitting = true; if (hub) hub.stop(); });
