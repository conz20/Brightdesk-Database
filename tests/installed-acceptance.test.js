'use strict';

// The installed acceptance check (scripts/verify-installed-acceptance.js) is only as good as its stand-in internet
// and the product behaviour it leans on. These checks prove the stand-in keeps what each request carried and that
// customer words are found in it, that the CSV the product writes is read back whole, and that a saved database
// cut off part way still gives back its whole records.

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');

const { standInInternet } = require('../scripts/verify-offline-work.js');
const vm = require('node:vm');
const { findWords, readCsv, answerSystemWindows, restoreSystemWindows } = require('../scripts/verify-installed-acceptance.js');
const service = require('../src/database-service.js');
const care = require('../src/database-care.js');
const reader = require('../src/table-import.js');
const bulk = require('../src/database-import.js');

function send(port, ...parts) {
  return new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1', async () => {
      for (const part of parts) {
        socket.write(part);
        await new Promise(done => setTimeout(done, 100));
      }
    });
    socket.on('data', () => {});
    socket.on('error', () => {});
    socket.on('close', resolve);
    setTimeout(() => socket.destroy(), 1500);
  });
}

test('customer words in an address, a header or the start of a secure connection are found', async () => {
  const internet = await standInInternet();
  try {
    const marker = 'BDDtestmarker';
    await send(internet.port, `GET http://example.invalid/search?q=${encodeURIComponent(`Pear ${marker}`)} HTTP/1.1\r\nHost: example.invalid\r\n\r\n`);
    await send(internet.port, `POST http://example.invalid/ HTTP/1.1\r\nX-Record: ${marker}\r\n\r\n`);
    internet.connected = true;
    // A secure connection begins with a greeting that names the server; a leaking product could hide words there.
    await send(internet.port, 'CONNECT telemetry.invalid:443 HTTP/1.1\r\n\r\n', Buffer.concat([Buffer.from([0x16, 0x03, 0x01]), Buffer.from(`${marker}.telemetry.invalid`)]));
    await send(internet.port, 'CONNECT github.com:443 HTTP/1.1\r\n\r\n', Buffer.from([0x16, 0x03, 0x01, 0x00, 0x05]));

    assert.deepEqual(internet.asked, ['http://example.invalid/search?q=Pear%20BDDtestmarker', 'http://example.invalid/', 'telemetry.invalid:443', 'github.com:443']);
    const found = findWords(internet.carried, [marker, `Pear ${marker}`]);
    assert.deepEqual([...new Set(found.map(item => item.target))], ['http://example.invalid/search?q=Pear%20BDDtestmarker', 'http://example.invalid/', 'telemetry.invalid:443']);
    assert.equal(
      found.some(item => item.target === 'github.com:443'),
      false
    );
  } finally {
    internet.close();
  }
});

test('a request without customer words passes', () => {
  assert.deepEqual(findWords([{ target: 'github.com:443', bytes: Buffer.from('CONNECT github.com:443 HTTP/1.1\r\n\r\n') }], ['BDDtestmarker', '/tmp/brightdesk-accept-BDDtestmarker']), []);
});

// A table with the awkward values a CSV has to carry: commas, quote marks and a line break inside one value.
function stock() {
  let db = service.createDatabase({ name: 'Test' });
  db = service.addTable(db, { name: 'Stock BDDtestmarker' });
  const table = db.tables.at(-1).id;
  db = service.addField(db, table, { name: 'Item', type: 'text' });
  db = service.addField(db, table, { name: 'Amount', type: 'number' });
  const [, item, amount] = db.tables.at(-1).fields.map(field => field.id);
  db = service.addRecord(db, table, { [item]: 'Apple, red', [amount]: 5 });
  db = service.addRecord(db, table, { [item]: 'Pear "green"', [amount]: 40 });
  db = service.addRecord(db, table, { [item]: 'Fig\nlate', [amount]: 30 });
  return { db, table, item, amount };
}

test('the CSV the product writes is read back whole and brought in as a new table', () => {
  const { db, table } = stock();
  const rows = readCsv(service.toCSV(db, table));
  assert.equal(rows.length, 4);
  assert.deepEqual(
    rows.slice(1).map(row => row.slice(1)),
    [
      ['Apple, red', '5'],
      ['Pear "green"', '40'],
      ['Fig\nlate', '30']
    ]
  );
  const plan = reader.plan(rows, { names: reader.hasNames(rows), order: 'dmy' });
  const made = bulk.importTable(service, db, { name: 'Imported', ...plan });
  const imported = made.database.tables.find(other => other.id === made.tableId);
  assert.equal(imported.rows.length, 3);
  const amount = imported.fields.find(field => field.name === 'Amount');
  assert.equal(amount.type, 'number');
  assert.deepEqual(
    imported.rows.map(row => row.values[amount.id]),
    [5, 40, 30]
  );
});

