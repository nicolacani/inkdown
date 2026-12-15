'use strict';

// Shared EN/IT string catalog. The main process uses it for menus and dialogs;
// the renderer receives the active catalog through the preload bridge.
// The language follows the system locale (Italian systems get Italian,
// everything else English) unless overridden in Settings.

const STRINGS = {
  en: {
    // Application menu
    'menu.about': 'About Inkdown',
    'menu.checkUpdates': 'Check for Updates…',
    'menu.settings': 'Settings…',
    'menu.hide': 'Hide Inkdown',
    'menu.hideOthers': 'Hide Others',
    'menu.unhide': 'Show All',
    'menu.quit': 'Quit Inkdown',
    'menu.file': 'File',
    'menu.new': 'New',
    'menu.open': 'Open…',
    'menu.openRecent': 'Open Recent',
    'menu.clearRecent': 'Clear Menu',
    'menu.save': 'Save',
    'menu.saveAs': 'Save As…',
    'menu.rename': 'Rename…',
    'menu.exportPdf': 'Export as PDF…',
    'menu.closeWindow': 'Close Window',
    'menu.exit': 'Exit',
    'menu.edit': 'Edit',
    'menu.undo': 'Undo',
    'menu.redo': 'Redo',
    'menu.cut': 'Cut',
    'menu.copy': 'Copy',
    'menu.paste': 'Paste',
    'menu.pastePlain': 'Paste and Match Style',
    'menu.selectAll': 'Select All',
    'menu.find': 'Find and Replace…',
    'menu.format': 'Format',
    'menu.bold': 'Bold',
    'menu.italic': 'Italic',
    'menu.underline': 'Underline',
    'menu.strike': 'Strikethrough',
    'menu.code': 'Code',
    'menu.highlight': 'Highlight',
    'menu.h1': 'Heading 1',
    'menu.h2': 'Heading 2',
    'menu.h3': 'Heading 3',
    'menu.paragraph': 'Body Text',
    'menu.bulletList': 'Bullet List',
    'menu.orderedList': 'Numbered List',
    'menu.taskList': 'Task List',
    'menu.blockquote': 'Blockquote',
    'menu.codeBlock': 'Code Block',
    'menu.hr': 'Horizontal Rule',
    'menu.link': 'Insert Link…',
    'menu.view': 'View',
    'menu.fontUp': 'Increase Text Size',
    'menu.fontDown': 'Decrease Text Size',
    'menu.fontReset': 'Default Text Size',
    'menu.toggleTheme': 'Light/Dark Theme',
    'menu.toggleFont': 'Serif/Sans Font',
    'menu.fullscreen': 'Full Screen',
    'menu.devtools': 'Developer Tools',
    'menu.reload': 'Reload',
    'menu.window': 'Window',
    'menu.minimize': 'Minimize',
    'menu.zoom': 'Zoom',
    'menu.front': 'Bring All to Front',

    // Dialogs
    'dlg.cantOpen': 'Could not open the file',
    'dlg.cantSave': 'Could not save the file',
    'dlg.saveChanges': 'Do you want to save the changes?',
    'dlg.saveChangesNamed': 'Changes to "{name}" will be lost if you don’t save them.',
    'dlg.saveChangesUntitled': 'Changes to the document will be lost if you don’t save them.',
    'dlg.saveBeforeContinuing': 'Do you want to save the changes before continuing?',
    'dlg.unsavedLost': 'Unsaved changes will be lost.',
    'dlg.save': 'Save',
    'dlg.dontSave': 'Don’t Save',
    'dlg.cancel': 'Cancel',
    'dlg.openTitle': 'Open a Markdown file',
    'dlg.allFiles': 'All Files',
    'dlg.saveTitle': 'Save the document',
    'dlg.renameTitle': 'Rename the file',
    'dlg.cantRename': 'Could not rename the file',
    'dlg.untitled': 'Untitled.md',
    'dlg.exportPdfTitle': 'Export as PDF',
    'dlg.defaultPdfName': 'Document.pdf',
    'dlg.exportFailed': 'Export failed',

    // Updater
    'upd.availableTitle': 'Update available',
    'upd.availableMsg': 'Inkdown {v} is available — you have {cur}.',
    'upd.availableDetail': 'The update will be downloaded and installed automatically.',
    'upd.install': 'Download and Install',
    'upd.later': 'Later',
    'upd.skip': 'Skip This Version',
    'upd.upToDateTitle': 'You’re up to date',
    'upd.upToDateMsg': 'Inkdown {cur} is the latest version.',
    'upd.errorTitle': 'Update check failed',
    'upd.errorMsg': 'Could not check for updates. Check your Internet connection and try again.',
    'upd.downloadFailed': 'The update could not be downloaded.',
    'upd.noAssetMsg': 'Version {v} has to be downloaded manually.',
    'upd.openPage': 'Open Download Page',
    'upd.readyTitle': 'Ready to install',
    'upd.readyMsg': 'Inkdown {v} has been downloaded. The app will restart to finish the update.',
    'upd.readyBtn': 'Install and Restart',
    'upd.devOnly': 'Updates only work in the installed app (in /Applications).',

    // Renderer: toolbar
    'tb.blockStyle': 'Paragraph style',
    'tb.paragraph': 'Body',
    'tb.h1': 'Heading 1',
    'tb.h2': 'Heading 2',
    'tb.h3': 'Heading 3',
    'tb.h4': 'Heading 4',
    'tb.bold': 'Bold (⌘B)',
    'tb.italic': 'Italic (⌘I)',
    'tb.underline': 'Underline (⌘U)',
    'tb.strike': 'Strikethrough',
    'tb.code': 'Inline code (⌘E)',
    'tb.highlight': 'Highlight',
    'tb.bulletList': 'Bullet list',
    'tb.orderedList': 'Numbered list',
    'tb.taskList': 'Task list',
    'tb.blockquote': 'Blockquote',
    'tb.codeBlock': 'Code block',
    'tb.hr': 'Horizontal rule',
    'tb.link': 'Link (⌘K)',
    'tb.fontDown': 'Decrease text size (⌘−)',
    'tb.fontUp': 'Increase text size (⌘+)',
    'tb.toggleFont': 'Serif / sans font (⇧⌘F)',
    'tb.toggleTheme': 'Light / dark theme (⇧⌘L)',
    'tb.settings': 'Settings (⌘,)',

    // Renderer: find bar
    'find.placeholder': 'Find',
    'find.replacePlaceholder': 'Replace with',
    'find.replace': 'Replace',
    'find.replaceAll': 'All',
    'find.case': 'Match case',
    'find.prev': 'Previous (⇧↵)',
    'find.next': 'Next (↵)',
    'find.close': 'Close (Esc)',

    // Renderer: status bar
    'status.newDoc': 'New document',
    'status.saved': 'saved',
    'status.unsaved': '• unsaved changes',
    'status.word': 'word',
    'status.words': 'words',
    'status.chars': 'characters',

    // Renderer: settings panel
    'set.title': 'Settings',
    'set.close': 'Close',
    'set.theme': 'Theme',
    'set.light': 'Light',
    'set.dark': 'Dark',
    'set.system': 'System',
    'set.font': 'Font',
    'set.size': 'Text size',
    'set.sizeDown': 'Decrease text',
    'set.sizeUp': 'Increase text',
    'set.reset': 'Reset',
    'set.language': 'Language',
    'set.langSystem': 'System',
    'set.checkUpdates': 'Check for updates',

    // Renderer: misc
    'link.placeholder': 'https://example.com',
    'link.ok': 'OK',
    'link.remove': 'Remove',
    'copy.copy': 'Copy',
    'copy.copied': 'Copied!',
    'editor.linkHint': 'Click to open (⌥-click to edit): ',
    'editor.placeholder': 'Start writing…',

    'welcome.md': `# Welcome to Inkdown

A **Markdown** editor with a refined look. Write here as in a normal text editor: the *Markdown* is formatted live as you type.

## What you can do

- Make text **bold** (⌘B), *italic* (⌘I) or ~~strikethrough~~
- Create headings of different sizes with the dropdown at the top left
- Increase or decrease the text size with the **A−/A+** buttons
- Insert <mark>highlighted text</mark>, \`code\` and [links](https://claude.ai) (⌘K)

> Everything is saved as a plain \`.md\` file, readable anywhere.

### Task list

- [x] Open a Markdown file
- [ ] Write something nice
- [ ] Save with ⌘S

\`\`\`js
// Code gets syntax colors too
function greet(name) {
  return \`Hello, \${name}!\`;
}
\`\`\`

Open one of your files with **⌘O** or drag it into the window. Happy writing ✦
`,
  },

  it: {
    // Menu dell'applicazione
    'menu.about': 'Informazioni su Inkdown',
    'menu.checkUpdates': 'Controlla aggiornamenti…',
    'menu.settings': 'Impostazioni…',
    'menu.hide': 'Nascondi Inkdown',
    'menu.hideOthers': 'Nascondi altre',
    'menu.unhide': 'Mostra tutte',
    'menu.quit': 'Esci da Inkdown',
    'menu.file': 'File',
    'menu.new': 'Nuovo',
    'menu.open': 'Apri…',
    'menu.openRecent': 'Apri recenti',
    'menu.clearRecent': 'Svuota recenti',
    'menu.save': 'Salva',
    'menu.saveAs': 'Salva con nome…',
    'menu.rename': 'Rinomina…',
    'menu.exportPdf': 'Esporta in PDF…',
    'menu.closeWindow': 'Chiudi finestra',
    'menu.exit': 'Esci',
    'menu.edit': 'Modifica',
    'menu.undo': 'Annulla',
    'menu.redo': 'Ripeti',
    'menu.cut': 'Taglia',
    'menu.copy': 'Copia',
    'menu.paste': 'Incolla',
    'menu.pastePlain': 'Incolla senza formato',
    'menu.selectAll': 'Seleziona tutto',
    'menu.find': 'Trova e sostituisci…',
    'menu.format': 'Formato',
    'menu.bold': 'Grassetto',
    'menu.italic': 'Corsivo',
    'menu.underline': 'Sottolineato',
    'menu.strike': 'Barrato',
    'menu.code': 'Codice',
    'menu.highlight': 'Evidenzia',
    'menu.h1': 'Titolo 1',
    'menu.h2': 'Titolo 2',
    'menu.h3': 'Titolo 3',
    'menu.paragraph': 'Corpo del testo',
    'menu.bulletList': 'Elenco puntato',
    'menu.orderedList': 'Elenco numerato',
    'menu.taskList': 'Elenco di attività',
    'menu.blockquote': 'Citazione',
    'menu.codeBlock': 'Blocco di codice',
    'menu.hr': 'Linea orizzontale',
    'menu.link': 'Inserisci link…',
    'menu.view': 'Vista',
    'menu.fontUp': 'Aumenta dimensione testo',
    'menu.fontDown': 'Riduci dimensione testo',
    'menu.fontReset': 'Dimensione predefinita',
    'menu.toggleTheme': 'Tema chiaro/scuro',
    'menu.toggleFont': 'Carattere serif/sans',
    'menu.fullscreen': 'Schermo intero',
    'menu.devtools': 'Strumenti sviluppatore',
    'menu.reload': 'Ricarica',
    'menu.window': 'Finestra',
    'menu.minimize': 'Riduci a icona',
    'menu.zoom': 'Zoom',
    'menu.front': 'Porta tutto in primo piano',

    // Dialoghi
    'dlg.cantOpen': 'Impossibile aprire il file',
    'dlg.cantSave': 'Impossibile salvare il file',
    'dlg.saveChanges': 'Vuoi salvare le modifiche?',
    'dlg.saveChangesNamed': 'Le modifiche a "{name}" andranno perse se non le salvi.',
    'dlg.saveChangesUntitled': 'Le modifiche al documento andranno perse se non le salvi.',
    'dlg.saveBeforeContinuing': 'Vuoi salvare le modifiche prima di continuare?',
    'dlg.unsavedLost': 'Le modifiche non salvate andranno perse.',
    'dlg.save': 'Salva',
    'dlg.dontSave': 'Non salvare',
    'dlg.cancel': 'Annulla',
    'dlg.openTitle': 'Apri un file Markdown',
    'dlg.allFiles': 'Tutti i file',
    'dlg.saveTitle': 'Salva il documento',
    'dlg.renameTitle': 'Rinomina il file',
    'dlg.cantRename': 'Impossibile rinominare il file',
    'dlg.untitled': 'Senza titolo.md',
    'dlg.exportPdfTitle': 'Esporta in PDF',
    'dlg.defaultPdfName': 'Documento.pdf',
    'dlg.exportFailed': 'Esportazione non riuscita',

    // Aggiornamenti
    'upd.availableTitle': 'Aggiornamento disponibile',
    'upd.availableMsg': 'È disponibile Inkdown {v} — hai la versione {cur}.',
    'upd.availableDetail': 'L’aggiornamento verrà scaricato e installato automaticamente.',
    'upd.install': 'Scarica e installa',
    'upd.later': 'Più tardi',
    'upd.skip': 'Salta questa versione',
    'upd.upToDateTitle': 'Sei aggiornato',
    'upd.upToDateMsg': 'Inkdown {cur} è l’ultima versione.',
    'upd.errorTitle': 'Controllo non riuscito',
    'upd.errorMsg': 'Impossibile controllare gli aggiornamenti. Verifica la connessione a Internet e riprova.',
    'upd.downloadFailed': 'Impossibile scaricare l’aggiornamento.',
    'upd.noAssetMsg': 'La versione {v} va scaricata manualmente.',
    'upd.openPage': 'Apri la pagina di download',
    'upd.readyTitle': 'Pronto da installare',
    'upd.readyMsg': 'Inkdown {v} è stato scaricato. L’app si riavvierà per completare l’aggiornamento.',
    'upd.readyBtn': 'Installa e riavvia',
    'upd.devOnly': 'Gli aggiornamenti funzionano solo nell’app installata (in /Applicazioni).',

    // Renderer: barra strumenti
    'tb.blockStyle': 'Stile del paragrafo',
    'tb.paragraph': 'Corpo',
    'tb.h1': 'Titolo 1',
    'tb.h2': 'Titolo 2',
    'tb.h3': 'Titolo 3',
    'tb.h4': 'Titolo 4',
    'tb.bold': 'Grassetto (⌘B)',
    'tb.italic': 'Corsivo (⌘I)',
    'tb.underline': 'Sottolineato (⌘U)',
    'tb.strike': 'Barrato',
    'tb.code': 'Codice in linea (⌘E)',
    'tb.highlight': 'Evidenzia',
    'tb.bulletList': 'Elenco puntato',
    'tb.orderedList': 'Elenco numerato',
    'tb.taskList': 'Elenco di attività',
    'tb.blockquote': 'Citazione',
    'tb.codeBlock': 'Blocco di codice',
    'tb.hr': 'Linea orizzontale',
    'tb.link': 'Link (⌘K)',
    'tb.fontDown': 'Riduci dimensione testo (⌘−)',
    'tb.fontUp': 'Aumenta dimensione testo (⌘+)',
    'tb.toggleFont': 'Carattere serif / sans (⇧⌘F)',
    'tb.toggleTheme': 'Tema chiaro / scuro (⇧⌘L)',
    'tb.settings': 'Impostazioni (⌘,)',

    // Renderer: barra di ricerca
    'find.placeholder': 'Trova',
    'find.replacePlaceholder': 'Sostituisci con',
    'find.replace': 'Sostituisci',
    'find.replaceAll': 'Tutti',
    'find.case': 'Maiuscole/minuscole',
    'find.prev': 'Precedente (⇧↵)',
    'find.next': 'Successivo (↵)',
    'find.close': 'Chiudi (Esc)',

    // Renderer: barra di stato
    'status.newDoc': 'Nuovo documento',
    'status.saved': 'salvato',
    'status.unsaved': '• modifiche non salvate',
    'status.word': 'parola',
    'status.words': 'parole',
    'status.chars': 'caratteri',

    // Renderer: pannello impostazioni
    'set.title': 'Impostazioni',
    'set.close': 'Chiudi',
    'set.theme': 'Tema',
    'set.light': 'Chiaro',
    'set.dark': 'Scuro',
    'set.system': 'Sistema',
    'set.font': 'Carattere',
    'set.size': 'Dimensione testo',
    'set.sizeDown': 'Riduci testo',
    'set.sizeUp': 'Aumenta testo',
    'set.reset': 'Reset',
    'set.language': 'Lingua',
    'set.langSystem': 'Sistema',
    'set.checkUpdates': 'Controlla aggiornamenti',

    // Renderer: varie
    'link.placeholder': 'https://esempio.com',
    'link.ok': 'OK',
    'link.remove': 'Rimuovi',
    'copy.copy': 'Copia',
    'copy.copied': 'Copiato!',
    'editor.linkHint': 'Clic per aprire (⌥+clic per modificare): ',
    'editor.placeholder': 'Inizia a scrivere…',

    'welcome.md': `# Benvenuto in Inkdown

Un editor **Markdown** dall'aspetto curato. Scrivi qui come in un normale editor di testo: il *Markdown* viene formattato in tempo reale.

## Cosa puoi fare

- Metti in **grassetto** (⌘B), *corsivo* (⌘I) e ~~barrato~~
- Crea titoli di diverse dimensioni con il menù a tendina in alto a sinistra
- Aumenta o riduci la dimensione del testo con i pulsanti **A−/A+**
- Inserisci <mark>testo evidenziato</mark>, \`codice\` e [link](https://claude.ai) (⌘K)

> Tutto viene salvato come un normale file \`.md\`, leggibile ovunque.

### Elenco delle attività

- [x] Aprire un file Markdown
- [ ] Scrivere qualcosa di bello
- [ ] Salvare con ⌘S

\`\`\`js
// Anche il codice è formattato con i colori
function saluta(nome) {
  return \`Ciao, \${nome}!\`;
}
\`\`\`

Apri un tuo file con **⌘O** oppure trascinalo qui dentro. Buona scrittura ✦
`,
  },
};

/**
 * 'system' (or anything unknown) follows the OS language: Italian systems get
 * Italian, everything else English. 'it'/'en' force that language.
 */
function resolveLocale(pref, systemLocale) {
  if (pref === 'it' || pref === 'en') return pref;
  return String(systemLocale || '').toLowerCase().startsWith('it') ? 'it' : 'en';
}

/** Tiny template helper: fmt('hi {name}', { name: 'Bob' }) -> 'hi Bob'. */
function fmt(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (m, k) =>
    Object.prototype.hasOwnProperty.call(vars || {}, k) ? String(vars[k]) : m);
}

module.exports = { STRINGS, resolveLocale, fmt };
