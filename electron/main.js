'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, shell, nativeTheme, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const { STRINGS, resolveLocale, fmt } = require('./i18n');
const { createUpdater } = require('./updater');

const isDev = !app.isPackaged;

const MD_EXT = /\.(md|markdown|mdown|mkd|mdx|txt)$/i;

// ---------------------------------------------------------------------------
// Settings (language, updater state) + i18n
// ---------------------------------------------------------------------------

const settingsPath = path.join(app.getPath('userData'), 'settings.json');

function loadSettings() {
  try {
    const s = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    if (s && typeof s === 'object') return s;
  } catch { /* first run */ }
  return {};
}

let settings = loadSettings();

function patchSettings(patch) {
  settings = { ...settings, ...patch };
  try {
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
  } catch { /* ignore */ }
}

// Resolved once the app is ready (app.getLocale() needs that); INKDOWN_LANG
// overrides everything for tests and screenshots.
let locale = 'en';

function effectiveLocale() {
  return resolveLocale(process.env.INKDOWN_LANG || settings.language, app.getLocale());
}

function t(key) {
  return (STRINGS[locale] && STRINGS[locale][key]) || STRINGS.en[key] || key;
}

function applyLocale() {
  locale = effectiveLocale();
  buildMenu();
  for (const win of allWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('locale-changed', i18nPayload());
    }
  }
}

function i18nPayload() {
  return { locale, pref: settings.language || 'system', strings: STRINGS[locale] };
}

// ---------------------------------------------------------------------------
// Persisted window bounds (the last moved/resized window wins; new windows
// open with those dimensions, cascading below the focused one)
// ---------------------------------------------------------------------------

const statePath = path.join(app.getPath('userData'), 'window-state.json');
let saveBoundsTimer = null;

function loadBounds() {
  try {
    const b = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    if (b && typeof b.width === 'number' && typeof b.height === 'number') return b;
  } catch { /* no saved state */ }
  return null;
}

function saveBounds(win) {
  if (!win || win.isDestroyed() || win.isFullScreen() || win.isMinimized()) return;
  try {
    fs.writeFileSync(statePath, JSON.stringify(win.getBounds()));
  } catch { /* ignore */ }
}

function scheduleSaveBounds(win) {
  if (saveBoundsTimer) clearTimeout(saveBoundsTimer);
  saveBoundsTimer = setTimeout(() => saveBounds(win), 400);
}

// File paths queued from "open with" before the app is ready.
let pendingOpenPaths = [];
let appReady = false;

// Set once the quit has been cleared (no unsaved changes, or the user chose
// to save/discard them all), so before-quit lets the quit proceed.
let quitConfirmed = false;

// ---------------------------------------------------------------------------
// Windows
// ---------------------------------------------------------------------------
// Each BrowserWindow carries its own document state, mirrored from the
// renderer via IPC so close/quit decisions can be made synchronously:
//   win.__docDirty  - unsaved changes?
//   win.__docPath   - absolute path of the open file, or null for untitled

function allWindows() {
  return BrowserWindow.getAllWindows();
}

function focusedWindow() {
  return BrowserWindow.getFocusedWindow() || allWindows()[0] || null;
}

function createWindow({ filePath = null, showWelcome = false } = {}) {
  const saved = loadBounds();
  const focused = BrowserWindow.getFocusedWindow();
  let pos = {};
  if (focused) {
    const b = focused.getBounds();
    pos = { x: b.x + 30, y: b.y + 30 };
  } else if (saved && typeof saved.x === 'number') {
    const offset = allWindows().length * 30;
    pos = { x: saved.x + offset, y: saved.y + offset };
  }

  const win = new BrowserWindow({
    width: saved ? saved.width : 1040,
    height: saved ? saved.height : 760,
    ...pos,
    minWidth: 640,
    minHeight: 480,
    show: false,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 22 },
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1f1e1b' : '#faf9f5',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  });

  win.__docDirty = false;
  win.__docPath = null;

  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
    query: showWelcome ? { start: 'welcome' } : {},
  });

  win.once('ready-to-show', () => {
    win.show();
    if (filePath) loadFileIntoWindow(win, filePath);
  });

  win.on('resize', () => scheduleSaveBounds(win));
  win.on('move', () => scheduleSaveBounds(win));

  // Intercept close (⌘W) to offer saving unsaved changes. Quit (⌘Q) is
  // handled in before-quit, which prompts for every dirty window first.
  win.on('close', (e) => {
    if (win.__readyToClose) return; // already handled
    if (!win.__docDirty) {
      saveBounds(win);
      return;
    }
    e.preventDefault();
    (async () => {
      const ok = await maybeSaveBeforeClosing(win);
      if (!ok) return; // user cancelled
      saveBounds(win);
      win.__readyToClose = true;
      win.destroy();
    })();
  });

  // Open external links in the default browser, not inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  return win;
}

