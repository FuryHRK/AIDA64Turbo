'use strict';
// Compile sensor-helper/OrbitSensors.cs -> bin/sensors/OrbitSensors.exe
// Windows : csc.exe du .NET Framework 4 (fourni avec Windows). Linux/macOS : mono (mcs).

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'bin', 'sensors');
const SRC = path.join(ROOT, 'sensor-helper', 'OrbitSensors.cs');
const LIB = path.join(OUT, 'LibreHardwareMonitorLib.dll');

if (!fs.existsSync(LIB)) { console.error('Lancer d\'abord : node tools/fetch-deps.js'); process.exit(1); }

const common = ['-target:exe', '-platform:x64', '-optimize+', `-out:${path.join(OUT, 'OrbitSensors.exe')}`, `-r:${LIB}`, '-r:System.Core.dll', SRC];
if (process.platform === 'win32') {
  const csc = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  execFileSync(csc, ['-nologo', ...common], { stdio: 'inherit' });
} else {
  execFileSync('mcs', ['-langversion:5', '-sdk:4.7.2', ...common], { stdio: 'inherit' });
}
fs.copyFileSync(path.join(ROOT, 'sensor-helper', 'OrbitSensors.exe.config'), path.join(OUT, 'OrbitSensors.exe.config'));
console.log('✓ bin/sensors/OrbitSensors.exe');
