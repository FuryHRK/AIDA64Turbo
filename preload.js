'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('orbit', {
  onSensors: (cb) => ipcRenderer.on('sensors', (_e, d) => cb(d)),
  onConfig: (cb) => ipcRenderer.on('config', (_e, d) => cb(d)),
  onLayout: (cb) => ipcRenderer.on('layout', (_e, d) => cb(d)),
  getConfig: () => ipcRenderer.invoke('config:get'),
  diagSnapshot: () => ipcRenderer.invoke('diag:snapshot'),
});