function loadFileIntoWindow(win, filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    // Claim the path right away so a second open of the same file focuses
    // this window instead of opening a duplicate.
    win.__docPath = filePath;
    win.webContents.send('open-path', { path: filePath, content });
    app.addRecentDocument(filePath);
  } catch (err) {
    dialog.showErrorBox(t('dlg.cantOpen'), String(err && err.message || err));
  }
}

/**
 * Open a file: focus the window that already has it, reuse the focused
 * window if it's an untouched untitled document, otherwise open a new window.
 */
function openPath(filePath) {
  const existing = allWindows().find((w) => w.__docPath === filePath);
  if (existing) {
    if (existing.isMinimized()) existing.restore();
    existing.focus();
    return;
  }
  const win = focusedWindow();
  if (win && !win.__docDirty && !win.__docPath) {
    loadFileIntoWindow(win, filePath);
    win.focus();
  } else {
    createWindow({ filePath });
  }
}

// ---------------------------------------------------------------------------
// Renderer helpers (the main process queries renderer state via JS eval)
// ---------------------------------------------------------------------------

async function rendererState(win) {
  if (!win || win.isDestroyed()) return { dirty: false, path: null, markdown: '' };
  try {
    return await win.webContents.executeJavaScript(
      '({ dirty: !!window.__isDirty, path: window.__currentPath || null, markdown: (window.__getMarkdown ? window.__getMarkdown() : "") })'
    );
  } catch {
    return { dirty: false, path: null, markdown: '' };
  }
}

/** Returns true if it is safe to proceed (saved or discarded), false to cancel. */
async function maybeSaveBeforeClosing(win) {
  if (!win || !win.__docDirty) return true;

  const { response } = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: [t('dlg.save'), t('dlg.dontSave'), t('dlg.cancel')],
    defaultId: 0,
    cancelId: 2,
    message: t('dlg.saveChanges'),
    detail: win.__docPath
      ? fmt(t('dlg.saveChangesNamed'), { name: path.basename(win.__docPath) })
      : t('dlg.saveChangesUntitled'),
  });

  if (response === 2) return false; // Cancel
  if (response === 1) return true; // Don't save
  // Save
  const saved = await doSave(win, false);
  return saved;
}

// ---------------------------------------------------------------------------
// File operations
// ---------------------------------------------------------------------------

async function doOpen() {
  const win = focusedWindow();
  const options = {
    title: t('dlg.openTitle'),
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Markdown', extensions: ['md', 'markdown', 'mdown', 'mkd', 'mdx', 'txt'] },
      { name: t('dlg.allFiles'), extensions: ['*'] },
    ],
  };
  const { canceled, filePaths } = win
    ? await dialog.showOpenDialog(win, options)
    : await dialog.showOpenDialog(options);
  if (canceled || !filePaths.length) return;
  filePaths.forEach(openPath);
}

/** Save to the window's current path, or prompt for a location. Returns true if saved. */
async function doSave(win, forceDialog) {
  if (!win || win.isDestroyed()) return false;
  const state = await rendererState(win);
  let targetPath = state.path;

  if (forceDialog || !targetPath) {
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: t('dlg.saveTitle'),
      defaultPath: targetPath || t('dlg.untitled'),
      filters: [{ name: 'Markdown', extensions: ['md', 'markdown'] }],
    });
    if (canceled || !filePath) return false;
    targetPath = filePath;
  }

  try {
    const data = state.markdown.endsWith('\n') ? state.markdown : state.markdown + '\n';
    fs.writeFileSync(targetPath, data, 'utf8');
    win.__docPath = targetPath;
    win.__docDirty = false;
    app.addRecentDocument(targetPath);
    win.webContents.send('saved', { path: targetPath });
    return true;
  } catch (err) {
    dialog.showErrorBox(t('dlg.cantSave'), String(err && err.message || err));
    return false;
  }
}

/**
 * Rename (move) the file on disk. Saves the current content to the new path
 * first, then removes the old file, so nothing is lost if the write fails.
 * Untitled documents fall back to a regular Save As.
 */
