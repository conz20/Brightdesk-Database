'use strict';

// The installed acceptance check (scripts/verify-installed-acceptance.js) is only as good as its stand-in internet
// and the product behaviour it leans on. These checks prove the stand-in keeps what each request carried and that
// customer words are found in it, that the CSV the product writes is read back whole, and that a saved database
// cut off part way still gives back its whole records.

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');

const { standInInternet } = require('../scripts/verify-offline-work.js');
const { findWords, readCsv } = require('../scripts/verify-installed-acceptance.js');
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
// The check answers the system's Save and Open windows inside the program's main process. The helpers are sent
// there as text, so they must work on their own in a fresh context; what they make is compared as plain values.
const vm = require("node:vm");
const {
  answerFileWindows,
  restoreFileWindows,
  answerDownloads,
  restoreDownloads,
} = require("../scripts/verify-installed-acceptance.js");

const plain = (value) => JSON.parse(JSON.stringify(value));
function freshMainWithFileWindows() {
  const calls = [];
  const save = async (...given) => {
    calls.push(["save", given]);
    return { canceled: true, filePath: undefined };
  };
  const open = async (...given) => {
    calls.push(["open", given]);
    return { canceled: true, filePaths: [] };
  };
  const electron = { dialog: { showSaveDialog: save, showOpenDialog: open } };
  const context = vm.createContext({});
  const run = (helper, value) =>
    vm.runInContext(`(${helper})`, context)(electron, value);
  return {
    electron,
    save,
    open,
    calls,
    run,
    asked: () =>
      plain(vm.runInContext("globalThis.brightdeskTestFiles.asked", context)),
  };
}

test("the Save window is answered with the chosen file, and what Database asked for is noted", async () => {
  const main = freshMainWithFileWindows();
  assert.equal(
    main.run(answerFileWindows, { save: ["/work/Shop.bddb"] }),
    true,
  );
  const answer = await main.electron.dialog.showSaveDialog(
    { id: 1 },
    {
      defaultPath: "Shop.bddb",
      filters: [{ name: "Brightdesk database", extensions: ["bddb"] }],
    },
  );
  assert.deepEqual(plain(answer), {
    canceled: false,
    filePath: "/work/Shop.bddb",
  });
  assert.deepEqual(main.asked(), [
    {
      kind: "save",
      suggested: "Shop.bddb",
      extensions: ["bddb"],
      answered: "/work/Shop.bddb",
    },
  ]);
  assert.equal(main.calls.length, 0, "the real Save window never opened");
});

test("the Open window is answered from its own list, and a window nobody expected is cancelled", async () => {
  const main = freshMainWithFileWindows();
  main.run(answerFileWindows, { open: ["/work/Shop.bddb"] });
  const opened = await main.electron.dialog.showOpenDialog(
    { id: 1 },
    {
      properties: ["openFile"],
      filters: [{ name: "Brightdesk database", extensions: ["bddb"] }],
    },
  );
  const saved = await main.electron.dialog.showSaveDialog({
    defaultPath: "Unexpected",
  });
  const again = await main.electron.dialog.showOpenDialog({
    properties: ["openFile"],
  });
  assert.deepEqual(plain(opened), {
    canceled: false,
    filePaths: ["/work/Shop.bddb"],
  });
  assert.equal(
    plain(saved).canceled,
    true,
    "a Save window is not answered with a file chosen for opening",
  );
  assert.deepEqual(plain(again), { canceled: true, filePaths: [] });
  assert.deepEqual(
    main.asked().map((item) => [item.kind, item.answered]),
    [
      ["open", "/work/Shop.bddb"],
      ["save", null],
      ["open", null],
    ],
  );
});

