'use strict';
// Source AIDA64 : lance aida-reader.ps1 (PowerShell, fourni avec Windows) et lit
// une ligne de capteurs par seconde. Aucune dependance native.

const { spawn } = require('child_process');
const path = require('path');
const { EventEmitter } = require('events');

const ENTRY_RE = /<(\w+)>\s*<id>([\s\S]*?)<\/id>\s*<label>([\s\S]*?)<\/label>\s*<value>([\s\S]*?)<\/value>\s*<\/\1>/g;

function unescapeXml(s) {
  return s
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function toNumber(text) {
  if (text == null) return null;
  const m = String(text).replace(',', '.').match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}

/** Parse le contenu "XML partiel" d'AIDA64 en liste de capteurs bruts. */
function parseAidaXml(xml) {
  const out = [];
  ENTRY_RE.lastIndex = 0;
  let m;
  while ((m = ENTRY_RE.exec(xml))) {
    const text = unescapeXml(m[4].trim());
    out.push({
      group: m[1],
      id: unescapeXml(m[2].trim()),
      label: unescapeXml(m[3].trim()),
      text,
      value: toNumber(text),
    });
  }
  return out;
}

function scriptPath() {
  // Dans l'app packagee, le .ps1 est extrait hors de l'archive asar.
  return path.join(__dirname, 'aida-reader.ps1').replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
}

class Aida64Source extends EventEmitter {
  constructor({ intervalMs = 1000 } = {}) {
    super();
    this.name = 'aida64';
    this.intervalMs = intervalMs;
    this.child = null;
    this.buf = '';
    this.stopped = false;
    this.mode = null; // 'shm' | 'reg' | null
  }

  start() {
    if (process.platform !== 'win32') {
      this.emit('status', { ok: false, message: 'AIDA64 : Windows uniquement' });
      return;
    }
    this.stopped = false;
    this._spawn();
  }

  _spawn() {
    const args = [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', scriptPath(),
      '-IntervalMs', String(this.intervalMs),
      '-ParentPid', String(process.pid),
    ];
    this.child = spawn('powershell.exe', args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', (chunk) => this._onData(chunk));
    this.child.stderr.on('data', () => {});
    this.child.on('error', (err) => this.emit('status', { ok: false, message: 'PowerShell introuvable : ' + err.message }));
    this.child.on('exit', () => {
      this.child = null;
      if (!this.stopped) setTimeout(() => !this.stopped && this._spawn(), 3000);
    });
  }

  _onData(chunk) {
    this.buf += chunk;
    let idx;
    while ((idx = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, idx).trim();
      this.buf = this.buf.slice(idx + 1);
      if (line) this._onLine(line);
    }
    if (this.buf.length > 4 * 1024 * 1024) this.buf = '';
  }

  _onLine(line) {
    if (line === 'NONE') {
      this.mode = null;
      this.emit('status', { ok: false, message: 'AIDA64 introuvable (lancé ? mémoire partagée activée ?)' });
      return;
    }
    const kind = line.slice(0, 3);
    const sensors = parseAidaXml(line.slice(4));
    this.mode = kind === 'SHM' ? 'shm' : 'reg';
    if (!sensors.length) {
      this.emit('status', { ok: false, message: 'AIDA64 : aucun capteur exporté' });
      return;
    }
    this.emit('status', { ok: true, message: 'AIDA64 (' + (this.mode === 'shm' ? 'mémoire partagée' : 'registre') + ')' });
    this.emit('sensors', sensors);
  }

  stop() {
    this.stopped = true;
    if (this.child) { try { this.child.kill(); } catch (_) {} }
    this.child = null;
  }
}

module.exports = { Aida64Source, parseAidaXml };