test('a saved database cut off after a record gives back the records that are whole', () => {
  const { db, item } = stock();
  const text = JSON.stringify(db);
  // Cut where the acceptance check cuts: after the record that follows Pear's values, part way into the next.
  const afterPear = text.indexOf('}', text.indexOf('Pear \\"green\\"'));
  const cut = text.slice(0, text.indexOf('}', afterPear + 1) + 1 + 40);
  assert.throws(() => JSON.parse(cut));
  const { database: mended } = care.repair(care.unpack(cut).database);
  const table = mended.tables.find(other => other.name === 'Stock BDDtestmarker');
  const items = table.rows.map(row => row.values[item]);
  assert.ok(items.includes('Apple, red'));
  assert.ok(items.includes('Pear "green"'));
  assert.ok(!items.includes('Fig\nlate'));
});

// The check sends these helpers to the program's main process as text, so they must work on their own there.
// What they make belongs to that other context, so it is compared as plain values.
const plain = value => JSON.parse(JSON.stringify(value));
function inFreshMainProcess() {
  const own = { save: async () => ({ canceled: true, own: 'save' }), open: async () => ({ canceled: true, filePaths: [], own: 'open' }) };
  const electron = { dialog: { showSaveDialog: own.save, showOpenDialog: own.open } };
  const context = vm.createContext({});
  const run = (helper, value) => vm.runInContext(`(${helper})`, context)(electron, value);
  return { electron, own, run, asked: () => vm.runInContext('globalThis.brightdeskTestWindows.asked', context) };
}

test('the Save and Open windows are answered in order with the files chosen, and a window nobody expected is cancelled', async () => {
  const main = inFreshMainProcess();
  const window = { id: 1 };
  assert.equal(main.run(answerSystemWindows, { open: ['/work/Prices.csv', '/work/Database.bddb'], save: ['/work/Database.bddb'] }), true);
  const { dialog } = main.electron;
  assert.deepEqual(plain(await dialog.showOpenDialog(window, { properties: ['openFile'], filters: [{ name: 'CSV, Excel and Access files', extensions: ['csv', 'xlsx', 'bddb'] }] })), { canceled: false, filePaths: ['/work/Prices.csv'] });
  assert.deepEqual(plain(await dialog.showSaveDialog(window, { defaultPath: 'My database.bddb', filters: [{ name: 'Brightdesk database', extensions: ['bddb'] }] })), { canceled: false, filePath: '/work/Database.bddb' });
  assert.deepEqual(plain(await dialog.showOpenDialog(window, { filters: [{ extensions: ['bddb'] }] })), { canceled: false, filePaths: ['/work/Database.bddb'] });
  assert.deepEqual(plain(await dialog.showSaveDialog(window, { title: 'Unexpected' })), { canceled: true });
  assert.deepEqual(plain(await dialog.showOpenDialog({ title: 'Link to a file' })), { canceled: true, filePaths: [] });
  assert.deepEqual(
    plain(main.asked()).map(item => [item.kind, item.answered, item.extensions.join(',')]),
    [
      ['open', '/work/Prices.csv', 'csv,xlsx,bddb'],
      ['save', '/work/Database.bddb', 'bddb'],
      ['open', '/work/Database.bddb', 'bddb'],
      ['save', null, ''],
      ['open', null, '']
    ]
  );
  assert.equal(main.asked()[1].defaultPath, 'My database.bddb');
  assert.equal(main.asked()[4].title, 'Link to a file');
});

test('answering again starts a new list, and the program gets its own windows back afterwards', async () => {
  const main = inFreshMainProcess();
  main.run(answerSystemWindows, { save: ['/work/first.bddb'] });
  await main.electron.dialog.showSaveDialog({}, {});
  main.run(answerSystemWindows, { open: ['/work/first.bddb'] });
  assert.deepEqual(plain(main.asked()), []);
  assert.deepEqual(plain(await main.electron.dialog.showSaveDialog({}, {})), { canceled: true });
  assert.equal(main.run(restoreSystemWindows), true);
  assert.equal(main.electron.dialog.showSaveDialog, main.own.save);
  assert.equal(main.electron.dialog.showOpenDialog, main.own.open);
});

test('putting the windows back without having answered them changes nothing', () => {
  const main = inFreshMainProcess();
  assert.equal(main.run(restoreSystemWindows), false);
  assert.equal(main.electron.dialog.showSaveDialog, main.own.save);
});
