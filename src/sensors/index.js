'use strict';
// Choisit la source de capteurs et publie un instantane par seconde.
// source = "auto"   : capteurs integres (gratuit), puis AIDA64, puis LHM externe
//          "lhmlib" | "aida64" | "lhm" | "demo"

const { EventEmitter } = require('events');
const { Aida64Source } = require('./aida64');
const { EmbeddedSource } = require('./embedded');
const { LhmSource } = require('./lhm');
const { mapSensors } = require('./mapper');

const STALE_MS = 3500;

class SensorHub extends EventEmitter {
  constructor(cfg) {
    super();
    this.cfg = cfg;
    this.sources = [];
    this.last = {}; // name -> { at, sensors }
    this.status = {}; // name -> { ok, message }
    this.timer = null;
  }

  start() {
    const want = this.cfg.source || 'auto';
    if (want === 'demo') {
      this.timer = setInterval(() => this.emit('update', { source: 'demo', ok: true, message: 'Mode démo', values: null }), 1000);
      return;
    }
    if (want === 'auto' || want === 'lhmlib') this.sources.push(new EmbeddedSource({ intervalMs: this.cfg.intervalMs }));
    if (want === 'auto' || want === 'aida64') this.sources.push(new Aida64Source({ intervalMs: this.cfg.intervalMs }));
    if (want === 'auto' || want === 'lhm') this.sources.push(new LhmSource({ url: this.cfg.lhmUrl, intervalMs: this.cfg.intervalMs }));
    for (const s of this.sources) {
      s.on('sensors', (list) => { this.last[s.name] = { at: Date.now(), sensors: list }; });
      s.on('status', (st) => { this.status[s.name] = st; });
      s.start();
    }
    this.timer = setInterval(() => this._publish(), this.cfg.intervalMs);
  }

  /** Source active = la premiere (par priorite) qui a des donnees fraiches. */
  active() {
    const now = Date.now();
    for (const s of this.sources) {
      const l = this.last[s.name];
      if (l && now - l.at < STALE_MS) return { name: s.name, sensors: l.sensors };
    }
    return null;
  }

  _publish() {
    const a = this.active();
    if (!a) {
      const msgs = this.sources.map((s) => (this.status[s.name] || {}).message).filter(Boolean);
      this.emit('update', { source: null, ok: false, message: msgs[0] || 'En attente des capteurs…', values: null });
      return;
    }
    const { values, used } = mapSensors(a.name, a.sensors, this.cfg);
    const src = this.sources.find((s) => s.name === a.name);
    const meta = (src && src.meta) || {};
    let hint = null;
    if (a.name === 'lhmlib' && values.cpuTemp == null) {
      if (meta.admin === false) hint = 'Températures CPU : relancer avec les droits administrateur';
      else if (meta.pawnio === false) hint = 'Températures CPU : pilote PawnIO non installé';
    }
    this.lastMapped = { source: a.name, values, used, raw: a.sensors, meta, hint };
    this.emit('update', { source: a.name, ok: true, message: (this.status[a.name] || {}).message, hint, meta, values });
  }

  /** Pour la fenetre de diagnostic. */
  snapshot() {
    return this.lastMapped || { source: null, values: {}, used: {}, raw: [] };
  }

  stop() {
    clearInterval(this.timer);
    this.sources.forEach((s) => s.stop());
    this.sources = [];
  }
}

module.exports = { SensorHub };
