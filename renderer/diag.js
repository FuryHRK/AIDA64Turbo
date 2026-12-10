'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const LABELS = {
    cpuLoad: 'CPU charge (%)', cpuTemp: 'CPU température (°C)', cpuPower: 'CPU package (W)',
    cpuClockP: 'P-cores (GHz)', cpuClockE: 'E-cores (GHz)', cpuCores: 'Charge par cœur',
    gpuLoad: 'GPU charge (%)', gpuTemp: 'GPU température (°C)', gpuHotspot: 'GPU hotspot (°C)',
    gpuPower: 'GPU puissance (W)', gpuClock: 'GPU core (MHz)', gpuVram: 'VRAM (Go)',
    ramUsed: 'RAM utilisée (Go)', netDown: 'Réseau ↓ (Mb/s)', netUp: 'Réseau ↑ (Mb/s)', fps: 'IPS',
  };
  let last = null;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const fmt = (v) => Array.isArray(v) ? v.map((x) => (x == null ? '—' : Math.round(x))).join(' ') : (v == null ? '—' : (Math.round(v * 100) / 100));

  function draw() {
    if (!last) return;
    const m = last.meta || {};
    const extra = (last.source === 'lhmlib' || last.source === 'hwinfo')
      ? ` — HWiNFO : ${({ ok: 'actif', absent: 'absent', stale: 'en pause', off: 'désactivé' })[m.hwinfo] || '?'} — Admin : ${m.admin ? 'oui' : 'non'} — PawnIO : ${m.pawnio ? 'installé' : 'absent'}${m.warning ? ' — ' + m.warning : ''}${last.hint ? ' — ' + last.hint : ''}`
      : '';
    $('info').textContent = `Source : ${last.source || 'aucune'} — ${last.status || ''}${extra} — Configuration : ${last.configFile}`;
    $('mapped').tBodies[0].innerHTML = Object.keys(LABELS).map((k) => {
      const v = last.values ? last.values[k] : null;
      const miss = v == null || (Array.isArray(v) && !v.length);
      return `<tr><td>${LABELS[k]}</td><td class="${miss ? 'miss' : ''}">${miss ? 'non trouvé' : esc(fmt(v))}</td><td>${esc((last.used || {})[k] || (k === 'cpuCores' ? 'par thread / cœur' : ''))}</td></tr>`;
    }).join('');
    const f = $('filter').value.toLowerCase();
    $('raw').tBodies[0].innerHTML = (last.raw || [])
      .filter((s) => !f || (s.id + ' ' + s.label).toLowerCase().includes(f))
      .map((s) => `<tr><td>${esc(s.id)}</td><td>${esc(s.label)}</td><td>${esc(s.text)}</td><td>${esc(s.group)}</td></tr>`).join('');
  }

  async function refresh() {
    try { last = await window.orbit.diagSnapshot(); draw(); } catch (_) {}
  }
  $('filter').addEventListener('input', draw);
  $('copy').addEventListener('click', () => {
    const txt = (last.raw || []).map((s) => [s.id, s.label, s.text, s.group].join('\t')).join('\n');
    navigator.clipboard.writeText(txt);
    $('copy').textContent = 'Copié !';
    setTimeout(() => ($('copy').textContent = 'Copier tout'), 1500);
  });
  refresh();
  setInterval(refresh, 2000);
})();