test("the program's own windows come back afterwards, and putting them back without answering changes nothing", () => {
  const main = freshMainWithFileWindows();
  assert.equal(main.run(restoreFileWindows), false);
  main.run(answerFileWindows, {});
  main.run(answerFileWindows, {});
  assert.notEqual(main.electron.dialog.showSaveDialog, main.save);
  assert.equal(main.run(restoreFileWindows), true);
  assert.equal(
    main.electron.dialog.showSaveDialog,
    main.save,
    "answering twice still restores the real Save window",
  );
  assert.equal(
    main.electron.dialog.showOpenDialog,
    main.open,
    "answering twice still restores the real Open window",
  );
});

test("the installed check saves and opens the database file, and lists only the file kinds it does not do as not run", () => {
  const check = require("node:fs").readFileSync(
    require("node:path").join(
      __dirname,
      "..",
      "scripts",
      "verify-installed-acceptance.js",
    ),
    "utf8",
  );
  assert.match(check, /cases\.check\('OF-004 database file'/);
  assert.match(check, /--inspect=127\.0\.0\.1:\$\{mainPort\}/);
  assert.doesNotMatch(check, /id: 'OF-004 file read and written'/);
  assert.match(check, /cases\.check\('OF-004 CSV through the Open window'/);
  assert.doesNotMatch(check, /id: 'OF-004 CSV, Excel and Access files'/);
  assert.match(check, /cases\.check\('OF-004 Excel and Access files'/);
  assert.match(check, /cases\.check\('OF-004 CSV written'/);
  assert.doesNotMatch(check, /id: 'OF-004 CSV written'/);
  assert.doesNotMatch(check, /id: 'OF-004 Excel and Access files, CSV written'/);
});

// Export CSV saves through the browser engine's download step. The check answers that step in the main process
// with the helpers below, sent there as text, so they must work on their own in a fresh context.
const { EventEmitter } = require("node:events");
function freshMainWithDownloads() {
  const defaultSession = new EventEmitter();
  const windowSession = new EventEmitter();
  const electron = {
    session: { defaultSession },
    webContents: {
      getAllWebContents: () => [{ session: windowSession }, { session: defaultSession }],
    },
  };
  const context = vm.createContext({});
  const run = (helper, value) => vm.runInContext(`(${helper})`, context)(electron, value);
  const download = (session, name) => {
    const item = new EventEmitter();
    item.getFilename = () => name;
    item.getMimeType = () => "text/csv";
    item.setSavePath = (file) => {
      item.savedTo = file;
    };
    session.emit("will-download", {}, item);
    return item;
  };
  return {
    defaultSession,
    windowSession,
    run,
    download,
    asked: () => plain(vm.runInContext("globalThis.brightdeskTestDownloads.asked", context)),
  };
}

test("the download step is answered with the chosen file in every session, and how it ended is noted", () => {
  const main = freshMainWithDownloads();
  assert.equal(main.run(answerDownloads, "/work/Prices.csv"), 2);
  const item = main.download(main.windowSession, "prices.csv");
  assert.equal(item.savedTo, "/work/Prices.csv");
  assert.deepEqual(main.asked(), [
    { suggested: "prices.csv", type: "text/csv", answered: "/work/Prices.csv", state: "progressing" },
  ]);
  item.emit("done", {}, "completed");
  assert.equal(main.asked()[0].state, "completed");
});

test("answering the download step again does not answer it twice, and restoring removes the answer", () => {
  const main = freshMainWithDownloads();
  main.run(answerDownloads, "/work/First.csv");
  main.run(answerDownloads, "/work/Second.csv");
  assert.equal(main.windowSession.listenerCount("will-download"), 1);
  assert.equal(main.defaultSession.listenerCount("will-download"), 1);
  assert.equal(main.download(main.defaultSession, "a.csv").savedTo, "/work/Second.csv");
  assert.equal(main.run(restoreDownloads), true);
  assert.equal(main.windowSession.listenerCount("will-download"), 0);
  assert.equal(main.defaultSession.listenerCount("will-download"), 0);
  assert.equal(main.download(main.windowSession, "b.csv").savedTo, undefined);
});
