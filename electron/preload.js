'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('inkdown', {
  // Renderer-triggered actions handled by the main process.
  open: () => ipcRenderer.invoke('app:open'),
  openPath: (filePath) => ipcRenderer.invoke('app:openPath', filePath),
  save: () => ipcRenderer.invoke('app:save'),
  saveAs: () => ipcRenderer.invoke('app:saveAs'),
  rename: () => ipcRenderer.invoke('app:rename'),
  confirmDiscard: () => ipcRenderer.invoke('app:confirmDiscard'),

  // Resolve the absolute path of a file dropped onto the window (Electron 32+ API).
  getDroppedFilePath: (file) => {
    try { return webUtils.getPathForFile(file) || null; } catch { return null; }
  },

  // Copy text to the system clipboard via the main process (reliable in file://).
  copyText: (text) => ipcRenderer.send('clipboard:write', text),

  // Renderer -> main notifications.
  setTitle: (title) => ipcRenderer.send('title:update', title),
  setRepresentedFile: (filePath) => ipcRenderer.send('document:represented', filePath),
  setEdited: (edited) => ipcRenderer.send('document:edited', edited),

  // i18n: synchronous so the first paint is already in the right language.
  // Test harnesses answer 'i18n:get' via scripts/test-i18n-stub.js; the empty
  // fallback (keys shown as-is) only exists so a missing handler can't crash
  // the renderer at boot.
  i18n: () => {
    let res = null;
    try { res = ipcRenderer.sendSync('i18n:get'); } catch { /* no handler */ }
    return res && res.strings ? res : { locale: 'en', pref: 'system', strings: {}, version: '' };
  },
  setLanguage: (pref) => ipcRenderer.invoke('i18n:set', pref),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),

  // Main -> renderer events.
  onMenu: (cb) => ipcRenderer.on('menu', (_e, command) => cb(command)),
  onOpenPath: (cb) => ipcRenderer.on('open-path', (_e, payload) => cb(payload)),
  onSaved: (cb) => ipcRenderer.on('saved', (_e, payload) => cb(payload)),
  onLocaleChanged: (cb) => ipcRenderer.on('locale-changed', (_e, payload) => cb(payload)),
});
