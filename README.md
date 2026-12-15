# Inkdown

A **Markdown** editor for macOS with a refined look - built to write and read
`.md` files with the same typographic elegance as Claude's artifacts.

<p align="center">
  <img src="assets/screenshot-light.png" width="49%" alt="Inkdown - light theme" />
  <img src="assets/screenshot-dark.png" width="49%" alt="Inkdown - dark theme" />
</p>

**[⬇️ Download the latest version](../../releases/latest)** - universal DMG for
**Intel** and **Apple Silicon** Macs. See [Installing](#installing) for setup.

## Features

- **Live visual formatting** (WYSIWYG): bold, italic, headings, lists, quotes
  and code are rendered as you type - no `**` or `#` symbols in your way.
- **Toolbar** with: paragraph style (Body / Heading 1-4), **bold**, *italic*,
  underline, ~~strikethrough~~, code, highlighter, lists (bulleted, numbered,
  tasks with checkboxes), blockquote, code block, rule, links.
- **Automatic updates**: the app checks GitHub for new versions at launch, and
  you can check manually via **Inkdown → Check for Updates…** - it downloads
  and installs the new version by itself, no reinstall needed.
- **English and Italian**: follows your system language, with a manual
  override in Settings (⌘,).
- **Adjustable text size** with the **A− / A+** buttons (or ⌘− / ⌘+), with a
  percentage indicator in the status bar.
- **Light and dark themes** and font choice (sans / serif).
- **Opens and saves real `.md` files** - no proprietary formats. Warns before
  discarding unsaved changes.
- **Find & replace** (⌘F): match counter, previous/next, case sensitivity,
  replace one or all.
- **PDF export** (⌘P) with the same elegant formatting you see on screen.
- Tables, syntax-highlighted code blocks with a **Copy button**, images,
  checkboxes. **Click** a link to open it in the browser, **⌥-click** to edit it.
  Drag a file into the window to open it. Windows remember their position and size.
- **Multi-window**: every file opens in its own window, so you can compare
  documents side by side.

## Main shortcuts

| Action | Keys |
| --- | --- |
| New / Open / Save | ⌘N · ⌘O · ⌘S |
| Save As · Export PDF | ⇧⌘S · ⌘P |
| Find & replace | ⌘F |
| Bold / Italic / Underline | ⌘B · ⌘I · ⌘U |
| Code / Highlight | ⌘E · ⇧⌘H |
| Heading 1 / 2 / 3 · Body | ⌘1 · ⌘2 · ⌘3 · ⌥⌘0 |
| Link (click to open, ⌥-click to edit) | ⌘K |
| Increase / Decrease text | ⌘+ · ⌘− |
| Light/dark theme · Font | ⇧⌘L · ⇧⌘F |

## Installing

Download the latest version from the **[Releases](../../releases/latest)**
page: `Inkdown-x.y.z-universal.dmg` (universal - runs on **Intel** and
**Apple Silicon** Macs).

1. Open the DMG and drag **Inkdown** into the **Applications** folder.
2. The app is not notarized by Apple, so on first launch macOS 15 / 26 blocks
   it. Double-click it, press **Done**, then open **System Settings → Privacy
   & Security**, scroll to the bottom, click **"Open Anyway"** and confirm.
   Alternatively, in **Terminal**:
   ```bash
   xattr -dr com.apple.quarantine /Applications/Inkdown.app
   ```

The same instructions ship in the **"Read me - Leggimi"** file inside the DMG.
After that first launch, updates install themselves from inside the app.

## Building a release / DMG

To rebuild the DMG (and the update zip) after changing the app:

```bash
bash scripts/make-dmg.sh
```

The script builds in a local folder (outside iCloud, to avoid hdiutil
errors), deep ad-hoc signs the whole bundle, rebuilds the signed **universal**
DMG (Intel + Apple Silicon) and creates the
`Inkdown-x.y.z-universal-mac.zip` used by the in-app updater. Attach **both**
files to the GitHub release: "Check for Updates" looks for the `.zip` asset
of the latest release.

The app is not Apple-notarized (notarization requires a paid developer
account, ~$99/year), so recipients follow the [first-launch](#installing)
procedure once. Only notarization would fully remove the macOS warning.

## For developers

Stack: **Electron** + **Vite** + **TipTap** (ProseMirror) with `tiptap-markdown`.

```bash
npm install          # install dependencies
npm start            # build the renderer + launch in development
npm run icon         # regenerate build/icon.icns
npm run pack         # create release/mac-arm64/Inkdown.app
```

Layout:

- `electron/main.js` - main process: windows, menu, open/save dialogs, `.md` files.
- `electron/preload.js` - safe bridge (contextBridge) between UI and main process.
- `electron/i18n.js` - EN/IT string catalog shared by main process and renderer.
- `electron/updater.js` - in-app updater (GitHub Releases → download → swap → relaunch).
- `src/` - UI: `index.html`, `style.css` (the typography), `main.js` (TipTap editor).
- `scripts/make-icon.mjs` - generates the app icon.

### Note on launching in development

In some terminals (e.g. VS Code's integrated one) the `ELECTRON_RUN_AS_NODE=1`
variable is set and prevents Electron from starting as an app. Launch with:

```bash
env -u ELECTRON_RUN_AS_NODE npm start
```
