'use strict';
// Transforme la liste brute des capteurs (AIDA64 ou LHM) en un modele unique
// utilise par l'interface. Les identifiants peuvent etre forces dans config.json
// (cle "sensors"), voir README.

const KEYS = [
  'cpuLoad', 'cpuTemp', 'cpuPower', 'cpuClockP', 'cpuClockE',
  'gpuLoad', 'gpuTemp', 'gpuHotspot', 'gpuPower', 'gpuClock', 'gpuVram',
  'ramUsed', 'netDown', 'netUp', 'fps',
];

const avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
const max = (a) => (a.length ? Math.max(...a) : null);
const num = (s) => (s && typeof s.value === 'number' && isFinite(s.value) ? s.value : null);

// Choix automatique de la carte reseau : celle qui a le plus de trafic recemment.
const nicScore = new Map();
function pickNic(cands, forced) {
  if (forced != null && forced !== 'auto') {
    return cands.find((c) => String(c.key) === String(forced) || (c.name && c.name.includes(String(forced)))) || null;
  }
  let best = null;
  for (const c of cands) {
    const total = (c.down || 0) + (c.up || 0);
    const prev = nicScore.get(c.key) || 0;
    const score = prev * 0.97 + total; // memoire glissante
    nicScore.set(c.key, score);
    if (!best || score > best.score) best = { ...c, score };
  }
  return best;
}

function groupCores(threads, topo) {
  const p = topo.pCores, e = topo.eCores, tpp = topo.pThreadsPerCore || 2;
  const t = threads.filter((v) => v != null);
  if (!t.length) return [];
  if (t.length >= p * tpp + e) {
    const out = [];
    for (let i = 0; i < p; i++) out.push(avg(t.slice(i * tpp, i * tpp + tpp)));
    for (let i = 0; i < e; i++) out.push(t[p * tpp + i]);
    return out;
  }
  return t.slice(0, p + e);
}

// ---------------------------------------------------------------- AIDA64 ----
function mapAida(list, cfg) {
  const byId = new Map(list.map((s) => [s.id, s]));
  const used = {};
  const pick = (key, ...ids) => {
    const forced = cfg.sensors && cfg.sensors[key];
    for (const id of forced ? [forced] : ids) {
      const s = byId.get(id);
      if (num(s) != null) { used[key] = s.id; return num(s); }
    }
    return null;
  };
  const findLabel = (key, re, groupRe) => {
    const forced = cfg.sensors && cfg.sensors[key];
    if (forced) return pick(key, forced);
    const s = list.find((x) => re.test(x.label) && (!groupRe || groupRe.test(x.group)) && num(x) != null);
    if (s) used[key] = s.id;
    return s ? num(s) : null;
  };

  const v = {};
  v.cpuLoad = pick('cpuLoad', 'SCPUUTI');
  v.cpuTemp = pick('cpuTemp', 'TCPUPKG', 'TCPU');
  v.cpuPower = pick('cpuPower', 'PCPUPKG', 'PCPU');

  // Charge par thread logique : SCPU1UTI ... SCPU24UTI
  const threads = [];
  for (const s of list) {
    const m = /^SCPU(\d+)UTI$/.exec(s.id);
    if (m) threads[parseInt(m[1], 10) - 1] = num(s);
  }
  v.cpuCores = groupCores(threads, cfg.cpuTopology);

  // Horloges par coeur : SCC-1-1 ... (MHz)
  const clocks = [];
  for (const s of list) {
    const m = /^SCC-\d+-(\d+)$/.exec(s.id);
    if (m && num(s) != null) clocks[parseInt(m[1], 10) - 1] = num(s);
  }
  const p = cfg.cpuTopology.pCores;
  const pc = clocks.slice(0, p).filter((x) => x != null);
  const ec = clocks.slice(p).filter((x) => x != null);
  if (cfg.sensors && cfg.sensors.cpuClockP) v.cpuClockP = pick('cpuClockP') ;
  else if (pc.length) { v.cpuClockP = max(pc); used.cpuClockP = 'SCC-1-1..' + p; }
  else v.cpuClockP = pick('cpuClockP', 'SCPUCLK');
  if (cfg.sensors && cfg.sensors.cpuClockE) v.cpuClockE = pick('cpuClockE');
  else if (ec.length) { v.cpuClockE = max(ec); used.cpuClockE = 'SCC-1-' + (p + 1) + '..'; }
  else v.cpuClockE = null;
  if (v.cpuClockP != null) v.cpuClockP /= 1000;
  if (v.cpuClockE != null) v.cpuClockE /= 1000;

  v.gpuLoad = pick('gpuLoad', 'SGPU1UTI');
  v.gpuTemp = pick('gpuTemp', 'TGPU1');
  v.gpuHotspot = pick('gpuHotspot', 'TGPU1HOT');
  if (v.gpuHotspot == null) v.gpuHotspot = findLabel('gpuHotspot', /hot\s*-?\s*spot/i, /temp/i);
  v.gpuPower = pick('gpuPower', 'PGPU1');
  v.gpuClock = pick('gpuClock', 'SGPU1CLK');
  v.gpuVram = pick('gpuVram', 'SGPU1USEDDEMEM', 'SUSEDVMEM');
  if (v.gpuVram != null) v.gpuVram /= 1024;

  v.ramUsed = pick('ramUsed', 'SUSEDMEM');
  if (v.ramUsed != null) v.ramUsed /= 1024;

  // Reseau : SNICxDLRATE / SNICxULRATE en Ko/s -> Mb/s
  const nics = new Map();
  for (const s of list) {
    const m = /^SNIC(\d+)(DL|UL)RATE$/.exec(s.id);
    if (!m) continue;
    const n = nics.get(m[1]) || { key: m[1], name: s.label };
    n[m[2] === 'DL' ? 'down' : 'up'] = num(s);
    nics.set(m[1], n);
  }
  const nic = pickNic([...nics.values()], cfg.network);
  if (nic) {
    v.netDown = nic.down != null ? (nic.down * 8) / 1000 : null;
    v.netUp = nic.up != null ? (nic.up * 8) / 1000 : null;
    used.netDown = 'SNIC' + nic.key + 'DLRATE';
    used.netUp = 'SNIC' + nic.key + 'ULRATE';
  }

  v.fps = pick('fps', 'SRTSSFPS');
  if (v.fps == null) {
    const f = list.find((s) => /fps/i.test(s.id) && num(s) != null);
    if (f) { v.fps = num(f); used.fps = f.id; }
  }
  return { values: v, used };
}

