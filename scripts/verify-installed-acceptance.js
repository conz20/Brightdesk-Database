'use strict';

// Runs the offline acceptance cases of the Brightdesk offline-first test matrix against the INSTALLED Brightdesk
// Database, the program a customer gets from the installer. The internet is replaced by a stand-in that refuses every
// request (or, once "connected", lets a secure connection begin and then hangs up) and keeps the first bytes of
// each one, so the check can prove which places were asked for and that no customer words went with them.
//
// Cases (see docs/architecture/OFFLINE_FIRST_TEST_EXECUTION_MATRIX.md in Brightdesk-suite):
//   OF-003 a table, fields and records made through the product's own window; a record edited; search, sort,
//          and a saved SQL query that filters and orders the records; dictation with the bundled speech model
//   OF-004 a table exported as CSV text by the product and brought back in through its own import steps; a CSV file
//          brought in through External Data > CSV, Excel or Access file and the system's Open window; the whole
//          database saved as a database file through the system's Save window, and that file opened on another
//          customer's Database through File > Open > This computer
//   OF-005 a saved database cut off part way is found damaged, kept aside, and what is whole in it is opened
//   OF-007 the update check and an optional font download fail cleanly while new records are still saved
//   OF-008 after reconnecting, the optional action works again and nothing is repeated by itself
//   OF-010 unique marker words in records, table names, file names and folders never appear in any request
//   OF-011 bundled fonts and language packs work offline; a missing resource only affects itself
//
// usage: node scripts/verify-installed-acceptance.js <path to the installed program> [--report=<file>] [--label=<text>]

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { UPDATE_HOSTS, FONT_HOST, Page, until, pause, standInInternet, freePort, start, cutPower, leaveHome } = require('./verify-offline-work.js');

// Where Brightdesk Database keeps the open database on this computer, and the copy it keeps of a damaged one.
const KEY = 'brightdesk-database-v1';
const DAMAGED = `${KEY}-damaged`;

// Looks for any of the words in what the stand-in internet received, in the spellings a request could carry them.
function findWords(carried, words) {
  const found = [];
  for (const { target, bytes } of carried) {
    const texts = [bytes.toString('latin1'), bytes.toString('utf8'), bytes.toString('utf16le')];
    for (const word of words) {
      const spellings = [word, encodeURIComponent(word), word.replace(/ /g, '+')];
      if (texts.some(text => spellings.some(spelling => text.includes(spelling)))) found.push({ target, word });
    }
  }
  return found;
}

// Reads CSV text the way spreadsheets write it: commas, quotes doubled inside quoted values, lines inside quotes.
function readCsv(text) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  for (let at = 0; at < text.length; at += 1) {
    const sign = text[at];
    if (quoted) {
      if (sign === '"' && text[at + 1] === '"') {
        value += '"';
        at += 1;
      } else if (sign === '"') quoted = false;
      else value += sign;
    } else if (sign === '"') quoted = true;
    else if (sign === ',') {
      row.push(value);
      value = '';
    } else if (sign === '\n' || sign === '\r') {
      if (sign === '\r' && text[at + 1] === '\n') at += 1;
      row.push(value);
      rows.push(row);
      row = [];
      value = '';
    } else value += sign;
  }
  if (value || row.length) {
    row.push(value);
    rows.push(row);
  }
  return rows;
}

class Cases {
  constructor() {
    this.results = [];
  }

  record(id, result, observed) {
    this.results.push({ id, result, observed });
    console.log(`${id}: ${result} - ${observed}`);
  }

  async check(id, what, steps) {
    try {
      const observed = await steps();
      // A known product gap is recorded as one, without stopping the rest; it is never counted as a pass.
      if (observed?.gap) this.record(id, 'Gap', observed.gap);
      else if (observed?.notRun) this.record(id, 'Not run', observed.notRun);
      else this.record(id, 'Pass', observed || what);
    } catch (error) {
      this.record(id, 'Fail', `${what}: ${error.message}`);
    }
  }

  failed() {
    return this.results.filter(item => item.result === 'Fail');
  }
}

// Answers the system's Open and Save windows inside the program's main process, as a person would, with the files this
// check chose. It runs there through Node's inspector (--inspect), so nothing in Brightdesk Database is changed for the
// test. Each chosen file answers one window, in order; any other window is cancelled. Every window asked for is noted,
// so the check sees which windows Database really opened.
function answerSystemWindows(electron, chosen) {
  const { dialog } = electron;
  const store = (globalThis.brightdeskTestWindows ||= { own: { save: dialog.showSaveDialog, open: dialog.showOpenDialog } });
  store.asked = [];
  const queue = { save: [...(chosen?.save || [])], open: [...(chosen?.open || [])] };
  const reply = kind => async (...given) => {
    const options = given.length > 1 ? given[given.length - 1] || {} : given[0] || {};
    const file = queue[kind].shift() || null;
    store.asked.push({
      kind,
      title: String(options.title || ''),
      defaultPath: String(options.defaultPath || ''),
      extensions: (options.filters || []).flatMap(filter => filter.extensions || []),
      answered: file
    });
    if (!file) return kind === 'save' ? { canceled: true } : { canceled: true, filePaths: [] };
    return kind === 'save' ? { canceled: false, filePath: file } : { canceled: false, filePaths: [file] };
  };
  dialog.showSaveDialog = reply('save');
  dialog.showOpenDialog = reply('open');
  return true;
}

