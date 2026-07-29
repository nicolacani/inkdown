'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, shell, nativeTheme, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');

const isDev = !app.isPackaged;

const MD_EXT = /\.(md|markdown|mdown|mkd|mdx|txt)$/i;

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
    dialog.showErrorBox('Impossibile aprire il file', String(err && err.message || err));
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
    buttons: ['Salva', 'Non salvare', 'Annulla'],
    defaultId: 0,
    cancelId: 2,
    message: 'Vuoi salvare le modifiche?',
    detail: win.__docPath
      ? `Le modifiche a "${path.basename(win.__docPath)}" andranno perse se non le salvi.`
      : 'Le modifiche al documento andranno perse se non le salvi.',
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
    title: 'Apri un file Markdown',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Markdown', extensions: ['md', 'markdown', 'mdown', 'mkd', 'mdx', 'txt'] },
      { name: 'Tutti i file', extensions: ['*'] },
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
      title: 'Salva il documento',
      defaultPath: targetPath || 'Senza titolo.md',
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
    dialog.showErrorBox('Impossibile salvare il file', String(err && err.message || err));
    return false;
  }
}

async function doExportPDF() {
  const win = focusedWindow();
  if (!win) return;
  const state = await rendererState(win);
  const defaultPath = state.path
    ? state.path.replace(/\.[^./]+$/, '') + '.pdf'
    : 'Documento.pdf';

  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Esporta in PDF',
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
    dialog.showErrorBox('Esportazione non riuscita', String((err && err.message) || err));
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
            { role: 'about', label: 'Informazioni su Inkdown' },
            { type: 'separator' },
            { label: 'Impostazioni…', accelerator: 'CmdOrCtrl+,', click: () => sendFormat('settings') },
            { type: 'separator' },
            { role: 'hide', label: 'Nascondi Inkdown' },
            { role: 'hideOthers', label: 'Nascondi altre' },
            { role: 'unhide', label: 'Mostra tutte' },
            { type: 'separator' },
            { role: 'quit', label: 'Esci da Inkdown' },
          ],
        }]
      : []),
    {
      label: 'File',
      submenu: [
        { label: 'Nuovo', accelerator: 'CmdOrCtrl+N', click: newDocument },
        { label: 'Apri…', accelerator: 'CmdOrCtrl+O', click: doOpen },
        {
          role: 'recentDocuments',
          label: 'Apri recenti',
          submenu: [{ role: 'clearRecentDocuments', label: 'Svuota recenti' }],
        },
        { type: 'separator' },
        { label: 'Salva', accelerator: 'CmdOrCtrl+S', click: () => doSave(focusedWindow(), false) },
        { label: 'Salva con nome…', accelerator: 'Shift+CmdOrCtrl+S', click: () => doSave(focusedWindow(), true) },
        { type: 'separator' },
        { label: 'Esporta in PDF…', accelerator: 'CmdOrCtrl+P', click: doExportPDF },
        { type: 'separator' },
        isMac ? { role: 'close', label: 'Chiudi finestra' } : { role: 'quit', label: 'Esci' },
      ],
    },
    {
      label: 'Modifica',
      submenu: [
        { label: 'Annulla', accelerator: 'CmdOrCtrl+Z', click: () => sendFormat('undo') },
        { label: 'Ripeti', accelerator: 'Shift+CmdOrCtrl+Z', click: () => sendFormat('redo') },
        { type: 'separator' },
        { role: 'cut', label: 'Taglia' },
        { role: 'copy', label: 'Copia' },
        { role: 'paste', label: 'Incolla' },
        { role: 'pasteAndMatchStyle', label: 'Incolla senza formato' },
        { role: 'selectAll', label: 'Seleziona tutto' },
        { type: 'separator' },
        { label: 'Trova e sostituisci…', accelerator: 'CmdOrCtrl+F', click: () => sendFormat('find') },
      ],
    },
    {
      label: 'Formato',
      submenu: [
        { label: 'Grassetto', accelerator: 'CmdOrCtrl+B', click: () => sendFormat('bold') },
        { label: 'Corsivo', accelerator: 'CmdOrCtrl+I', click: () => sendFormat('italic') },
        { label: 'Sottolineato', accelerator: 'CmdOrCtrl+U', click: () => sendFormat('underline') },
        { label: 'Barrato', accelerator: 'Shift+CmdOrCtrl+X', click: () => sendFormat('strike') },
        { label: 'Codice', accelerator: 'CmdOrCtrl+E', click: () => sendFormat('code') },
        { label: 'Evidenzia', accelerator: 'Shift+CmdOrCtrl+H', click: () => sendFormat('highlight') },
        { type: 'separator' },
        { label: 'Titolo 1', accelerator: 'CmdOrCtrl+1', click: () => sendFormat('h1') },
        { label: 'Titolo 2', accelerator: 'CmdOrCtrl+2', click: () => sendFormat('h2') },
        { label: 'Titolo 3', accelerator: 'CmdOrCtrl+3', click: () => sendFormat('h3') },
        { label: 'Corpo del testo', accelerator: 'CmdOrCtrl+Alt+0', click: () => sendFormat('paragraph') },
        { type: 'separator' },
        { label: 'Elenco puntato', accelerator: 'Shift+CmdOrCtrl+8', click: () => sendFormat('bulletList') },
        { label: 'Elenco numerato', accelerator: 'Shift+CmdOrCtrl+7', click: () => sendFormat('orderedList') },
        { label: 'Elenco di attività', accelerator: 'Shift+CmdOrCtrl+9', click: () => sendFormat('taskList') },
        { label: 'Citazione', accelerator: 'Shift+CmdOrCtrl+B', click: () => sendFormat('blockquote') },
        { label: 'Blocco di codice', accelerator: 'Shift+CmdOrCtrl+C', click: () => sendFormat('codeBlock') },
        { label: 'Linea orizzontale', click: () => sendFormat('hr') },
        { type: 'separator' },
        { label: 'Inserisci link…', accelerator: 'CmdOrCtrl+K', click: () => sendFormat('link') },
      ],
    },
    {
      label: 'Vista',
      submenu: [
        { label: 'Aumenta dimensione testo', accelerator: 'CmdOrCtrl+Plus', click: () => sendFormat('fontUp') },
        { label: 'Riduci dimensione testo', accelerator: 'CmdOrCtrl+-', click: () => sendFormat('fontDown') },
        { label: 'Dimensione predefinita', accelerator: 'CmdOrCtrl+0', click: () => sendFormat('fontReset') },
        { type: 'separator' },
        { label: 'Tema chiaro/scuro', accelerator: 'Shift+CmdOrCtrl+L', click: () => sendFormat('toggleTheme') },
        { label: 'Carattere serif/sans', accelerator: 'Shift+CmdOrCtrl+F', click: () => sendFormat('toggleFont') },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Schermo intero' },
        ...(isDev ? [{ role: 'toggleDevTools', label: 'Strumenti sviluppatore' }, { role: 'reload', label: 'Ricarica' }] : []),
      ],
    },
    {
      role: 'window',
      label: 'Finestra',
      submenu: [
        { role: 'minimize', label: 'Riduci a icona' },
        { role: 'zoom', label: 'Zoom' },
        { type: 'separator' },
        { role: 'front', label: 'Porta tutto in primo piano' },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------------------------------------------------------------------------
// IPC from renderer
// ---------------------------------------------------------------------------

function winFromEvent(e) {
  return BrowserWindow.fromWebContents(e.sender);
}

ipcMain.handle('app:open', () => doOpen());
ipcMain.handle('app:save', (e) => doSave(winFromEvent(e), false));
ipcMain.handle('app:saveAs', (e) => doSave(winFromEvent(e), true));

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
    buttons: ['Salva', 'Non salvare', 'Annulla'],
    defaultId: 0,
    cancelId: 2,
    message: 'Vuoi salvare le modifiche prima di continuare?',
    detail: 'Le modifiche non salvate andranno perse.',
  });
  if (response === 2) return false;
  if (response === 1) return true;
  return await doSave(win, false);
});

ipcMain.on('clipboard:write', (_e, text) => {
  clipboard.writeText(String(text || ''));
});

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
    // Pick up files passed as CLI arguments (e.g. opened from Finder on first launch).
    const fileArgs = process.argv.filter((a) => MD_EXT.test(a) && fs.existsSync(a));
    pendingOpenPaths.push(...fileArgs);

    buildMenu();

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