async function doRename(win) {
  if (!win || win.isDestroyed()) return false;
  const state = await rendererState(win);
  const oldPath = state.path;
  if (!oldPath) return doSave(win, true);

  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: t('dlg.renameTitle'),
    defaultPath: oldPath,
    filters: [{ name: 'Markdown', extensions: ['md', 'markdown'] }],
  });
  if (canceled || !filePath || filePath === oldPath) return false;

  try {
    const data = state.markdown.endsWith('\n') ? state.markdown : state.markdown + '\n';
    fs.writeFileSync(filePath, data, 'utf8');
    try { fs.unlinkSync(oldPath); } catch { /* old file already gone */ }
    win.__docPath = filePath;
    win.__docDirty = false;
    app.addRecentDocument(filePath);
    win.webContents.send('saved', { path: filePath });
    return true;
  } catch (err) {
    dialog.showErrorBox(t('dlg.cantRename'), String(err && err.message || err));
    return false;
  }
}

async function doExportPDF() {
  const win = focusedWindow();
  if (!win) return;
  const state = await rendererState(win);
  const defaultPath = state.path
    ? state.path.replace(/\.[^./]+$/, '') + '.pdf'
    : t('dlg.defaultPdfName');

  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: t('dlg.exportPdfTitle'),
    defaultPath,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (canceled || !filePath) return;

  try {
    const data = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.6, bottom: 0.6, left: 0.7, right: 0.7 },
    });
    fs.writeFileSync(filePath, data);
    shell.showItemInFolder(filePath);
  } catch (err) {
    dialog.showErrorBox(t('dlg.exportFailed'), String((err && err.message) || err));
  }
}

function newDocument() {
  createWindow();
}

function sendFormat(cmd) {
  const win = focusedWindow();
  if (win) win.webContents.send('menu', cmd);
}

// ---------------------------------------------------------------------------
// Application menu
// ---------------------------------------------------------------------------

