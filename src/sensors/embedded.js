'use strict';
// Source principale : OrbitSensors.exe. Il lit HWiNFO64 (memoire partagee) quand
// HWiNFO tourne, sinon LibreHardwareMonitorLib embarquee ; + IPS via RivaTuner.
// Une ligne JSON par seconde sur stdout.

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');

const UNITS = { Throughput: 'B/s', SmallData: 'MB', Data: 'GB', Clock: 'MHz', Temperature: '°C', Power: 'W', Load: '%' };

function helperPath() {
  const candidates = [
    process.resourcesPath && path.join(process.resourcesPath, 'sensors', 'OrbitSensors.exe'),
    path.join(__dirname, '..', '..', 'bin', 'sensors', 'OrbitSensors.exe'),
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || candidates[candidates.length - 1];
}

function fpsEntry(msg) {
  return typeof msg.fps === 'number'
    ? [{ group: 'Fps', id: 'rtss/fps', label: `RivaTuner / Fps / ${msg.fpsApp || ''}`, text: `${msg.fps} FPS`, value: msg.fps, unit: 'FPS' }]
    : [];
}

/** Lectures HWiNFO -> capteurs bruts. */
function hwinfoToRaw(msg) {
  const out = (msg.readings || []).map((r) => ({
    group: r.type,
    id: `${r.sensor} / ${r.label}`,
    label: `${r.sensor} / ${r.label}`,
    sensor: r.sensor,
    name: r.label,
    text: r.value == null ? '' : `${r.value} ${r.unit || ''}`.trim(),
    value: typeof r.value === 'number' ? r.value : null,
    unit: r.unit || '',
  }));
  return out.concat(fpsEntry(msg));
}

/** Convertit la sortie LHM du helper au format "capteurs bruts" partage avec LHM. */
function toRaw(msg) {
  const out = (msg.sensors || []).map((s) => ({
    group: s.type,
    id: s.id,
    label: `${s.hw} / ${s.type} / ${s.name}`,
    text: s.value == null ? '' : `${s.value} ${UNITS[s.type] || ''}`.trim(),
    value: typeof s.value === 'number' ? s.value : null,
    unit: UNITS[s.type] || '',
  }));
  return out.concat(fpsEntry(msg));
}

class EmbeddedSource extends EventEmitter {
  /** mode : 'auto' (HWiNFO puis LHM), 'hwinfo' (HWiNFO seul) ou 'lhm' (LHM seul) */
  constructor({ intervalMs = 1000, mode = 'auto' } = {}) {
    super();
    this.name = 'embedded';
    this.mode = mode;
    this.currentSrc = null; // 'hwinfo' | 'lhmlib'
    this.intervalMs = intervalMs;
    this.child = null;
    this.buf = '';
    this.stopped = false;
    this.meta = { admin: null, pawnio: null, warning: null, hwinfo: null };
    this.lastErr = '';
  }

  start() {
    if (process.platform !== 'win32') {
      this.emit('status', { ok: false, message: 'Capteurs intégrés : Windows uniquement' });
      return;
    }
    this.stopped = false;
    this._spawn();
  }

  _spawn() {
    const exe = helperPath();
    if (!fs.existsSync(exe)) {
      this.emit('status', { ok: false, message: 'OrbitSensors.exe introuvable' });
      return;
    }
    const args = ['--interval', String(this.intervalMs), '--parent', String(process.pid)];
    if (this.mode === 'lhm') args.push('--no-hwinfo');
    if (this.mode === 'hwinfo') args.push('--hwinfo-only');
    this.child = spawn(exe, args, {
      windowsHide: true, cwd: path.dirname(exe), stdio: ['ignore', 'pipe', 'pipe'],
    });
    this.child.stdout.setEncoding('utf8');
    this.child.stderr.setEncoding('utf8');
    this.child.stdout.on('data', (c) => this._onData(c));
    this.child.stderr.on('data', (c) => { this.lastErr = (this.lastErr + c).slice(-2000); });
    this.child.on('error', (err) => this.emit('status', { ok: false, message: 'Capteurs intégrés : ' + err.message }));
    this.child.on('exit', (code) => {
      this.child = null;
      if (this.stopped) return;
      const fatal = /FATAL ([^\r\n]+)/.exec(this.lastErr);
      this.emit('status', { ok: false, message: 'Capteurs intégrés arrêtés' + (fatal ? ' : ' + fatal[1].slice(0, 120) : ` (code ${code})`) });
      setTimeout(() => !this.stopped && this._spawn(), 5000);
    });
  }

  _onData(chunk) {
    this.buf += chunk;
    let i;
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, i).trim();
      this.buf = this.buf.slice(i + 1);
      if (!line.startsWith('{')) continue;
      try {
        const msg = JSON.parse(line);
        this.meta = { admin: !!msg.admin, pawnio: !!msg.pawnio, warning: msg.warning || null, hwinfo: msg.hwinfo || null };
        if (msg.src === 'hwinfo') {
          this.currentSrc = 'hwinfo';
          this.emit('status', { ok: true, message: 'HWiNFO64' });
          this.emit('sensors', hwinfoToRaw(msg), 'hwinfo');
        } else if (msg.src === 'lhm') {
          this.currentSrc = 'lhmlib';
          this.emit('status', { ok: true, message: 'Capteurs intégrés (LibreHardwareMonitor)' });
          this.emit('sensors', toRaw(msg), 'lhmlib');
        } else {
          this.currentSrc = null;
          this.emit('status', { ok: false, message: msg.hwinfo === 'stale'
            ? 'HWiNFO : mémoire partagée arrêtée (limite 12 h de la version gratuite ?)'
            : 'HWiNFO64 introuvable (lancé ? « Shared Memory Support » activé ?)' });
        }
      } catch (_) { /* ligne incomplete */ }
    }
    if (this.buf.length > 4 * 1024 * 1024) this.buf = '';
  }

  stop() {
    this.stopped = true;
    if (this.child) { try { this.child.kill(); } catch (_) {} }
    this.child = null;
  }
}

module.exports = { EmbeddedSource, toRaw, hwinfoToRaw };
