'use strict';
// Orbit Dashboard - interface. Fonctionne aussi seule dans un navigateur
// (ouvrir index.html) : elle passe alors en mode demo.

(() => {
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const bridge = window.orbit || null;

  let cfg = {
    title: 'ORBIT · STATION 4090', cpuName: 'Core i7-13700KF', gpuName: 'RTX 4090 Gaming Trio',
    vramTotalGB: 24, ramTotalGB: 64, gpuPowerMaxW: 450, performance: 'full',
    alerts: { cpuTemp: 85, gpuTemp: 80, gpuHotspot: 95 }, cpuTopology: { pCores: 8, eCores: 8 },
    background: 'station',
    demo: !bridge,
  };
  let layout = { rotate: 0 };

  // ------------------------------------------------------------ mise a l'echelle
  function fit() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const r = ((layout.rotate % 360) + 360) % 360;
    const portrait = r === 90 || r === 270;
    const s = portrait ? Math.min(vw / 480, vh / 1920) : Math.min(vw / 1920, vh / 480);
    stage.style.transform = `translate(-50%, -50%) rotate(${r}deg) scale(${s})`;
  }
  window.addEventListener('resize', fit);

  // ------------------------------------------------------------------ format
  const DASH = '—';
  const ok = (v) => typeof v === 'number' && isFinite(v);
  const int = (v) => (ok(v) ? String(Math.round(v)) : DASH);
  const dec = (v, n) => (ok(v) ? v.toFixed(n).replace('.', ',') : DASH);
  const setText = (id, txt) => { const el = $(id); if (el && el.textContent !== txt) el.textContent = txt; };
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const ring = (r, p, frac) => { const c = 2 * Math.PI * r; return (c * frac * clamp01(p)).toFixed(1) + ' ' + c.toFixed(1); };

  // ------------------------------------------------------------ elements fixes
  const coresEl = $('cores');
  const vramEl = $('vram');
  let coreBars = [];
  function buildCores(n) {
    if (coreBars.length === n) return;
    coresEl.innerHTML = '';
    coreBars = Array.from({ length: n }, () => {
      const d = document.createElement('div');
      d.className = 't';
      d.style.height = '2%';
      coresEl.appendChild(d);
      return d;
    });
  }
  const VSEG = 48;
  const vramSegs = Array.from({ length: VSEG }, () => {
    const d = document.createElement('div');
    vramEl.appendChild(d);
    return d;
  });

  // ------------------------------------------------------------------- rendu
  function render(v) {
    const pCount = (cfg.cpuTopology && cfg.cpuTopology.pCores) || 8;
    const A = cfg.alerts || {};

    // CPU
    setText('cpuLoad', int(v.cpuLoad));
    $('cpuLoad').parentElement.classList.toggle('wide', int(v.cpuLoad).length > 2);
    $('cpuRing').setAttribute('stroke-dasharray', ring(80, (v.cpuLoad || 0) / 100, 0.75));
    setText('cpuTemp', int(v.cpuTemp));
    $('cpuTemp').classList.toggle('hot', ok(v.cpuTemp) && v.cpuTemp >= A.cpuTemp);
    setText('cpuPower', int(v.cpuPower));
    setText('cpuClockP', dec(v.cpuClockP, 2));
    setText('cpuClockE', dec(v.cpuClockE, 2));
    const cores = Array.isArray(v.cpuCores) && v.cpuCores.length ? v.cpuCores : null;
    buildCores(cores ? cores.length : 16);
    coreBars.forEach((b, i) => {
      const val = cores && ok(cores[i]) ? cores[i] : 0;
      b.style.height = Math.max(2, Math.round(val)) + '%';
      b.style.background = i < pCount ? '#7cc4ff' : '#ffc46b';
      b.style.opacity = (0.5 + val / 200).toFixed(2);
    });

    // GPU
    setText('gpuLoad', int(v.gpuLoad));
    $('gpuLoad').parentElement.classList.toggle('wide', int(v.gpuLoad).length > 2);
    $('gpuRing').setAttribute('stroke-dasharray', ring(80, (v.gpuLoad || 0) / 100, 0.75));
    $('gpuPowRing').setAttribute('stroke-dasharray', ring(66, (v.gpuPower || 0) / (cfg.gpuPowerMaxW || 450), 0.75));
    setText('gpuTemp', int(v.gpuTemp));
    setText('gpuHotspot', int(v.gpuHotspot));
    $('gpuTemps').classList.toggle('hot', (ok(v.gpuTemp) && v.gpuTemp >= A.gpuTemp) || (ok(v.gpuHotspot) && v.gpuHotspot >= A.gpuHotspot));
    setText('gpuPower', int(v.gpuPower));
    setText('gpuClock', int(v.gpuClock));
    setText('gpuVram', dec(v.gpuVram, 1));
    const on = ok(v.gpuVram) ? Math.round(clamp01(v.gpuVram / (cfg.vramTotalGB || 24)) * VSEG) : 0;
    vramSegs.forEach((s, i) => s.classList.toggle('on', i < on));

    // Bandeau central
    setText('fps', int(v.fps));
    setText('ramUsed', dec(v.ramUsed, 1));
    const ramTot = cfg.ramTotalGB || 64;
    const ramP = ok(v.ramUsed) ? clamp01(v.ramUsed / ramTot) : 0;
    setText('ramPct', ok(v.ramUsed) ? Math.round(ramP * 100) + ' %' : DASH);
    $('ramFill').style.width = (ramP * 100).toFixed(1) + '%';
    $('ramFill').classList.toggle('hot', ramP >= 0.9);
    setText('netDown', dec(v.netDown, 1));
    setText('netUp', dec(v.netUp, 1));
  }

  function setStatus(okState, message, level) {
    const el = $('status');
    el.textContent = okState ? '' : (message || 'Capteurs indisponibles');
    el.classList.toggle('show', !okState);
    el.classList.toggle('info', !okState && level === 'info');
  }

  function applyConfig(c) {
    cfg = { ...cfg, ...c };
    setText('title', cfg.title);
    setText('cpuName', cfg.cpuName);
    setText('gpuName', cfg.gpuName);
    setText('vramTotal', '/' + cfg.vramTotalGB + ' Go');
    setText('ramTotal', String(cfg.ramTotalGB));
    setText('ramMax', cfg.ramTotalGB + ' Go');
    document.body.classList.toggle('eco', cfg.performance === 'eco');
    setBackground(cfg.background);
    if (cfg.demo) startDemo(); else stopDemo();
  }

  // ------------------------------------------------ fond "planets" : orbites
  // Ellipses vues en perspective autour de l'etoile (960, 292). Une planete passe
  // derriere l'etoile sur la moitie haute de son orbite et devant sur la moitie basse.
  const ORBITS = [
    { cls: 'p-ice', a: 110, b: 24, period: 14, phase: 0.3 },
    { cls: 'p-rust', a: 170, b: 36, period: 22, phase: 2.2 },
    { cls: 'p-teal', a: 240, b: 50, period: 33, phase: 1.2 },
    { cls: 'p-giant', a: 420, b: 82, period: 55, phase: 4.1 },
    { cls: 'p-violet', a: 700, b: 128, period: 90, phase: 5.3 },
  ];
  const CX = 960, CY = 150;
  const planets = ORBITS.map((o) => ({ ...o, el: document.querySelector('.' + o.cls) }));
  let orbitRaf = 0;
  function orbitFrame(t) {
    const speed = cfg.performance === 'eco' ? 0.5 : 1;
    for (const p of planets) {
      if (!p.el) continue;
      const ang = p.phase + (t / 1000) * speed * (2 * Math.PI / p.period);
      const c = Math.cos(ang), sn = Math.sin(ang);
      const x = CX + p.a * c, y = CY + p.b * sn;
      const depth = (sn + 1) / 2;              // 0 = au fond, 1 = devant
      const scale = 0.72 + 0.38 * depth;
      p.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`;
      p.el.style.zIndex = sn < 0 ? '1' : '3';
      p.el.style.opacity = (0.55 + 0.45 * depth).toFixed(2);
      p.el.style.setProperty('--lx', (c * 22).toFixed(0) + '%'); // eclairage cote etoile
    }
    orbitRaf = requestAnimationFrame(orbitFrame);
  }
  // ------------------------------- planetes geantes en orbite autour du trou noir
  // Elles tournent autour du centre du trou noir (960, 1210) : elles montent au
  // centre de l'ecran puis replongent derriere les panneaux sur les cotes.
  const BH = { x: 960, y: 1210 };
  const GIANTS = [
    { kind: 'jupiter', r: 1150, size: 64, period: 150, a0: -9 },
    { kind: 'saturn',  r: 1085, size: 50, period: 120, a0: 10, tilt: -16 },
    { kind: 'ice',     r: 1195, size: 36, period: 180, a0: -26, tilt: 72 },
    { kind: 'violet',  r: 1060, size: 30, period: 100, a0: 28, tilt: -24 },
    { kind: 'rock',    r: 1120, size: 16, period: 90, a0: 3 },
  ];
  const SPAN = 36; // la planete parcourt -36deg -> +36deg puis revient de l'autre cote
  const giantEls = GIANTS.map((g) => {
    const el = document.createElement('div');
    el.className = 'giant g-' + g.kind;
    el.style.setProperty('--d', g.size + 'px');
    el.style.setProperty('--tilt', (g.tilt || 0) + 'deg');
    el.innerHTML = (g.tilt !== undefined ? '<i class="ring back"></i>' : '') + '<b class="ball"></b>' + (g.tilt !== undefined ? '<i class="ring front"></i>' : '');
    $('bigstars').appendChild(el);
    return el;
  });
  function giantFrame(t) {
    const speed = cfg.performance === 'eco' ? 0.5 : 1;
    GIANTS.forEach((g, i) => {
      const deg = ((g.a0 + SPAN + (t / 1000) * speed * (2 * SPAN / g.period)) % (2 * SPAN)) - SPAN;
      const rad = deg * Math.PI / 180;
      const x = BH.x + g.r * Math.sin(rad), y = BH.y - g.r * Math.cos(rad);
      const edge = Math.abs(deg) / SPAN;
      const fade = edge > 0.85 ? (1 - edge) / 0.15 : 1;
      const el = giantEls[i];
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.opacity = fade.toFixed(2);
      // eclairage : la lumiere vient du disque d'accretion, sous la planete
      el.style.setProperty('--lx', (-Math.sin(rad) * 30).toFixed(0) + '%');
    });
    requestAnimationFrame(giantFrame);
  }
  requestAnimationFrame(giantFrame);

  // ---------------------------- fond "station" : feux de position sur la coque
  // Disposes sur des paralleles de la sphere (centre 960, 1296 ; rayon 1100).
  (function buildStationLights() {
    const box = $('stLights');
    if (!box) return;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const colors = ['#ffd27a', '#ffffff', '#9fd0ff', '#ff8a6a'];
    const html = [];
    for (let k = 0; k < 70; k++) {
      const depth = 6 + rnd() * 120;                 // distance sous le bord (px)
      const ang = (rnd() * 2 - 1) * 0.62;            // radians autour du sommet
      const r = 1100 - depth;
      const x = 1100 + r * Math.sin(ang), y = 1100 - r * Math.cos(ang);
      const c = colors[Math.floor(rnd() * colors.length)];
      const steady = rnd() < 0.45;
      html.push(`<i class="${steady ? 'steady' : ''}" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;--c:${c};--t:${(1.5 + rnd() * 3).toFixed(1)}s;--dl:${(-rnd() * 4).toFixed(1)}s"></i>`);
    }
    box.innerHTML = html.join('');
  })();

  function setBackground(name) {
    const bg = ['orbit', 'planets', 'blackhole', 'station'].includes(name) ? name : 'station';
    document.body.classList.remove('bg-orbit', 'bg-planets', 'bg-blackhole', 'bg-station');
    document.body.classList.add('bg-' + bg);
    cancelAnimationFrame(orbitRaf);
    if (bg === 'planets') orbitRaf = requestAnimationFrame(orbitFrame);
  }

  // -------------------------------------------- demo (memes valeurs que la maquette)
  let demoTimer = null, demo = null;
  function startDemo() {
    if (demoTimer) return;
    demo = {
      cpuLoad: 41, cpuTemp: 63, cpuPower: 124, cpuClockP: 5.3, cpuClockE: 4.2,
      gpuLoad: 97, gpuTemp: 58, gpuPower: 382, gpuClock: 2745, gpuVram: 14.2,
      ramUsed: 21.4, fps: 144, netDown: 84.2, netUp: 6.1,
      cpuCores: Array.from({ length: 16 }, (_, i) => (i < 8 ? 40 + Math.random() * 50 : 15 + Math.random() * 40)),
    };
    const J = (v, a, lo, hi) => Math.max(lo, Math.min(hi, v + (Math.random() * 2 - 1) * a));
    const step = () => {
      const s = demo;
      Object.assign(s, {
        cpuLoad: J(s.cpuLoad, 6, 8, 95), cpuTemp: J(s.cpuTemp, 1.4, 45, 86), cpuPower: J(s.cpuPower, 10, 60, 230),
        cpuClockP: J(s.cpuClockP, 0.08, 4.9, 5.4), cpuClockE: J(s.cpuClockE, 0.06, 3.9, 4.2),
        gpuLoad: J(s.gpuLoad, 2, 80, 100), gpuTemp: J(s.gpuTemp, 0.8, 52, 72), gpuPower: J(s.gpuPower, 14, 300, 450),
        gpuClock: J(s.gpuClock, 25, 2600, 2820), gpuVram: J(s.gpuVram, 0.1, 13, 16), ramUsed: J(s.ramUsed, 0.15, 20, 24),
        fps: J(s.fps, 6, 110, 170), netDown: J(s.netDown, 14, 2, 240), netUp: J(s.netUp, 1.5, 0.4, 14),
        cpuCores: s.cpuCores.map((x) => J(x, 14, 5, 100)),
      });
      s.gpuHotspot = s.gpuTemp + 11;
      render(s);
    };
    step();
    demoTimer = setInterval(step, 1000);
  }
  function stopDemo() { clearInterval(demoTimer); demoTimer = null; }

  // -------------------------------------------------------------- demarrage
  buildCores(16);
  render({});
  fit();
  const reveal = () => requestAnimationFrame(() => stage.classList.add('ready'));
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(reveal);

  if (bridge) {
    bridge.onConfig(applyConfig);
    bridge.onLayout((l) => { layout = l; fit(); });
    bridge.onSensors((u) => {
      if (cfg.demo || u.source === 'demo') { setStatus(true); return; }
      setStatus(u.ok && !u.hint, u.hint || u.message, u.hint ? u.hintLevel : 'warn');
      if (u.ok && u.values) render(u.values);
    });
    bridge.getConfig().then(applyConfig).catch(() => {});
  } else {
    // Apercu navigateur : ?rotate=90 pour tester la rotation
    const q = new URLSearchParams(location.search);
    layout.rotate = parseInt(q.get('rotate') || '0', 10);
    if (q.get('eco')) cfg.performance = 'eco';
    if (q.get('bg')) cfg.background = q.get('bg');
    if (q.get('shot')) { document.body.classList.add('shot'); stage.classList.add('ready'); }
    fit();
    applyConfig({});
  }
})();