// Puts the program's own Open and Save windows back.
function restoreSystemWindows(electron) {
  const store = globalThis.brightdeskTestWindows;
  if (!store) return false;
  electron.dialog.showSaveDialog = store.own.save;
  electron.dialog.showOpenDialog = store.own.open;
  return true;
}

const inMain = action => `value => (${action})(process.mainModule.require('electron'), value)`;

// Reaches the program's main process, answers its windows with the files chosen, runs the steps, and always puts the
// program's own windows back. Without the main process the steps are recorded as not run, never as passed.
async function withSystemWindows(page, chosen, steps) {
  let main;
  try {
    main = await Page.open(page.mainPort, /./, 'node');
  } catch (error) {
    return { notRun: `The program's main process could not be reached with --inspect (${error.message}), so the system's Save and Open windows could not be answered.` };
  }
  try {
    await main.run(inMain(answerSystemWindows), chosen);
    return await steps(() => main.run('() => globalThis.brightdeskTestWindows.asked'));
  } finally {
    await main.run(inMain(restoreSystemWindows)).catch(() => {});
    main.close();
  }
}

// The order of the windows asked for, as "save:file, open:file".
const windowOrder = asked => asked.map(item => `${item.kind}:${item.answered && path.basename(item.answered)}`).join(', ');

// File > the page of the left rail, as a person clicks it.
async function openFilePage(page, id) {
  await page.click('File');
  await until(`the File ${id} page`, () =>
    page.run(`id => {
      const rail = document.querySelector('.bd-file-area:not([hidden]) .bd-file-rail button[data-page="' + id + '"]');
      if (!rail) return false;
      rail.click();
      return rail.getAttribute('aria-current') === 'page';
    }`, id)
  );
}

// Clicks a visible button whose words contain the text, inside the given part of the window.
const pressContaining = (page, within, words) =>
  until(`a button with "${words}"`, () =>
    page.run(`(within, words) => {
      const button = [...document.querySelectorAll(within + ' button')].find(item => item.getClientRects().length && !item.disabled && item.textContent.includes(words));
      if (!button) return false;
      button.click();
      return true;
    }`, within, words)
  );

// Accepts the Terms when the program asks for them (Linux packages do on first launch) and opens the work window.
async function openProduct(program, profile, internet) {
  const port = await freePort();
  const mainPort = await freePort();
  const child = start(program, profile, port, internet.port, [`--inspect=127.0.0.1:${mainPort}`]);
  const first = await Page.open(port, /(terms|index)\.html/i);
  if (/terms\.html/i.test(first.url)) {
    await until('the Terms', () =>
      first.run(`() => {
      const agree = document.querySelector('#agree');
      if (!agree) return false;
      agree.checked = true;
      agree.dispatchEvent(new Event('change', { bubbles: true }));
      const accept = document.querySelector('#accept');
      if (accept.disabled) return false;
      setTimeout(() => accept.click(), 50);
      return true;
    }`)
    );
  }
  first.close();
  const page = await Page.open(port, /index\.html/i);
  await until(
    'Brightdesk Database to finish opening',
    () => page.run("() => document.readyState === 'complete' && !!window.BrightdeskDatabaseUI?.database() && window.BrightdeskFrame?.isStarted() === true"),
    60
  );
  await pause(1500);
  page.mainPort = mainPort;
  return { child, page };
}

// Clicks a button inside the open question box, where the ribbon may have a button with the same words.
const clickInDialog = (page, label) =>
  until(`the button "${label}" in the open box`, () =>
    page.run(`label => {
      const box = [...document.querySelectorAll('dialog[open]')].at(-1);
      const button = box && [...box.querySelectorAll('button')].find(item => item.textContent.trim() === label && !item.disabled);
      if (!button) return false;
      button.click();
      return true;
    }`, label)
  , 15);

// Opens one of the ribbon tabs (Home, Create, ...).
const openTab = (page, name) =>
  until(`the ${name} tab`, () =>
    page.run(`name => {
      const tab = [...document.querySelectorAll('.ribbon-tab')].find(item => item.textContent.trim() === name && item.getClientRects().length);
      if (!tab) return false;
      tab.click();
      return true;
    }`, name)
  , 15);

// Answers a question box the product shows (a name for a table, say).
async function answer(page, question, words, button = 'OK') {
  await page.type(`dialog[open] input[aria-label="${question}"]`, words);
  await clickInDialog(page, button);
}

const database = page => page.run('() => JSON.parse(JSON.stringify(window.BrightdeskDatabaseUI.database()))');
const kept = page => page.run(`() => localStorage.getItem('${KEY}') || ''`);
// The value of one field in each row of the datasheet, top to bottom.
const column = (page, field) =>
  page.run(`field => [...document.querySelectorAll('#database-grid-wrap tbody tr')].map(row => row.querySelector('[aria-label="' + field + '"]')?.value).filter(value => value !== undefined)`, field);

