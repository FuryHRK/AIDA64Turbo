'use strict';
// Source de repli : LibreHardwareMonitor (Options > Remote Web Server > Run).
// Lit http://localhost:8085/data.json une fois par seconde.

const { EventEmitter } = require('events');

function parseValue(text) {
  if (text == null) return { value: null, unit: '' };
  const s = String(text).trim();
  const m = s.replace(',', '.').match(/^(-?\d+(?:\.\d+)?)\s*(.*)$/);
  if (!m) return { value: null, unit: '' };
  return { value: parseFloat(m[1]), unit: m[2] || '' };
}

/** Aplati l'arbre JSON de LHM en liste de capteurs bruts. */
function flattenLhm(root) {
  const out = [];
  const walk = (node, trail) => {
    const kids = node.Children || [];
    const here = node.Text ? trail.concat(node.Text) : trail;
    if (!kids.length && node.Value != null && node.Value !== '') {
      const { value, unit } = parseValue(node.Value);
      out.push({
        group: node.Type || (trail[trail.length - 1] || ''),
        id: node.SensorId || here.join(' / '),
        label: here.slice(2).join(' / '),
        text: String(node.Value),
        value,
        unit,
      });
      return;
    }
    kids.forEach((k) => walk(k, here));
  };
  walk(root, []);
  return out;
}

class LhmSource extends EventEmitter {
  constructor({ url = 'http://localhost:8085/data.json', intervalMs = 1000 } = {}) {
    super();
    this.name = 'lhm';
    this.url = url;
    this.intervalMs = intervalMs;
    this.timer = null;
    this.busy = false;
  }

  start() {
    const tick = async () => {
      if (this.busy) return;
      this.busy = true;
      try {
        const ctrl = new AbortController();
        const to = setTimeout(() => ctrl.abort(), 2500);
        const res = await fetch(this.url, { signal: ctrl.signal, cache: 'no-store' });
        clearTimeout(to);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const sensors = flattenLhm(await res.json());
        if (!sensors.length) throw new Error('aucun capteur');
        this.emit('status', { ok: true, message: 'LibreHardwareMonitor' });
        this.emit('sensors', sensors);
      } catch (err) {
        this.emit('status', { ok: false, message: 'LibreHardwareMonitor injoignable (' + this.url + ')' });
      } finally {
        this.busy = false;
      }
    };
    tick();
    this.timer = setInterval(tick, this.intervalMs);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }
}

module.exports = { LhmSource, flattenLhm };
