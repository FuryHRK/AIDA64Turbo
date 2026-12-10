'use strict';
// Telecharge les dependances binaires (non versionnees dans git) :
//  - LibreHardwareMonitorLib 0.9.6 et ses dependances .NET Framework (NuGet) -> bin/sensors/
//  - PawnIO_setup.exe (pilote signe, redistribuable tel quel)              -> vendor/
// Usage : node tools/fetch-deps.js

const fs = require('fs');
const path = require('path');
const https = require('https');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const SENSORS = path.join(ROOT, 'bin', 'sensors');
const VENDOR = path.join(ROOT, 'vendor');

// [paquet, version, dossier de la DLL dans le .nupkg]
const PACKAGES = [
  ['LibreHardwareMonitorLib', '0.9.6', 'runtimes/win-x64/lib/net472/'],
  ['DiskInfoToolkit', '1.1.2', 'lib/net472/'],
  ['BlackSharp.Core', '1.0.7', 'lib/net472/'],
  ['HidSharp', '2.6.4', 'lib/netstandard2.0/'],
  ['RAMSPDToolkit-NDD', '1.4.2', 'lib/net472/'],
  ['System.Memory', '4.6.3', 'lib/net462/'],
  ['System.Buffers', '4.6.1', 'lib/net462/'],
  ['System.Numerics.Vectors', '4.6.1', 'lib/net462/'],
  ['System.Runtime.CompilerServices.Unsafe', '6.1.2', 'lib/net462/'],
  ['System.CodeDom', '10.0.0', 'lib/net462/'],
  ['System.Threading.AccessControl', '10.0.3', 'lib/net462/'],
  ['System.Security.AccessControl', '6.0.0', 'lib/net461/'],
  ['System.Security.Principal.Windows', '5.0.0', 'lib/net461/'],
  ['System.Security.Claims', '4.3.0', 'lib/net46/'],
];
const PAWNIO_URL = 'https://github.com/namazso/PawnIO.Setup/releases/latest/download/PawnIO_setup.exe';

function get(url, redirects = 5) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'orbit-dashboard-build' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
        res.resume();
        return resolve(get(new URL(res.headers.location, url).toString(), redirects - 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(url + ' -> HTTP ' + res.statusCode)); }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    }).on('error', reject);
  });
}

// Lecteur ZIP minimal (repertoire central), suffisant pour les .nupkg.
function unzipEntries(buf) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error('zip invalide');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = [];
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    out.push({
      name,
      read: () => {
        const lnlen = buf.readUInt16LE(local + 26), lxlen = buf.readUInt16LE(local + 28);
        const data = buf.subarray(local + 30 + lnlen + lxlen, local + 30 + lnlen + lxlen + csize);
        return method === 8 ? zlib.inflateRawSync(data) : Buffer.from(data);
      },
    });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

(async () => {
  fs.mkdirSync(SENSORS, { recursive: true });
  fs.mkdirSync(VENDOR, { recursive: true });
  for (const [id, ver, dir] of PACKAGES) {
    const url = `https://api.nuget.org/v3-flatcontainer/${id.toLowerCase()}/${ver}/${id.toLowerCase()}.${ver}.nupkg`;
    const entries = unzipEntries(await get(url)).filter((e) => e.name.startsWith(dir) && e.name.endsWith('.dll'));
    if (!entries.length) throw new Error(`${id} ${ver} : aucune DLL dans ${dir}`);
    for (const e of entries) fs.writeFileSync(path.join(SENSORS, path.basename(e.name)), e.read());
    console.log(`✓ ${id} ${ver}`);
  }
  fs.writeFileSync(path.join(VENDOR, 'PawnIO_setup.exe'), await get(PAWNIO_URL));
  console.log('✓ PawnIO_setup.exe');
})().catch((err) => { console.error('✗', err.message); process.exit(1); });