async function addField(page, name, type) {
  await page.run(`type => {
    const kind = document.getElementById('database-field-type');
    kind.value = type;
    kind.dispatchEvent(new Event('change', { bubbles: true }));
  }`, type);
  await page.type('#database-field-name', name);
  await page.click('Add field');
}

async function addRecord(page, values) {
  await openTab(page, 'Home');
  await page.click('New record');
  for (const [field, value] of Object.entries(values)) await page.type(`#database-record-fields [aria-label="${field}"]`, String(value));
  await page.click('Add record');
}

async function search(page, words) {
  await page.type('#database-search', words);
  await page.run(`() => document.getElementById('database-search').dispatchEvent(new Event('input', { bubbles: true }))`);
  return until(`the records found for "${words}"`, async () => (await column(page, 'Item')).length && column(page, 'Item'), 15);
}

async function clearSearch(page) {
  await page.run(`() => {
    const box = document.getElementById('database-search');
    box.value = '';
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }`);
}

// One second of a quiet tone, made here, so dictation has real sound to work on without a microphone.
const DICTATE = `async () => {
  const sound = new Float32Array(16000);
  for (let i = 0; i < sound.length; i += 1) sound[i] = 0.05 * Math.sin((2 * Math.PI * 220 * i) / 16000);
  await window.brightdesk.startSpeech();
  try {
    const words = await window.brightdesk.recogniseSpeech(sound);
    return { started: true, answered: typeof words === 'string', words };
  } finally {
    await window.brightdesk.stopSpeech();
  }
}`;

