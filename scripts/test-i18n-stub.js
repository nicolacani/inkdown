// Dev-only: the renderer asks the main process for the i18n catalog at boot
// (sync 'i18n:get'). Test harnesses don't run electron/main.js, so they
// require this stub to answer it. INKDOWN_LANG=it|en forces the language.
const { app, ipcMain } = require('electron');
const { STRINGS, resolveLocale } = require('../electron/i18n');

ipcMain.on('i18n:get', (e) => {
  const locale = resolveLocale(process.env.INKDOWN_LANG, app.getLocale());
  e.returnValue = { locale, pref: 'system', strings: STRINGS[locale], version: app.getVersion() };
});
