'use strict';

// In-app updater. Checks the public GitHub releases of nicolacani/inkdown,
// downloads the universal .zip asset and swaps the installed .app bundle,
// then relaunches. No Squirrel/electron-updater: the app is ad-hoc signed,
// so macOS' built-in update machinery would refuse it - a plain download
// + bundle swap (done by a detached shell script after the app quits) works.

const { app, dialog } = require('electron');
const { shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFileSync } = require('child_process');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

const REPO = 'nicolacani/inkdown';
const API_LATEST = `https://api.github.com/repos/${REPO}/releases/latest`;

function parseVersion(v) {
  const m = String(v || '').trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function isNewer(remote, local) {
  const a = parseVersion(remote);
  const b = parseVersion(local);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

/** The universal app zip among the release assets (DMG is for manual installs). */
function pickAsset(assets) {
  const zips = (assets || []).filter((a) => /\.zip$/i.test(a.name || ''));
  return zips.find((a) => /universal|mac/i.test(a.name)) || zips[0] || null;
}

function shellQuote(s) {
  return `'${String(s).replace(/'/g, `'\\''`)}'`;
}

/**
 * deps:
 *   t(key)              -> localized string
 *   fmt(str, vars)      -> template helper
 *   getWindow()         -> BrowserWindow|null used for dialogs/progress
 *   prepareQuit()       -> async bool; prompts for unsaved changes, true = safe to exit
 */
function createUpdater(deps) {
  let checking = false;

  async function fetchLatest() {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    try {
      const res = await fetch(API_LATEST, {
        signal: ctrl.signal,
        headers: { 'User-Agent': 'Inkdown', Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) throw new Error(`GitHub API ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function downloadTo(url, dest, win) {
    const res = await fetch(url, { headers: { 'User-Agent': 'Inkdown' } });
    if (!res.ok || !res.body) throw new Error(`download ${res.status}`);
    const total = Number(res.headers.get('content-length')) || 0;
    let received = 0;
    const counter = new (require('stream').Transform)({
      transform(chunk, _enc, cb) {
        received += chunk.length;
        if (total && win && !win.isDestroyed()) win.setProgressBar(received / total);
        cb(null, chunk);
      },
    });
    try {
      await pipeline(Readable.fromWeb(res.body), counter, fs.createWriteStream(dest));
    } finally {
      if (win && !win.isDestroyed()) win.setProgressBar(-1);
    }
  }

  function installedBundle() {
    // .../Inkdown.app/Contents/MacOS/Inkdown -> .../Inkdown.app
    const bundle = path.resolve(process.execPath, '..', '..', '..');
    return bundle.endsWith('.app') ? bundle : null;
  }

  /** rm the old bundle, copy the new one and relaunch - after this process exits. */
  function swapAndRelaunch(newApp, target) {
    const script = path.join(os.tmpdir(), `inkdown-install-${process.pid}.sh`);
    fs.writeFileSync(script, `#!/bin/bash
# Inkdown self-update: wait for the app to quit, then swap the bundle.
for i in $(seq 1 120); do
  kill -0 ${process.pid} 2>/dev/null || break
  sleep 0.5
done
if kill -0 ${process.pid} 2>/dev/null; then exit 1; fi
rm -rf ${shellQuote(target)}
/usr/bin/ditto ${shellQuote(newApp)} ${shellQuote(target)}
/usr/bin/xattr -dr com.apple.quarantine ${shellQuote(target)} 2>/dev/null || true
open ${shellQuote(target)}
rm -f "$0"
`, { mode: 0o755 });
    spawn('/bin/bash', [script], { detached: true, stdio: 'ignore' }).unref();
  }

  async function downloadAndInstall(release, asset) {
    const { t, fmt, getWindow, prepareQuit } = deps;
    const win = getWindow();
    const version = String(release.tag_name || '').replace(/^v/i, '');
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inkdown-update-'));
    const zipPath = path.join(workDir, asset.name);

    await downloadTo(asset.browser_download_url, zipPath, win);
    execFileSync('/usr/bin/ditto', ['-xk', zipPath, workDir]);

    const newApp = fs.readdirSync(workDir)
      .filter((n) => n.endsWith('.app'))
      .map((n) => path.join(workDir, n))
      .find((p) => fs.statSync(p).isDirectory());
    if (!newApp) throw new Error('no .app in update archive');

    const target = installedBundle();
    if (!target) throw new Error('not running from an .app bundle');

    const { response } = await dialog.showMessageBox(win, {
      type: 'info',
      buttons: [t('upd.readyBtn'), t('dlg.cancel')],
      defaultId: 0,
      cancelId: 1,
      message: t('upd.readyTitle'),
      detail: fmt(t('upd.readyMsg'), { v: version }),
    });
    if (response !== 0) return;

    if (!(await prepareQuit())) return;
    swapAndRelaunch(newApp, target);
    app.exit(0);
  }

  async function check({ silent = false } = {}) {
    if (checking) return;
    checking = true;
    const { t, fmt, getWindow } = deps;
    const win = getWindow();
    const current = app.getVersion();

    let release;
    try {
      release = await fetchLatest();
    } catch {
      checking = false;
      if (!silent) {
        dialog.showMessageBox(win, { type: 'warning', message: t('upd.errorTitle'), detail: t('upd.errorMsg') });
      }
      return;
    }

    try {
      const tag = release.tag_name || '';
      if (!isNewer(tag, current)) {
        if (!silent) {
          dialog.showMessageBox(win, {
            type: 'info',
            message: t('upd.upToDateTitle'),
            detail: fmt(t('upd.upToDateMsg'), { cur: current }),
          });
        }
        return;
      }

      if (silent && deps.getSkippedVersion() === tag) return;

      const version = tag.replace(/^v/i, '');
      const { response } = await dialog.showMessageBox(win, {
        type: 'info',
        buttons: [t('upd.install'), t('upd.later'), t('upd.skip')],
        defaultId: 0,
        cancelId: 1,
        message: t('upd.availableTitle'),
        detail: fmt(t('upd.availableMsg'), { v: version, cur: current }) + '\n\n' + t('upd.availableDetail'),
      });
      if (response === 2) { deps.setSkippedVersion(tag); return; }
      if (response !== 0) return;

      if (!app.isPackaged || !installedBundle()) {
        dialog.showMessageBox(win, { type: 'info', message: t('upd.devOnly') });
        return;
      }

      const asset = pickAsset(release.assets);
      if (!asset) {
        // Old releases only shipped a DMG: fall back to the release page.
        const { response: r } = await dialog.showMessageBox(win, {
          type: 'info',
          buttons: [t('upd.openPage'), t('dlg.cancel')],
          defaultId: 0,
          cancelId: 1,
          message: t('upd.availableTitle'),
          detail: fmt(t('upd.noAssetMsg'), { v: version }),
        });
        if (r === 0) shell.openExternal(release.html_url || `https://github.com/${REPO}/releases/latest`);
        return;
      }

      try {
        await downloadAndInstall(release, asset);
      } catch {
        dialog.showMessageBox(win, { type: 'warning', message: t('upd.errorTitle'), detail: t('upd.downloadFailed') });
      }
    } finally {
      checking = false;
    }
  }

  return { check };
}

module.exports = { createUpdater, isNewer, pickAsset };