async function main() {
  const program = process.argv[2] && path.resolve(process.argv[2]);
  if (!program || !fs.existsSync(program)) throw new Error('Give the path of the installed program.');
  const reportFile = process.argv.find(item => item.startsWith('--report='))?.slice('--report='.length);
  const label = process.argv.find(item => item.startsWith('--label='))?.slice('--label='.length) || 'installed program';

  const M = `BDD${crypto.randomBytes(5).toString('hex')}`;
  // Every place customer words appear: the table, the records, a query, an imported table and the folders on this computer.
  const words = {
    table: `Stock ${M}`,
    apple: `Apple ${M}`,
    pear: `Pear ${M}`,
    fig: `Fig ${M}`,
    query: `Big amounts ${M}`,
    imported: `Imported ${M}`,
    typedWhileFailing: `Added offline ${M}`,
    afterRepair: `After repair ${M}`
  };
  const work = fs.mkdtempSync(path.join(os.tmpdir(), `brightdesk-accept-${M}-`));
  // Files chosen in the system's windows, and another customer's Database where the saved database file is opened.
  const savedFolder = path.join(work, `Saved ${M}`);
  const csvFile = path.join(savedFolder, `Prices ${M}.csv`);
  const databaseFile = path.join(savedFolder, `Database ${M}.bddb`);
  const otherProfile = path.join(work, 'other-computer');
  let databaseSaved = null;
  const profile = path.join(work, 'customer');

  const cases = new Cases();
  const internet = await standInInternet();
  let child;
  let page;
  let fontAskedAt = Infinity;
  let cutAt = 0;
  let tornText = '';
  const report = {
    product: 'Brightdesk Database',
    label,
    program,
    platform: `${os.type()} ${os.release()} ${os.version?.() || ''} (${process.platform} ${process.arch})`,
    commit: process.env.GITHUB_SHA || null,
    startedAt: new Date().toISOString()
  };
  try {
    // ---------- First launch: offline from the start ----------
    ({ child, page } = await openProduct(program, profile, internet));
    await leaveHome(page);

    await cases.check('OF-003', 'Make a table, fields and records, edit a record, search, sort and filter with a saved query', async () => {
      // A new table, from the Create tab, the way a customer makes one.
      await openTab(page, 'Create');
      await page.click('Table');
      await answer(page, 'Name of the new table', words.table, 'Create');
      await until('the new table', async () => (await database(page)).tables.some(table => table.name === words.table));
      await addField(page, 'Item', 'text');
      await addField(page, 'Amount', 'number');
      await until('the two fields', async () => {
        const table = (await database(page)).tables.find(item => item.name === words.table);
        return ['Item', 'Amount'].every(name => table.fields.some(field => field.name === name));
      });
      await addRecord(page, { Item: words.apple, Amount: 5 });
      await addRecord(page, { Item: words.pear, Amount: 12 });
      await addRecord(page, { Item: words.fig, Amount: 30 });
      await until('three records in the datasheet', async () => (await column(page, 'Item')).length === 3);

      // Edit: Pear's amount is typed over in the datasheet, which saves when the box is left.
      await page.run(`pear => {
        const row = [...document.querySelectorAll('#database-grid-wrap tbody tr')].find(item => item.querySelector('[aria-label="Item"]')?.value === pear);
        const box = row.querySelector('[aria-label="Amount"]');
        box.focus();
        box.select();
      }`, words.pear);
      await page.send('Input.insertText', { text: '40' });
      await page.press('Tab');
      await until('the edited amount', async () => {
        const table = (await database(page)).tables.find(item => item.name === words.table);
        const amount = table.fields.find(field => field.name === 'Amount').id;
        const item = table.fields.find(field => field.name === 'Item').id;
        return table.rows.find(row => row.values[item] === words.pear)?.values[amount] === 40;
      });

      // Search: only the record with those words is left on show.
      const found = await search(page, words.pear);
      if (found.length !== 1 || found[0] !== words.pear) throw new Error(`Search showed ${JSON.stringify(found)}`);
      await clearSearch(page);
      await until('every record back on show', async () => (await column(page, 'Item')).length === 3);

      // Sort: by Amount from the ribbon's Sort by list.
      await openTab(page, 'Home');
      await page.run(`() => {
        const list = document.querySelector('select[aria-label="Sort by"]');
        const amount = [...list.options].find(option => /Amount/.test(option.text));
        list.value = amount.value;
        list.dispatchEvent(new Event('change', { bubbles: true }));
      }`);
      const sorted = await until('the records in order of amount', async () => {
        const items = await column(page, 'Item');
        return JSON.stringify(items) === JSON.stringify([words.apple, words.fig, words.pear]) && items;
      });

      // Filter and order with a query the customer writes in SQL, runs and keeps with the database.
      await openTab(page, 'Create');
      await page.click('SQL');
      const sql = `SELECT Item, Amount FROM [${words.table}] WHERE Amount > 10 ORDER BY Amount DESC`;
      await page.type('textarea[aria-label="SQL"]', sql);
      await page.click('Run');
      const shown = await until('the answer of the query', () =>
        page.run(`words => {
          const text = document.querySelector('#database-wrap .database-main').innerText;
          const at = words.map(word => text.indexOf(word));
          return at[0] >= 0 && at[1] >= 0 && text.indexOf(words[2]) < 0 && at[0] < at[1] ? text.slice(0, 400) : false;
        }`, [words.pear, words.fig, words.apple])
      );
      const query = await until('the query to be kept with the database', async () => (await database(page)).queries?.find(item => item.sql === sql));
      // The query is given a name of the customer's own.
      await page.run(`async name => {
        const word = [...document.querySelectorAll('button')].find(item => (item.getAttribute('aria-label') || item.textContent).trim() === 'Rename' && item.getClientRects().length);
        word.click();
      }`, words.query);
      await answer(page, 'Name', words.query);
      await until('the query name', async () => (await database(page)).queries?.some(item => item.id === query.id && item.name === words.query));
      // Back to the table's records.
      await page.click(words.table);
      await until('the datasheet again', async () => (await column(page, 'Item')).length === 3);

      await until('everything to be kept on this computer', async () => {
        const text = await kept(page);
        return [words.table, words.apple, words.pear, words.fig, words.query, 'Amount > 10'].every(word => text.includes(word));
      }, 15);
      return `table, Item and Amount fields and three records made through the window; Pear's amount edited to 40 in the datasheet; search left only ${JSON.stringify(found)}; sorting by Amount gave ${JSON.stringify(sorted)}; the SQL query "${sql}" showed Pear and Fig (largest first) but not Apple, was kept with the database and renamed`;
    });

    await cases.check('OF-003/OF-011 dictation', 'Dictation with the bundled speech model and no internet', async () => {
      const asked = internet.asked.length;
      const heard = await page.run(DICTATE);
      if (!heard.started || !heard.answered) throw new Error(JSON.stringify(heard));
      if (internet.asked.length !== asked) throw new Error(`Dictation asked the internet for: ${JSON.stringify(internet.asked.slice(asked))}`);
      const said = heard.words.trim()
        ? `it produced ${JSON.stringify(heard.words)} from the synthetic sound`
        : 'it produced no words from synthetic sound (expected)';
      return `the bundled speech model started, processed one second of generated sound and stopped without any network request; ${said} - speech recognition itself was not verified. A real microphone was not used: the test computers have none.`;
    });

    await cases.check('OF-004', 'A table exported as CSV by the product is brought back in through its own import steps', async () => {
      // The CSV the Export CSV button writes, made by the same function.
      const csv = await page.run(`name => {
        const db = window.BrightdeskDatabaseUI.database();
        return window.BrightdeskDatabaseService.toCSV(db, db.tables.find(table => table.name === name).id);
      }`, words.table);
      if (![words.apple, words.pear, words.fig].every(word => csv.includes(word))) throw new Error(`The CSV lost records: ${csv.slice(0, 300)}`);
      const rows = readCsv(csv);
      // What the "Bring in a file" window does with the rows of a chosen file once its Open window has closed.
      const made = await page.run(`(rows, name) => {
        const reader = window.BrightdeskTableImport;
        const plan = reader.plan(rows, { names: reader.hasNames(rows), order: 'dmy' });
        const result = window.BrightdeskDatabaseImport.importTable(window.BrightdeskDatabaseService, window.BrightdeskDatabaseUI.database(), { name, ...plan });
        if (!window.BrightdeskDatabaseUI.fits(result.database)) return { problem: 'too big' };
        window.BrightdeskDatabaseUI.replace(result.database, result.tableId);
        const table = result.database.tables.find(item => item.id === result.tableId);
        return { name: table.name, fields: table.fields.filter(field => !field.system).map(field => field.name + ':' + field.type), records: table.rows.length };
      }`, rows, words.imported);
      if (made.problem || made.records !== 3) throw new Error(JSON.stringify(made));
      const found = await search(page, words.fig);
      await clearSearch(page);
      await until('the imported table to be kept', async () => (await kept(page)).includes(words.imported), 15);
      await page.click(words.table);
      return `the product's CSV for the table held all three records; read back, it became the table "${made.name}" with ${made.records} records and fields ${JSON.stringify(made.fields)}, and search there found ${JSON.stringify(found)}. A CSV file brought in through the Open window, and the database file, are in "OF-004 Save and Open windows".`;
    });

    await cases.check('OF-004 Save and Open windows', "Bring in a CSV file through the system's Open window and save the whole database as a database file through the system's Save window", async () => {
      fs.mkdirSync(savedFolder, { recursive: true });
      // A CSV file on this computer, written with the product's own CSV of the table.
      const csv = await page.run(`name => {
        const db = window.BrightdeskDatabaseUI.database();
        return window.BrightdeskDatabaseService.toCSV(db, db.tables.find(table => table.name === name).id);
      }`, words.table);
      fs.writeFileSync(csvFile, csv);
      const tablesBefore = (await database(page)).tables.length;
      return withSystemWindows(page, { open: [csvFile], save: [databaseFile] }, async asked => {
        // External Data > CSV, Excel or Access file, answered with the CSV file in the Open window.
        await openTab(page, 'External Data');
        await page.click('CSV, Excel or Access file');
        await until('the "Bring in a file" box', () => page.run("() => [...document.querySelectorAll('dialog[open]')].some(box => box.textContent.includes('Bring in a file'))"), 30);
        await clickInDialog(page, 'Bring in');
        const brought = await until('the table from the CSV file', async () => {
          const db = await database(page);
          const table = db.tables.length === tablesBefore + 1 && db.tables.find(item => item.rows.length === 3 && JSON.stringify(item.rows).includes(words.fig) && item.name !== words.table && item.name !== words.imported);
          return table && { name: table.name, records: table.rows.length };
        }, 20);
        await until('the table from the CSV file to be kept', async () => (await kept(page)).includes(brought.name), 15);

        // External Data > Database file, answered with a database file in the Save window.
        await openTab(page, 'External Data');
        await page.click('Database file');
        const text = await until('the database file to be complete', () => {
          if (!fs.existsSync(databaseFile)) return false;
          const read = fs.readFileSync(databaseFile, 'utf8');
          try {
            JSON.parse(read);
            return read;
          } catch {
            return false;
          }
        }, 30);
        const left = fs.readdirSync(savedFolder).filter(name => !name.endsWith('.csv') && !name.endsWith('.bddb'));
        if (left.length) throw new Error(`The database writer left other files behind: ${left.join(', ')}`);
        const content = require('../src/database-care.js').unpack(text);
        const names = content.database.tables.map(table => table.name);
        const flat = JSON.stringify(content.database);
        if (![words.table, words.imported, brought.name].every(name => names.includes(name)) || ![words.apple, words.pear, words.fig].every(word => flat.includes(word)))
          throw new Error(`The database file lost something: ${JSON.stringify(names)}`);
        const windows = await asked();
        if (windowOrder(windows) !== `open:${path.basename(csvFile)}, save:${path.basename(databaseFile)}`) throw new Error(`Database asked for other windows than expected: ${windowOrder(windows)}`);
        if (!windows[0].extensions.includes('csv') || !windows[1].extensions.includes('bddb')) throw new Error(`The windows offered other file types: ${JSON.stringify(windows)}`);
        databaseSaved = { tables: names.length, bytes: Buffer.byteLength(text) };
        await openTab(page, 'Home');
        await page.click(words.table);
        return `External Data > CSV, Excel or Access file opened the system's Open window (file types include ${windows[0].extensions.slice(0, 5).join(', ')}…); answered with "${path.basename(csvFile)}", the "Bring in a file" box brought it in as the table "${brought.name}" with ${brought.records} records. External Data > Database file opened the system's Save window (suggested "${windows[1].defaultPath}", file type: ${windows[1].extensions.join(', ')}); answered with "${path.basename(databaseFile)}" in a folder of its own, Database wrote a whole database file of ${databaseSaved.bytes} bytes with all ${databaseSaved.tables} tables and their records, which Database's own reader read back, and left no other file behind. The windows were answered inside the program's main process, reached with --inspect, because an unattended test cannot click them.`;
      });
    });

    await pause(4000);
    page.close();
    await cutPower(child);

    // ---------- Second launch: offline, same customer, after a sudden stop ----------
    ({ child, page } = await openProduct(program, profile, internet));
    await leaveHome(page);

    await cases.check('OF-002/OF-003 reopen', 'Everything is there after a sudden stop and a restart', async () => {
      const text = await until('the earlier work', async () => {
        const value = await kept(page);
        return [words.table, words.apple, words.pear, words.fig, words.query, words.imported].every(word => value.includes(word)) && value;
      }, 20);
      const db = await database(page);
      const table = db.tables.find(item => item.name === words.table);
      const query = db.queries.find(item => item.name === words.query);
      const answerNow = await page.run(`(sql) => window.BrightdeskDatabaseQuery.run(window.BrightdeskDatabaseUI.database(), { sql }).rows.map(row => row.text[0])`, query.sql);
      if (JSON.stringify(answerNow) !== JSON.stringify([words.pear, words.fig])) throw new Error(`The kept query now answers ${JSON.stringify(answerNow)}`);
      await page.click(words.table);
      const found = await search(page, words.apple);
      await clearSearch(page);
      return `the table (${table.rows.length} records), the query and the imported table were kept (${text.length} characters stored); the kept query still answers ${JSON.stringify(answerNow)}; search found ${JSON.stringify(found)}`;
    });

    await cases.check('OF-011', 'Bundled fonts and language packs work offline; a language that is not provided only affects itself', async () => {
      const fonts = await page.run(`async () => {
        const library = await window.brightdeskFonts.call('getLibrary');
        const families = library.value?.families || [];
        const bundled = families.filter(item => item.distribution === 'bundled' && item.status === 'ready');
        const first = bundled.find(item => item.files?.length);
        const face = first && (await window.brightdeskFonts.call('loadFace', first.id, first.files[0].face.id));
        const bytes = face?.value?.byteLength ?? face?.value?.length ?? 0;
        return { bundled: bundled.length, family: first?.family, bytes, error: library.error?.message || face?.error?.message };
      }`);
      if (!fonts.bundled || !fonts.bytes) throw new Error(`Bundled fonts: ${JSON.stringify(fonts)}`);
      const languages = await page.run(`async () => {
        const packs = await window.brightdesk.listLanguagePacks();
        const code = (packs.available || []).map(pack => pack.code).find(item => !/^en/i.test(item));
        const installed = code ? await window.brightdesk.installLanguagePack(code) : null;
        const proofing = code ? await window.brightdesk.setProofingLanguage(code) : null;
        let missing;
        try { await window.brightdesk.installLanguagePack('zz-ZZ'); missing = 'accepted'; } catch (error) { missing = error.message; }
        return { offered: (packs.available || []).length, code, installed, proofing, missing };
      }`);
      if (!languages.installed?.ok) throw new Error(`Language pack: ${JSON.stringify(languages)}`);
      if (languages.missing === 'accepted') throw new Error('A language that is not provided was accepted.');
      if (!(await kept(page)).includes(words.pear)) throw new Error('The records changed.');
      return `${fonts.bundled} bundled font families, ${fonts.family} read (${fonts.bytes} bytes); language pack ${languages.code} of ${languages.offered} installed and chosen for proofing (${JSON.stringify(languages.proofing)}); a language that is not provided gave only its own message ("${languages.missing.slice(0, 120)}")`;
    });

    await cases.check('OF-011 spelling', 'A wrong word in a text box gets corrections offline', async () => {
      const set = await page.run("() => window.brightdesk.setProofingLanguage('en-AU')");
      await page.run(`() => {
        const box = document.createElement('textarea');
        box.id = 'spelling-box';
        box.style.cssText = 'position:fixed;left:200px;top:300px;width:600px;height:60px;z-index:2147483647;font:30px sans-serif;padding:0;border:0';
        (document.querySelector('dialog[open]') || document.body).append(box);
      }`);
      let choices = [];
      // The checker of Windows starts with the first word, so type again until it answers.
      for (let i = 0; i < 12 && choices.length < 4; i += 1) {
        await page.run("() => { const box = document.getElementById('spelling-box'); document.querySelector('.bd-spelling-menu')?.hidePopover(); box.value = ''; box.focus(); }");
        for (const key of 'recieved here ') {
          await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, text: key });
          await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key });
        }
        await new Promise(done => setTimeout(done, 1000));
        for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: 240, y: 318, button: 'right', clickCount: 1 });
        await new Promise(done => setTimeout(done, 500));
        choices = await page.run("() => [...document.querySelectorAll('.bd-spelling-menu button')].map(button => button.textContent)");
      }
      await page.run("() => { document.querySelector('.bd-spelling-menu')?.hidePopover(); document.getElementById('spelling-box').remove(); }");
      if (!choices.includes('received')) throw new Error(`Spelling: ${JSON.stringify({ set, choices })}`);
      return `"recieved" was found wrong and "received" was offered (${set.code || 'the checker of macOS'})`;
    });

    await cases.check('OF-007', 'The update check and a font download fail cleanly offline while records are still added and saved', async () => {
      fontAskedAt = Math.min(fontAskedAt, internet.asked.length);
      // Both optional requests start, and are left running while the customer adds a record.
      await page.run(`() => {
        const settle = promise => Promise.race([Promise.resolve(promise).then(value => ({ settled: true, value }), error => ({ settled: true, error: String(error?.message || error) })), new Promise(done => setTimeout(() => done({ settled: false }), 30000))]);
        window.__offlineCheck = (async () => {
          const library = (await window.brightdeskFonts.call('getLibrary')).value;
          const wanted = library.families.find(item => item.status === 'download-required');
          const download = wanted ? settle(window.brightdeskFonts.call('download', wanted.id)) : Promise.resolve({ settled: true, value: 'none to download' });
          const update = settle(window.brightdesk.checkForUpdates());
          const [fontResult, updateResult] = await Promise.all([download, update]);
          const after = wanted && (await window.brightdeskFonts.call('getLibrary')).value.families.find(item => item.id === wanted.id);
          return { font: wanted?.family, fontId: wanted?.id, fontResult, statusAfter: after?.status, updateResult };
        })();
      }`);
      await addRecord(page, { Item: words.typedWhileFailing, Amount: 7 });
      const outcome = await page.run('() => window.__offlineCheck');
      if (!outcome.fontResult.settled || !outcome.updateResult.settled) throw new Error(`An optional action did not finish: ${JSON.stringify(outcome)}`);
      if (outcome.fontId && (!outcome.fontResult.value?.error || outcome.statusAfter !== 'download-required'))
        throw new Error(`The font download claimed to work offline or left something behind: ${JSON.stringify(outcome)}`);
      await until('the record added meanwhile to be kept', async () => (await kept(page)).includes(words.typedWhileFailing), 15);
      return `font "${outcome.font}" download ended with "${String(outcome.fontResult.value?.error?.message || '').slice(0, 120)}" and stayed not downloaded; update check answered ${JSON.stringify(outcome.updateResult.value || outcome.updateResult.error).slice(0, 160)}; a record added meanwhile through the New record pane was saved`;
    });

    await cases.check('OF-008', 'After reconnecting, without a restart, the optional action works again and nothing is repeated by itself', async () => {
      internet.connected = true;
      const before = internet.asked.length;
      await pause(10000);
      const unasked = internet.asked.slice(before).filter(target => !UPDATE_HOSTS.test(target));
      if (unasked.length) throw new Error(`Requests nobody asked for after reconnecting: ${JSON.stringify(unasked)}`);
      await page.run("() => window.brightdeskFonts.call('refreshCatalogue')");
      if (!internet.reached.includes(FONT_HOST)) throw new Error('Asking for new fonts did not reach the catalogue after reconnecting.');
      const text = await kept(page);
      if (![words.pear, words.typedWhileFailing, words.imported, words.query].every(word => text.includes(word))) throw new Error('The work changed after reconnecting.');
      return 'nothing was asked for in the 10 seconds after reconnecting (the failed font download was not repeated); asking for new fonts reached the catalogue again; the records were unchanged';
    });
    internet.connected = false;

    // ---------- A save cut off part way, then a sudden stop ----------
    // Chromium writes each saved value whole, so a save cannot be torn at a chosen byte from outside. What a torn save
    // would leave is put in its place instead: the saved database cut off after the first record of the Stock table
    // that follows Pear, so Apple and Pear are whole in it and what comes later is not.
    tornText = await kept(page);
    const afterPear = tornText.indexOf('}', tornText.indexOf(words.pear));
    cutAt = tornText.indexOf('}', afterPear + 1) + 1;
    tornText = tornText.slice(0, cutAt + 40);
    await page.run(`(key, text) => localStorage.setItem(key, text)`, KEY, tornText);
    await pause(4000);
    page.close();
    await cutPower(child);

    // ---------- Third launch: the product finds the damaged save ----------
    ({ child, page } = await openProduct(program, profile, internet));

    await cases.check('OF-005', 'A saved database cut off part way is found damaged, kept aside, and what is whole in it opens', async () => {
      const told = await until('the message about the damaged database', () =>
        page.run(`() => {
          const box = [...document.querySelectorAll('dialog[open]')].find(item => /damaged/i.test(item.getAttribute('aria-label') || ''));
          return box ? box.innerText.slice(0, 400) : false;
        }`)
      , 30);
      const copy = await page.run(`key => localStorage.getItem(key) || ''`, DAMAGED);
      if (copy !== tornText) throw new Error(`The damaged copy was not kept as it was (${copy.length} of ${tornText.length} characters).`);
      await clickInDialog(page, 'Close');
      await leaveHome(page);
      const db = await database(page);
      const table = db.tables.find(item => item.name === words.table);
      if (!table) throw new Error(`The table was not saved from the damaged database: ${JSON.stringify(db.tables.map(item => item.name))}`);
      const item = table.fields.find(field => field.name === 'Item')?.id;
      const items = table.rows.map(row => row.values[item]);
      if (!items.includes(words.apple) || !items.includes(words.pear)) throw new Error(`The whole records were not saved: ${JSON.stringify(items)}`);
      // The product goes on working: a new record is added and saved over the damaged one.
      await page.click(words.table);
      await addRecord(page, { Item: words.afterRepair, Amount: 1 });
      await until('the new record to be saved', async () => {
        const text = await kept(page);
        return text.includes(words.afterRepair) && text.includes(words.apple) && (() => { try { JSON.parse(text); return true; } catch { return false; } })();
      }, 15);
      return `the product said "${told.replace(/\s+/g, ' ').slice(0, 200)}"; the cut-off text was kept aside unchanged (${copy.length} characters, cut at ${cutAt + 40}); the table came back with ${JSON.stringify(items)}; a new record was then added and saved as a whole database. The cut-off save was put in place by this check, because Chromium writes each saved value whole and its own writes cannot be stopped at a chosen byte from outside.`;
    });
    page.close();
    await cutPower(child);
    page = null;
    child = null;

    // ---------- Another customer's Database: the saved database file opened through the system's Open window ----------
    await cases.check('OF-004 open the database file', "Open the saved database file on another customer's Database through File > Open > This computer and the system's Open window", async () => {
      if (!databaseSaved) return { notRun: 'No database file was saved in "OF-004 Save and Open windows", so there was nothing to open.' };
      ({ child, page } = await openProduct(program, otherProfile, internet));
      try {
        return await withSystemWindows(page, { open: [databaseFile] }, async asked => {
          await openFilePage(page, 'open');
          await pressContaining(page, '.bd-file-area:not([hidden])', 'This computer');
          const opened = await until('the database from the file', async () => {
            const db = await database(page);
            const table = db.tables.find(item => item.name === words.table);
            return db.tables.length === databaseSaved.tables && table && [words.apple, words.pear, words.fig].every(word => JSON.stringify(table.rows).includes(word)) && db;
          }, 30);
          await until('the opened database to be kept', async () => (await kept(page)).includes(words.fig), 15);
          const windows = await asked();
          if (windowOrder(windows) !== `open:${path.basename(databaseFile)}`) throw new Error(`Database asked for other windows than expected: ${windowOrder(windows)}`);
          if (!windows[0].extensions.includes('bddb')) throw new Error(`The Open window offered other file types: ${JSON.stringify(windows)}`);
          // The table is picked in the list, as a person would, before searching it.
          await openTab(page, 'Home');
          await page.click(words.table);
          const found = await search(page, words.fig);
          await clearSearch(page);
          return `on another customer's Database, File > Open > This computer opened the system's Open window (file type: ${windows[0].extensions.join(', ')}); answered with the saved "${path.basename(databaseFile)}", Database showed all ${opened.tables.length} tables with their records, kept them on this computer, and search found ${JSON.stringify(found)}. The window was answered inside the program's main process, reached with --inspect.`;
        });
      } finally {
        page.close();
        await cutPower(child);
        page = null;
        child = null;
      }
    });

    // ---------- What went out ----------
    await cases.check('OF-010', 'No customer words, file names or folders were sent; only allowed places were asked for', async () => {
      const leaks = findWords(internet.carried, [M, profile, work]);
      if (leaks.length) throw new Error(`Customer words in requests: ${JSON.stringify(leaks)}`);
      const places = [...new Set(internet.asked)];
      const outside = places.filter(target => target !== FONT_HOST && !UPDATE_HOSTS.test(target));
      if (outside.length) throw new Error(`Places outside the allowlist: ${JSON.stringify(outside)}`);
      const earlyFont = internet.asked.slice(0, fontAskedAt).filter(target => target === FONT_HOST);
      if (earlyFont.length) throw new Error('The font catalogue was asked before the customer asked for a font.');
      return `${internet.carried.length} requests were inspected (start lines, headers and the start of each secure connection; the stand-in hangs up there, so nothing more could be sent); none carried the marker ${M}, the table, record or query names, or the customer folders. Places asked for: ${places.join(', ') || 'none'}`;
    });

    cases.record('OF-012', 'Not run', 'Brightdesk Database keeps one storage format (brightdesk-database-v1); there is no earlier format to move from, so there is no migration to test.');
    report.notRun = [
      { id: 'OF-004 CSV file written', reason: 'Export CSV hands the file to the browser engine\'s own download window, which is not answered here. Bringing in a CSV file, saving the database file and opening it are covered by "OF-004 Save and Open windows" and "OF-004 open the database file".' },
      { id: 'OF-005 torn write by the product itself', reason: 'Chromium writes each saved value whole; the cut-off save was put in place by the check. Database files (.bddb) are written to a .part file and renamed, but only after the system Save window.' },
      { id: 'OF-007 language-resource download', reason: 'Brightdesk Database offers no online language-resource download; its language packs are bundled.' },
      { id: 'OF-011 spelling', reason: 'No spelling dictionary comes with this build (Gap on Windows and Linux); macOS uses its own checker, which this check cannot read (Not run).' },
      { id: 'OF-012', reason: 'There is only one storage format, so there is no migration.' },
      { id: 'OF-003 dictation words', reason: 'The test computers have no microphone; only generated sound was used, so speech recognition itself was not verified.' }
    ];
  } catch (error) {
    const view = page ? await page.describe().catch(() => 'window gone') : 'no window';
    cases.record('run', 'Fail', `${error.message}\nWindow: ${view}\nProgram said: ${child?.said.slice(-1500)}`);
  } finally {
    page?.close();
    if (child) await cutPower(child);
    internet.close();
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }

  report.finishedAt = new Date().toISOString();
  report.cases = cases.results;
  report.addresses = [...new Set(internet.asked)];
  if (reportFile) {
    fs.mkdirSync(path.dirname(path.resolve(reportFile)), { recursive: true });
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  }
  const failed = cases.failed();
  if (failed.length) throw new Error(`${failed.length} offline acceptance case(s) failed on ${label}: ${failed.map(item => item.id).join(', ')}`);
  const open = cases.results.filter(item => item.result !== 'Pass').map(item => `${item.id} (${item.result})`);
  console.log(`No offline acceptance case failed on ${label} (${report.platform}).${open.length ? ` Not passed and recorded as such: ${open.join(', ')}.` : ''}`);
}

module.exports = { answerSystemWindows, findWords, readCsv, openProduct, restoreSystemWindows };

if (require.main === module)
  main().then(
    () => process.exit(0),
    error => {
      console.error(error.message);
      process.exit(1);
    }
  );
