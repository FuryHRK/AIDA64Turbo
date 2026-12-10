'use strict';
// Assemble le dossier de distribution Windows et son zip :
//   release/Orbit-Dashboard-<version>-win-x64/{app, scripts, Installer.cmd, ...}
// Prerequis : npm run fetch-deps && npm run build:helper && npm run build:win

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const pkg = require(path.join(ROOT, 'package.json'));
const NAME = `Orbit-Dashboard-${pkg.version}-win-x64`;
const OUT = path.join(ROOT, 'release', NAME);
const UNPACKED = path.join(ROOT, 'dist', 'win-unpacked');

async function setExeIcon(exe, ico) {
  const ResEdit = await import('resedit');
  const PE = await import('pe-library');
  const pe = PE.NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true });
  const res = PE.NtExecutableResource.from(pe);
  const icon = ResEdit.Data.IconFile.from(fs.readFileSync(ico));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const gid = groups.length ? groups[0].id : 1;
  const lang = groups.length ? groups[0].lang : 1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, gid, lang, icon.icons.map((i) => i.data));
  for (const vi of ResEdit.Resource.VersionInfo.fromEntries(res.entries)) {
    vi.setStringValues({ lang: 1033, codepage: 1200 }, {
      FileDescription: 'Orbit Dashboard', ProductName: 'Orbit Dashboard', CompanyName: 'Orbit',
      OriginalFilename: 'Orbit Dashboard.exe', InternalName: 'Orbit Dashboard',
    });
    const [a, b, c] = pkg.version.split('.').map(Number);
    vi.setFileVersion(a, b, c, 0, 1033);
    vi.setProductVersion(a, b, c, 0, 1033);
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(pe);
  fs.writeFileSync(exe, Buffer.from(pe.generate()));
}

(async () => {
  const exe = path.join(UNPACKED, 'Orbit Dashboard.exe');
  if (!fs.existsSync(exe)) throw new Error('Lancer d\'abord : npm run build:win');
  if (!fs.existsSync(path.join(UNPACKED, 'resources', 'sensors', 'OrbitSensors.exe'))) throw new Error('OrbitSensors.exe absent : npm run fetch-deps && npm run build:helper');
  const pawn = path.join(ROOT, 'vendor', 'PawnIO_setup.exe');
  if (!fs.existsSync(pawn)) throw new Error('PawnIO_setup.exe absent : npm run fetch-deps');

  await setExeIcon(exe, path.join(ROOT, 'assets', 'icon.ico'));

  fs.rmSync(path.join(ROOT, 'release'), { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  fs.cpSync(UNPACKED, path.join(OUT, 'app'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'packaging', 'scripts'), path.join(OUT, 'scripts'), { recursive: true });
  fs.copyFileSync(pawn, path.join(OUT, 'scripts', 'PawnIO_setup.exe'));
  for (const f of ['Installer.cmd', 'Desinstaller.cmd']) fs.copyFileSync(path.join(ROOT, 'packaging', f), path.join(OUT, f));
  fs.copyFileSync(path.join(ROOT, 'README.md'), path.join(OUT, 'LISEZMOI.md'));
  fs.copyFileSync(path.join(ROOT, 'THIRD-PARTY-NOTICES.md'), path.join(OUT, 'THIRD-PARTY-NOTICES.md'));
  fs.cpSync(path.join(ROOT, 'docs'), path.join(OUT, 'docs'), { recursive: true });

  const zip = path.join(ROOT, 'release', NAME + '.zip');
  if (process.platform === 'win32') {
    execFileSync('powershell.exe', ['-NoProfile', '-Command', `Compress-Archive -Path '${OUT}' -DestinationPath '${zip}' -Force`], { stdio: 'inherit' });
  } else {
    execFileSync('zip', ['-qr9', zip, NAME], { cwd: path.join(ROOT, 'release'), stdio: 'inherit' });
  }
  console.log('✓', path.relative(ROOT, zip));
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
