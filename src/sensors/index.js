'use strict';
// Choisit la source de capteurs et publie un instantane par seconde.
// source = "auto"   : HWiNFO64, sinon capteurs integres (LHM), puis AIDA64, puis LHM externe
//          "hwinfo" | "lhmlib" | "aida64" | "lhm" | "demo"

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
    if (want === 'auto' || want === 'hwinfo' || want === 'lhmlib') {
      const mode = want === 'hwinfo' ? 'hwinfo' : want === 'lhmlib' ? 'lhm' : 'auto';
      this.sources.push(new EmbeddedSource({ intervalMs: this.cfg.intervalMs, mode }));
    }
    if (want === 'auto' || want === 'aida64') this.sources.push(new Aida64Source({ intervalMs: this.cfg.intervalMs }));
    if (want === 'auto' || want === 'lhm') this.sources.push(new LhmSource({ url: this.cfg.lhmUrl, intervalMs: this.cfg.intervalMs }));
    for (const s of this.sources) {
      s.on('sensors', (list, kind) => { this.last[s.name] = { at: Date.now(), sensors: list, kind: kind || s.name }; });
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
      if (l && now - l.at < STALE_MS) return { name: s.name, kind: l.kind, sensors: l.sensors };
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
    const { values, used } = mapSensors(a.kind, a.sensors, this.cfg);
    const src = this.sources.find((s) => s.name === a.name);
    const meta = (src && src.meta) || {};
    let hint = null, hintLevel = 'warn';
    if (a.kind === 'lhmlib' && meta.hwinfo === 'stale') {
      // HWiNFO tournait mais sa memoire partagee s'est arretee (version gratuite : 12 h).
      hint = 'HWiNFO en pause · capteurs intégrés';
      hintLevel = 'info';
    } else if (a.kind === 'lhmlib' && values.cpuTemp == null) {
      if (meta.admin === false) hint = 'Températures CPU : relancer avec les droits administrateur';
      else if (meta.pawnio === false) hint = 'Températures CPU : pilote PawnIO non installé';
    }
    this.lastMapped = { source: a.kind, values, used, raw: a.sensors, meta, hint };
    this.emit('update', { source: a.kind, ok: true, message: (this.status[a.name] || {}).message, hint, hintLevel, meta, values });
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