function buildMenu() {
  const isMac = process.platform === 'darwin';

  const template = [
    ...(isMac
      ? [{
          label: app.name,
          submenu: [
            { role: 'about', label: t('menu.about') },
            { label: t('menu.checkUpdates'), click: () => updater.check({ silent: false }) },
            { type: 'separator' },
            { label: t('menu.settings'), accelerator: 'CmdOrCtrl+,', click: () => sendFormat('settings') },
            { type: 'separator' },
            { role: 'hide', label: t('menu.hide') },
            { role: 'hideOthers', label: t('menu.hideOthers') },
            { role: 'unhide', label: t('menu.unhide') },
            { type: 'separator' },
            { role: 'quit', label: t('menu.quit') },
          ],
        }]
      : []),
    {
      label: t('menu.file'),
      submenu: [
        { label: t('menu.new'), accelerator: 'CmdOrCtrl+N', click: newDocument },
        { label: t('menu.open'), accelerator: 'CmdOrCtrl+O', click: doOpen },
        {
          role: 'recentDocuments',
          label: t('menu.openRecent'),
          submenu: [{ role: 'clearRecentDocuments', label: t('menu.clearRecent') }],
        },
        { type: 'separator' },
        { label: t('menu.save'), accelerator: 'CmdOrCtrl+S', click: () => doSave(focusedWindow(), false) },
        { label: t('menu.saveAs'), accelerator: 'Shift+CmdOrCtrl+S', click: () => doSave(focusedWindow(), true) },
        { label: t('menu.rename'), click: () => doRename(focusedWindow()) },
        { type: 'separator' },
        { label: t('menu.exportPdf'), accelerator: 'CmdOrCtrl+P', click: doExportPDF },
        { type: 'separator' },
        isMac ? { role: 'close', label: t('menu.closeWindow') } : { role: 'quit', label: t('menu.exit') },
      ],
    },
    {
      label: t('menu.edit'),
      submenu: [
        { label: t('menu.undo'), accelerator: 'CmdOrCtrl+Z', click: () => sendFormat('undo') },
        { label: t('menu.redo'), accelerator: 'Shift+CmdOrCtrl+Z', click: () => sendFormat('redo') },
        { type: 'separator' },
        { role: 'cut', label: t('menu.cut') },
        { role: 'copy', label: t('menu.copy') },
        { role: 'paste', label: t('menu.paste') },
        { role: 'pasteAndMatchStyle', label: t('menu.pastePlain') },
        { role: 'selectAll', label: t('menu.selectAll') },
        { type: 'separator' },
        { label: t('menu.find'), accelerator: 'CmdOrCtrl+F', click: () => sendFormat('find') },
      ],
    },
    {
      label: t('menu.format'),
      submenu: [
        { label: t('menu.bold'), accelerator: 'CmdOrCtrl+B', click: () => sendFormat('bold') },
        { label: t('menu.italic'), accelerator: 'CmdOrCtrl+I', click: () => sendFormat('italic') },
        { label: t('menu.underline'), accelerator: 'CmdOrCtrl+U', click: () => sendFormat('underline') },
        { label: t('menu.strike'), accelerator: 'Shift+CmdOrCtrl+X', click: () => sendFormat('strike') },
        { label: t('menu.code'), accelerator: 'CmdOrCtrl+E', click: () => sendFormat('code') },
        { label: t('menu.highlight'), accelerator: 'Shift+CmdOrCtrl+H', click: () => sendFormat('highlight') },
        { type: 'separator' },
        { label: t('menu.h1'), accelerator: 'CmdOrCtrl+1', click: () => sendFormat('h1') },
        { label: t('menu.h2'), accelerator: 'CmdOrCtrl+2', click: () => sendFormat('h2') },
        { label: t('menu.h3'), accelerator: 'CmdOrCtrl+3', click: () => sendFormat('h3') },
        { label: t('menu.paragraph'), accelerator: 'CmdOrCtrl+Alt+0', click: () => sendFormat('paragraph') },
        { type: 'separator' },
        { label: t('menu.bulletList'), accelerator: 'Shift+CmdOrCtrl+8', click: () => sendFormat('bulletList') },
        { label: t('menu.orderedList'), accelerator: 'Shift+CmdOrCtrl+7', click: () => sendFormat('orderedList') },
        { label: t('menu.taskList'), accelerator: 'Shift+CmdOrCtrl+9', click: () => sendFormat('taskList') },
        { label: t('menu.blockquote'), accelerator: 'Shift+CmdOrCtrl+B', click: () => sendFormat('blockquote') },
        { label: t('menu.codeBlock'), accelerator: 'Shift+CmdOrCtrl+C', click: () => sendFormat('codeBlock') },
        { label: t('menu.hr'), click: () => sendFormat('hr') },
        { type: 'separator' },
        { label: t('menu.link'), accelerator: 'CmdOrCtrl+K', click: () => sendFormat('link') },
      ],
    },
    {
      label: t('menu.view'),
      submenu: [
        { label: t('menu.fontUp'), accelerator: 'CmdOrCtrl+Plus', click: () => sendFormat('fontUp') },
        { label: t('menu.fontDown'), accelerator: 'CmdOrCtrl+-', click: () => sendFormat('fontDown') },
        { label: t('menu.fontReset'), accelerator: 'CmdOrCtrl+0', click: () => sendFormat('fontReset') },
        { type: 'separator' },
        { label: t('menu.toggleTheme'), accelerator: 'Shift+CmdOrCtrl+L', click: () => sendFormat('toggleTheme') },
        { label: t('menu.toggleFont'), accelerator: 'Shift+CmdOrCtrl+F', click: () => sendFormat('toggleFont') },
        { type: 'separator' },
        { role: 'togglefullscreen', label: t('menu.fullscreen') },
        ...(isDev ? [{ role: 'toggleDevTools', label: t('menu.devtools') }, { role: 'reload', label: t('menu.reload') }] : []),
      ],
    },
    {
      role: 'window',
      label: t('menu.window'),
      submenu: [
        { role: 'minimize', label: t('menu.minimize') },
        { role: 'zoom', label: t('menu.zoom') },
        { type: 'separator' },
        { role: 'front', label: t('menu.front') },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------------------------------------------------------------------------
// Updater
// ---------------------------------------------------------------------------

// Prompts for every window with unsaved changes; true = safe to exit(0).
async function prepareQuitForUpdate() {
  for (const win of allWindows()) {
    if (win.isDestroyed() || !win.__docDirty) continue;
    win.focus();
    const ok = await maybeSaveBeforeClosing(win);
    if (!ok) return false;
  }
  saveBounds(focusedWindow());
  quitConfirmed = true;
  return true;
}

const updater = createUpdater({
  t,
  fmt,
  getWindow: focusedWindow,
  prepareQuit: prepareQuitForUpdate,
  getSkippedVersion: () => settings.skippedVersion || null,
  setSkippedVersion: (v) => patchSettings({ skippedVersion: v }),
});

// ---------------------------------------------------------------------------
// IPC from renderer
// ---------------------------------------------------------------------------

function winFromEvent(e) {
  return BrowserWindow.fromWebContents(e.sender);
}

ipcMain.handle('app:open', () => doOpen());
ipcMain.handle('app:save', (e) => doSave(winFromEvent(e), false));
ipcMain.handle('app:saveAs', (e) => doSave(winFromEvent(e), true));
ipcMain.handle('app:rename', (e) => doRename(winFromEvent(e)));

ipcMain.handle('app:openPath', (_e, filePath) => {
  if (typeof filePath === 'string' && filePath && fs.existsSync(filePath)) {
    openPath(filePath);
  }
});

ipcMain.handle('app:confirmDiscard', async (e) => {
  const win = winFromEvent(e);
  if (!win || !win.__docDirty) return true;
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: [t('dlg.save'), t('dlg.dontSave'), t('dlg.cancel')],
    defaultId: 0,
    cancelId: 2,
    message: t('dlg.saveBeforeContinuing'),
    detail: t('dlg.unsavedLost'),
  });
  if (response === 2) return false;
  if (response === 1) return true;
  return await doSave(win, false);
});

ipcMain.on('clipboard:write', (_e, text) => {
  clipboard.writeText(String(text || ''));
});

// i18n: the preload asks synchronously at window load, so the UI paints
// directly in the right language (no flash of the fallback one).
ipcMain.on('i18n:get', (e) => {
  e.returnValue = { ...i18nPayload(), version: app.getVersion() };
});

ipcMain.handle('i18n:set', (_e, pref) => {
  const value = pref === 'it' || pref === 'en' ? pref : 'system';
  patchSettings({ language: value });
  applyLocale();
  return i18nPayload();
});

ipcMain.handle('updater:check', () => updater.check({ silent: false }));

ipcMain.on('title:update', (e, title) => {
  const win = winFromEvent(e);
  if (win) win.setTitle(title || 'Inkdown');
});

ipcMain.on('document:represented', (e, filePath) => {
  const win = winFromEvent(e);
  if (!win) return;
  win.__docPath = filePath || null;
  if (process.platform === 'darwin') {
    win.setRepresentedFilename(filePath || '');
  }
});

ipcMain.on('document:edited', (e, edited) => {
  const win = winFromEvent(e);
  if (!win) return;
  win.__docDirty = !!edited;
  if (process.platform === 'darwin') {
    win.setDocumentEdited(!!edited);
  }
});

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

// macOS "Open With" / double-click on a file.
app.on('open-file', (event, filePath) => {
  event.preventDefault();
  if (appReady) {
    openPath(filePath);
  } else {
    pendingOpenPaths.push(filePath);
  }
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    const fileArgs = argv.filter((a) => MD_EXT.test(a) && fs.existsSync(a));
    if (fileArgs.length) {
      fileArgs.forEach(openPath);
    } else {
      const win = focusedWindow();
      if (win) {
        if (win.isMinimized()) win.restore();
        win.focus();
      }
    }
  });

  app.whenReady().then(() => {
    appReady = true;
    locale = effectiveLocale();
    // Pick up files passed as CLI arguments (e.g. opened from Finder on first launch).
    const fileArgs = process.argv.filter((a) => MD_EXT.test(a) && fs.existsSync(a));
    pendingOpenPaths.push(...fileArgs);

    buildMenu();

    // Quiet update check shortly after launch; only speaks up if there is one.
    if (app.isPackaged) {
      setTimeout(() => updater.check({ silent: true }), 4000);
    }

    if (pendingOpenPaths.length) {
      pendingOpenPaths.forEach((p) => createWindow({ filePath: p }));
      pendingOpenPaths = [];
    } else {
      createWindow({ showWelcome: true });
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

// ⌘Q: prompt for every window with unsaved changes before quitting.
app.on('before-quit', (e) => {
  if (quitConfirmed) return;
  const dirtyWins = allWindows().filter((w) => w.__docDirty);
  if (!dirtyWins.length) {
    quitConfirmed = true;
    return;
  }
  e.preventDefault();
  (async () => {
    for (const win of dirtyWins) {
      if (win.isDestroyed()) continue;
      win.focus();
      const ok = await maybeSaveBeforeClosing(win);
      if (!ok) return; // user cancelled: abort the quit
    }
    saveBounds(focusedWindow());
    quitConfirmed = true;
    app.exit(0);
  })();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
