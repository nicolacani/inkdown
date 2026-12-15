// Dev-only: clicks links with real mouse input against the real main process
// and reports which URLs would be handed to the default browser.
// Run `npm run build` first, then: electron scripts/link-test.js
const { app, BrowserWindow, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Throwaway profile: keeps the user's settings and single-instance lock alone.
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'inkdown-link-test-')));

// Chromium stops answering simulated input in a window covered by others.
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

let opened = [];
shell.openExternal = async (url) => { opened.push(url); };

require('../electron/main.js');

const DOC = [
  'Intro paragraph with no links at all.',
  '[plain](https://example.com/plain) and [titled](https://example.com/titled "A title")',
  'Auto https://example.com/auto end',
  '**[bold link](https://example.com/bold)**',
  '- [ ] [in task](https://example.com/task)',
  '| a | b |\n|---|---|\n| [in table](https://example.com/table) | x |',
  '[upper](HTTPS://EXAMPLE.COM/upper)',
  '[www](www.example.com)',
  '<a href=" https://example.com/padded">padded</a>',
  '[mail](mailto:someone@example.com)',
  '[relative](./other.md)',
  '[anchor](#section)',
].join('\n\n');

const MOD = { alt: 1, ctrl: 2, meta: 4, shift: 8 };

app.whenReady().then(async () => {
  let failed = 0;
  setTimeout(() => { console.log('LINK_TEST FAIL timed out'); app.exit(1); }, 60000);
  try {
    await wait(2500);
    const win = BrowserWindow.getAllWindows()[0];
    const wc = win.webContents;
    win.setIgnoreMouseEvents(true); // keep the real pointer out of the test
    const js = (code) => wc.executeJavaScript(code);
    wc.debugger.attach('1.3');
    // A native drag session would block the test: report it instead.
    let nativeDrag = false;
    wc.debugger.on('message', (_e, method) => { if (method === 'Input.dragIntercepted') nativeDrag = true; });
    await wc.debugger.sendCommand('Input.setInterceptDrags', { enabled: true });
    await wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
    const mouse = (type, x, y, modifiers, clickCount, buttons) =>
      wc.debugger.sendCommand('Input.dispatchMouseEvent', {
        type, x, y, modifiers, clickCount, buttons,
        button: type === 'mouseMoved' && !buttons ? 'none' : 'left',
      });

    const reset = async () => {
      opened = [];
      await js(`window.__editor.commands.setContent(${JSON.stringify(DOC)}); window.__editor.commands.focus(1);
        document.querySelector('#scroll').scrollTo({ top: 0, behavior: 'instant' }); 0`);
      await wait(700); // also lets the double-click window expire
    };
    const find = (text) => `[...document.querySelectorAll('#editor a')].find((n) => n.textContent.includes(${JSON.stringify(text)}))`;
    const box = async (text) => {
      await js(`${find(text)}.scrollIntoView({ block: 'center', behavior: 'instant' }); window.__clicked = null; 0`);
      await wait(100);
      return js(`(() => {
        const r = ${find(text)}.getBoundingClientRect();
        return { l: r.left, r: r.right, x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`);
    };
    const click = async (x, y, modifiers = 0, times = 1) => {
      await mouse('mouseMoved', x, y, modifiers, 0, 0);
      for (let i = 1; i <= times; i++) {
        await mouse('mousePressed', x, y, modifiers, i, 1);
        await mouse('mouseReleased', x, y, modifiers, i, 0);
      }
      await wait(300);
    };
    await js(`document.addEventListener('click', (e) => {
      const a = e.target.closest('a');
      window.__clicked = a && a.textContent;
    }, true); 0`);
    const check = async (name, text, expected) => {
      const clicked = await js('window.__clicked');
      const ok = !!clicked && clicked.includes(text) && JSON.stringify(opened) === JSON.stringify(expected);
      if (!ok) failed++;
      console.log(`LINK_TEST ${ok ? 'ok  ' : 'FAIL'} ${name} -> ${JSON.stringify(opened)}${ok ? '' : ` expected ${JSON.stringify(expected)}, clicked ${JSON.stringify(clicked)}`}`);
    };
    const clickCase = async (name, text, expected, modifiers, times) => {
      await reset();
      const b = await box(text);
      await click(b.x, b.y, modifiers, times);
      await check(name, text, expected);
    };

    await clickCase('click', 'plain', ['https://example.com/plain']);
    await clickCase('click, link with title', 'titled', ['https://example.com/titled']);
    await clickCase('click, autolink', '/auto', ['https://example.com/auto']);
    await clickCase('click, bold link', 'bold link', ['https://example.com/bold']);
    await clickCase('click, task item', 'in task', ['https://example.com/task']);
    await clickCase('click, table cell', 'in table', ['https://example.com/table']);
    await clickCase('click, uppercase scheme', 'upper', ['https://example.com/upper']);
    await clickCase('click, www without scheme', 'www', ['https://www.example.com/']);
    await clickCase('click, HTML link with padded href', 'padded', ['https://example.com/padded']);
    await clickCase('cmd-click', 'plain', ['https://example.com/plain'], MOD.meta);
    await clickCase('double-click opens once', 'plain', ['https://example.com/plain'], 0, 2);
    await clickCase('option-click only edits', 'plain', [], MOD.alt);
    await clickCase('shift-click only selects', 'plain', [], MOD.shift);
    await clickCase('mailto stays in the app', 'mail', []);
    await clickCase('relative stays in the app', 'relative', []);
    await clickCase('anchor stays in the app', 'anchor', []);

    await reset();
    let b = await box('bold link');
    await mouse('mouseMoved', b.l + 3, b.y, 0, 0, 0);
    await wait(100);
    await mouse('mousePressed', b.l + 3, b.y, 0, 1, 1);
    for (let x = b.l + 3; x < b.r - 3; x += 4) await mouse('mouseMoved', x, b.y, 0, 0, 1);
    await mouse('mouseReleased', b.r - 3, b.y, 0, 1, 0);
    await wait(300);
    const dragged = await js('getSelection().toString()');
    if (nativeDrag || !dragged || !'bold link'.includes(dragged)) {
      failed++;
      console.log(`LINK_TEST FAIL drag setup, native drag: ${nativeDrag}`);
    }
    await check(`drag-select (selected ${JSON.stringify(dragged)})`, 'bold link', []);

    await reset();
    await js('window.__editor.commands.selectAll(); 0');
    b = await box('plain');
    await click(b.x, b.y);
    await check('click while everything is selected', 'plain', ['https://example.com/plain']);

    await reset();
    b = await box('plain');
    await click(b.x, b.y, MOD.alt);
    const inLink = await js("window.__editor.isActive('link') && window.__editor.state.selection.empty");
    if (!inLink) failed++;
    console.log(`LINK_TEST ${inLink ? 'ok  ' : 'FAIL'} option-click leaves the caret inside the link`);

    const still = wc.getURL().startsWith('file://') && BrowserWindow.getAllWindows().length === 1;
    if (!still) failed++;
    console.log(`LINK_TEST ${still ? 'ok  ' : 'FAIL'} the app itself never navigated (${wc.getURL().split('/').pop()})`);
    console.log('LINK_TEST hover ' + JSON.stringify(await js(`[...document.querySelectorAll('#editor a')].map((a) => {
      a.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); return a.title; })`)));
    const info = await app.getApplicationInfoForProtocol('https://').catch(() => null);
    console.log('LINK_TEST default browser: ' + (info && info.name));
  } catch (err) {
    failed++;
    console.log('LINK_TEST FAIL ' + (err && err.stack));
  }
  console.log(`LINK_TEST ${failed ? failed + ' FAILED' : 'ALL OK'}`);
  app.exit(failed ? 1 : 0);
});