// -------------------------------------------------- LibreHardwareMonitor ----
function toMbps(value, unit) {
  if (value == null) return null;
  const u = (unit || '').toLowerCase();
  const f = u.startsWith('g') ? 1e9 : u.startsWith('m') ? 1e6 : u.startsWith('k') ? 1e3 : 1;
  return (value * f * 8) / 1e6;
}
function toGB(value, unit) {
  if (value == null) return null;
  return /^mb/i.test(unit || '') ? value / 1024 : value;
}

function mapLhm(list, cfg) {
  const used = {};
  const byId = new Map(list.map((s) => [s.id, s]));
  const find = (key, test) => {
    const forced = cfg.sensors && cfg.sensors[key];
    const s = forced ? byId.get(forced) : list.find(test);
    if (s && num(s) != null) { used[key] = s.id; return s; }
    return null;
  };
  const isCpu = (s) => /\/(intelcpu|amdcpu)\//.test(s.id);
  const isGpu = (s) => /\/gpu-(nvidia|amd|intel)\//.test(s.id);
  const kind = (s, k) => s.id.includes('/' + k + '/');
  const lbl = (s, re) => re.test(s.label);

  const v = {};
  v.cpuLoad = num(find('cpuLoad', (s) => isCpu(s) && kind(s, 'load') && lbl(s, /CPU Total$/i)));
  v.cpuTemp = num(find('cpuTemp', (s) => isCpu(s) && kind(s, 'temperature') && lbl(s, /(CPU Package|Core \(Tctl\/Tdie\)|Core Max)$/i)));
  v.cpuPower = num(find('cpuPower', (s) => isCpu(s) && kind(s, 'power') && lbl(s, /(CPU )?Package$/i)));

  // Charge par coeur : "CPU Core #n", "CPU Core #n Thread #t" ou "P-Core #n" / "E-Core #n"
  // (P-cores d'abord, puis E-cores ; les threads d'un meme coeur sont moyennes)
  const perCore = new Map();
  for (const s of list) {
    if (!isCpu(s) || !kind(s, 'load')) continue;
    const m = /(?:\b([PE])-)?Core #(\d+)(?: Thread #\d+)?$/i.exec(s.label);
    if (m && num(s) != null) {
      const rank = (m[1] || '').toUpperCase() === 'E' ? 1000 : 0;
      const k = rank + parseInt(m[2], 10);
      (perCore.get(k) || perCore.set(k, []).get(k)).push(num(s));
    }
  }
  v.cpuCores = [...perCore.keys()].sort((a, b) => a - b).map((k) => avg(perCore.get(k)))
    .slice(0, cfg.cpuTopology.pCores + cfg.cpuTopology.eCores);

  // Horloges : "P-Core #n" / "E-Core #n" (LHM recent) ou "Core #n"
  const pc = [], ec = [];
  for (const s of list) {
    if (!isCpu(s) || !kind(s, 'clock') || num(s) == null) continue;
    let m;
    if ((m = /P-Core #\d+$/i.exec(s.label))) pc.push(num(s));
    else if ((m = /E-Core #\d+$/i.exec(s.label))) ec.push(num(s));
    else if ((m = /Core #(\d+)$/i.exec(s.label))) (parseInt(m[1], 10) <= cfg.cpuTopology.pCores ? pc : ec).push(num(s));
  }
  v.cpuClockP = pc.length ? max(pc) / 1000 : null;
  v.cpuClockE = ec.length ? max(ec) / 1000 : null;
  if (pc.length) used.cpuClockP = 'clock P-Core #*';
  if (ec.length) used.cpuClockE = 'clock E-Core #*';

  v.gpuLoad = num(find('gpuLoad', (s) => isGpu(s) && kind(s, 'load') && lbl(s, /GPU Core$/i)));
  v.gpuTemp = num(find('gpuTemp', (s) => isGpu(s) && kind(s, 'temperature') && lbl(s, /GPU Core$/i)));
  v.gpuHotspot = num(find('gpuHotspot', (s) => isGpu(s) && kind(s, 'temperature') && lbl(s, /Hot ?Spot$/i)));
  v.gpuPower = num(find('gpuPower', (s) => isGpu(s) && kind(s, 'power') && lbl(s, /(GPU Package|GPU Power|Board Power)$/i)));
  v.gpuClock = num(find('gpuClock', (s) => isGpu(s) && kind(s, 'clock') && lbl(s, /GPU Core$/i)));
  const vr = find('gpuVram', (s) => isGpu(s) && /(smalldata|data)/.test(s.id) && lbl(s, /(GPU Memory Used|D3D Dedicated Memory Used)$/i));
  v.gpuVram = vr ? toGB(num(vr), vr.unit || 'MB') : null;

  const ram = find('ramUsed', (s) => s.id.startsWith('/ram/') && kind(s, 'data') && lbl(s, /(^|\/ )Memory Used$/i) && !/virtual/i.test(s.label));
  v.ramUsed = ram ? toGB(num(ram), ram.unit) : null;

  const nics = new Map();
  for (const s of list) {
    if (!s.id.startsWith('/nic/') || !kind(s, 'throughput')) continue;
    const key = s.id.split('/')[2];
    const n = nics.get(key) || { key, name: s.label.split(' / ')[0] };
    if (/Download/i.test(s.label)) n.down = toMbps(num(s), s.unit);
    if (/Upload/i.test(s.label)) n.up = toMbps(num(s), s.unit);
    nics.set(key, n);
  }
  const nic = pickNic([...nics.values()], cfg.network);
  if (nic) { v.netDown = nic.down ?? null; v.netUp = nic.up ?? null; used.netDown = used.netUp = 'nic ' + nic.name; }

  // IPS : fournis par OrbitSensors.exe via RivaTuner (LHM seul n'en a pas)
  const fps = find('fps', (s) => s.id === 'rtss/fps');
  v.fps = fps ? num(fps) : null;
  return { values: v, used };
}

function mapSensors(source, list, cfg) {
  const r = source === 'aida64' ? mapAida(list, cfg) : mapLhm(list, cfg);
  for (const k of KEYS) if (r.values[k] === undefined) r.values[k] = null;
  return r;
}

module.exports = { mapSensors, KEYS };
