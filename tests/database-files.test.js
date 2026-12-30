'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const service = require('../src/database-service.js');
const query = require('../src/database-query.js');
const care = require('../src/database-care.js');
const linked = require('../src/database-linked.js');
const templates = require('../src/database-templates.js');
const { createDatabaseVault } = require('../src/database-vault.js');
const { connectDatabaseDesktop } = require('../src/database-desktop.js');
const { readTableFile } = require('../src/table-file.js');

function shop() {
  let db = service.createDatabase({ name: 'Shop' }, { tableId: 'towns' });
  db = service.addField(db, 'towns', { name: 'Town' }, { id: 'town' });
  db = service.addRecord(db, 'towns', { town: 'Perth' }, { id: 'perth' });
  db = service.addTable(db, { name: 'People' }, { id: 'people' });
  db = service.addField(db, 'people', { name: 'Name' }, { id: 'name' });
  db = service.addField(db, 'people', { name: 'Town', type: 'lookup', link: { table: 'towns' } }, { id: 'home' });
  db = service.addField(db, 'people', { name: 'Age', type: 'number' }, { id: 'age' });
  return service.addRecord(db, 'people', { name: 'Ann', home: 'perth', age: 40 }, { id: 'ann' });
}

/* ---------- compact and repair ---------- */
test('a healthy database is left as it is', () => {
  const db = shop();
  const { database, found } = care.repair(db);
  assert.deepEqual(found, []);
  assert.deepEqual(database.tables, db.tables);
});

test('repair mends what is broken and says what it did', () => {
  const db = structuredClone(shop());
  const people = db.tables[1];
  people.rows[0].values.home = 'gone';
  people.rows[0].values.left = 'over from a deleted field';
  people.rows[0].values.age = 'forty';
  people.rows.push({ id: 'ann', values: { name: 'Twin' } });
  people.colours = [{ field: 'missing', is: 'is', value: '1', colour: 'red' }];
  people.rule = { formula: '[Nothing]>1' };
  db.queries = [{ id: 'q', name: 'Old', table: 'gone', columns: [] }];
  const { database, found } = care.repair(db);
  const [ann, twin] = database.tables[1].rows;
  assert.deepEqual([ann.values.home, ann.values.age, 'left' in ann.values], [null, null, false]);
  assert.notEqual(twin.id, 'ann');
  assert.equal(twin.values.home, null);
  assert.equal(database.tables[1].rule, undefined);
  assert.deepEqual(database.tables[1].colours, []);
  assert.equal(database.queries.length, 1);
  for (const word of [/same number/, /not there/, /deleted fields/, /does not suit/, /Old uses a table/])
    assert.ok(
      found.some(line => word.test(line)),
      String(word)
    );
  assert.deepEqual(
    care.repair(database).found.filter(line => !/Old uses/.test(line)),
    []
  );
});

test('a database that was cut off is saved as far as it goes', () => {
  let db = shop();
  db = service.addRecords(
    db,
    'people',
    Array.from({ length: 50 }, (_, index) => ({
      name: `Person "${index}" {[`,
      age: index
    }))
  );
  const text = JSON.stringify(db);
  const half = care.salvage(text.slice(0, Math.floor(text.length * 0.8)));
  const { database } = care.repair(half);
  assert.equal(database.tables[1].name, 'People');
  assert.ok(database.tables[1].rows.length > 20 && database.tables[1].rows.length < 51);
  assert.deepEqual(care.salvage(text), db);
  assert.equal(care.salvage('nothing to see'), null);
  assert.equal(care.salvage('{"tables":'), null);
});

/* ---------- database files ---------- */
test('a database file holds the database and its files', () => {
  const db = shop();
  const text = care.pack({
    database: db,
    files: [{ id: 'f', name: 'a.txt', type: 'text/plain', data: 'YQ==' }]
  });
  const made = care.unpack(text);
  assert.deepEqual(made.database, db);
  assert.equal(made.files[0].name, 'a.txt');
  assert.equal(care.unpack(JSON.stringify(db)).database.name, 'Shop');
  assert.throws(() => care.unpack('{"a":1}'), /not a Brightdesk database/);
  assert.throws(() => care.unpack('hello'), /not a Brightdesk database/);
  assert.ok(care.unpack(care.pack({ locked: { keyId: 'x' }, uses: ['f'] })).locked);
  assert.deepEqual(care.usedFiles(care.pack({ locked: { keyId: 'x' }, uses: ['f'] })), ['f']);
});

/* ---------- the password ---------- */
const vaultFor = () => createDatabaseVault({ cost: 2 ** 14 });
test('only the right password opens a locked database', async () => {
  const password = randomUUID();
  const vault = vaultFor();
  const protection = await vault.protect(password);
  const sealed = vault.seal(protection, 'all my records '.repeat(500));
  assert.ok(!JSON.stringify(sealed).includes('my records'));
  assert.ok(JSON.stringify(sealed).length < 2000, 'the text is made smaller first');
  const later = vaultFor();
  assert.throws(() => later.seal(protection, 'x'), /locked/);
  await assert.rejects(later.unlock(sealed, randomUUID()), /not the right password/);
  assert.equal(await later.unlock(sealed, password), 'all my records '.repeat(500));
  const files = later.sealBytes(protection, Buffer.from('a file'));
  assert.ok(!files.includes('a file'));
  assert.equal(later.openBytes(files).toString(), 'a file');
  assert.equal(later.openBytes(Buffer.from('plain')).toString(), 'plain');
  later.lock(protection);
  assert.throws(() => later.openBytes(files), /locked/);
});

test('a changed or damaged locked database is noticed', async () => {
  const password = randomUUID();
  const vault = vaultFor();
  const sealed = vault.seal(await vault.protect(password), 'words');
  const bytes = Buffer.from(sealed.body.data, 'base64');
  bytes[0] ^= 1;
  await assert.rejects(vaultFor().unlock({ ...sealed, body: { ...sealed.body, data: bytes.toString('base64') } }, password), /damaged/);
  const next = randomUUID();
  const changed = { ...sealed, ...(await vault.changePassword(sealed, next)) };
  await assert.rejects(vaultFor().unlock(changed, password), /not the right password/);
  assert.equal(await vaultFor().unlock(changed, next), 'words');
});

/* ---------- linked tables ---------- */
const sheet = rows => [{ name: 'Stock', rows }];
const FIRST = [
  ['Code', 'Amount', 'Seen'],
  ['A1', '5', '3/02/2026'],
  ['B2', '7', '']
];
function withLink() {
  return linked.link(service, shop(), {
    name: 'Stock',
    path: '/x/stock.csv',
    sheet: sheet(FIRST)[0],
    names: true,
    order: 'dmy'
  });
}
const rowsOf = (db, id) => db.tables.find(table => table.id === id).rows.map(row => Object.values(row.values).slice(-3));

test('a linked table follows its file', () => {
  const { database, tableId } = withLink();
  const table = database.tables.find(other => other.id === tableId);
  assert.deepEqual(
    table.fields.map(field => field.type),
    ['text', 'text', 'number', 'date']
  );
  const next = linked.refresh(
    service,
    database,
    tableId,
    sheet([
      ['Seen', 'Code', 'Amount', 'Place'],
      ['', 'B2', '8', 'Shed'],
      ['4/02/2026', 'C3', '1', '']
    ])
  );
  assert.equal(next.count, 2);
  assert.deepEqual(next.added, ['Place']);
  const after = next.database.tables.find(other => other.id === tableId);
  const b2 = after.rows[0];
  assert.equal(b2.id, table.rows[1].id, 'a record keeps its number, so links to it stay');
  const value = name => b2.values[after.fields.find(field => field.name === name).id];
  assert.deepEqual([value('Code'), value('Amount'), value('Seen'), value('Place')], ['B2', 8, null, 'Shed']);
  const less = linked.refresh(service, next.database, tableId, sheet([['Code'], ['B2']]));
  assert.deepEqual(less.missing, ['Amount', 'Seen', 'Place']);
  assert.throws(
    () =>
      linked.refresh(service, database, tableId, [
        { name: 'Other', rows: FIRST },
        { name: 'More', rows: FIRST }
      ]),
    /Stock/
  );
});

test('records of a linked table are changed in the file, not here', () => {
  const { database, tableId } = withLink();
  const table = database.tables.find(other => other.id === tableId);
  const [, code, amount] = table.fields;
  const refuse = action => assert.throws(action, /linked to stock\.csv/);
  refuse(() => service.addRecord(database, tableId, { [code.id]: 'Z' }));
  refuse(() =>
    service.updateRecord(database, tableId, table.rows[0].id, {
      [code.id]: 'Z'
    })
  );
  refuse(() => service.deleteRecord(database, tableId, table.rows[0].id));
  refuse(() => service.addField(database, tableId, { name: 'More' }));
  refuse(() => service.updateField(database, tableId, amount.id, { type: 'text' }));
  refuse(() => service.deleteField(database, tableId, code.id));
  let db = service.updateField(database, tableId, amount.id, {
    name: 'In stock'
  });
  db = service.addField(db, tableId, { name: 'Twice', type: 'calculated', formula: '[In stock]*2' }, { id: 'twice' });
  db = linked.refresh(service, db, tableId, sheet(FIRST)).database;
  assert.deepEqual(
    db.tables.find(other => other.id === tableId).rows.map(row => row.values.twice),
    [10, 14]
  );
  const free = linked.unlink(db, tableId);
  assert.equal(service.addRecord(free, tableId, { [code.id]: 'Z' }).tables.at(-1).rows.length, 3);
  assert.deepEqual(rowsOf(service.deleteTable(db, tableId), 'people').length, 1);
});

/* ---------- templates ---------- */
test('every template makes a database that works and holds no records', () => {
  assert.ok(templates.TEMPLATES.length >= 10);
  for (const { id, name } of templates.TEMPLATES) {
    const db = templates.build(id, { service, query });
    assert.deepEqual(care.repair(db).found, [], name);
    assert.ok(
      db.tables.every(table => table.rows.length === 0 && table.fields.length > 2),
      name
    );
    for (const item of db.queries)
      assert.ok(
        query.run(db, item, { answers: Object.fromEntries(query.questions(item, db).map(question => [question, 'a'])) }).columns.length,
        `${name}: ${item.name}`
      );
    for (const item of db.reports) assert.ok(query.report(db, item).columns.length, `${name}: ${item.name}`);
    const menu = db.forms.filter(form => form.start);
    assert.equal(menu.length, 1, name);
    for (const tab of menu[0].nav.tabs) {
      const [kind, key] = tab.what.split(':');
      assert.ok(query.find(db, kind, key), `${name}: ${tab.caption}`);
    }
    for (const form of db.forms)
      for (const part of form.parts || []) {
        const inner = query.find(db, 'forms', part.form);
        const field = db.tables.find(table => table.id === inner.table).fields.find(other => other.id === part.link);
        assert.equal(field.link.table, form.table, `${name}: ${form.name}`);
      }
    assert.notEqual(templates.build(id, { service, query }).tables[0].id, db.tables[0].id);
  }
});

/* ---------- the desktop side ---------- */
function desktop(folder, { open = null, save = null, io = fs } = {}) {
  const handlers = new Map();
  const window = { webContents: {} };
  const choose = { open, save };
  connectDatabaseDesktop({
    electron: {
      app: { getPath: () => folder, on: () => {} },
      dialog: {
        showOpenDialog: async () => (choose.open ? { canceled: false, filePaths: [choose.open] } : { canceled: true, filePaths: [] }),
        showSaveDialog: async () => (choose.save ? { canceled: false, filePath: choose.save } : { canceled: true })
      },
      ipcMain: {
        handle: (name, action) => handlers.set(name, action),
        on: (name, action) => handlers.set(name, action)
      }
    },
    isMain: event => event.ok === true,
    getWindow: () => window,
    vault: vaultFor(),
    io
  });
  return {
    choose,
    call: (name, ...values) => handlers.get(name)({ ok: true }, ...values),
    stranger: name => handlers.get(name)({ ok: false })
  };
}
test('only files somebody chose can be read again for a link', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-links-'));
  try {
    const stock = path.join(folder, 'stock.csv');
    const other = path.join(folder, 'private.csv');
    await fs.writeFile(stock, 'Code,Amount\nA1,5\n');
    await fs.writeFile(other, 'Secret\nyes\n');
    const { call, stranger } = desktop(folder, { open: stock });
    await assert.rejects(call('database:link:read', stock), /Choose the file/);
    const chosen = await call('database:link:choose');
    assert.deepEqual([chosen.path, chosen.sheets[0].rows.length], [stock, 2]);
    await fs.writeFile(stock, 'Code,Amount\nA1,5\nB2,6\n');
    assert.equal((await call('database:link:read', stock)).sheets[0].rows.length, 3);
    await assert.rejects(call('database:link:read', other), /Choose the file/);
    assert.equal((await desktop(folder).call('database:link:read', stock)).sheets[0].rows.length, 3, 'it is remembered');
    await fs.rm(stock);
    await assert.rejects(call('database:link:read', stock), /stock\.csv is not where it was/);
    await assert.rejects(async () => stranger('database:link:choose'), /Invalid sender/);
  } finally {
    await fs.rm(folder, { recursive: true, force: true });
  }
});

test('a database file is saved whole and opened again', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-database-'));
  try {
    const file = path.join(folder, 'Shop');
    const { call, choose } = desktop(folder, { save: file });
    const text = care.pack({ database: shop(), files: [] });
    assert.deepEqual(await call('database:file:save', text, 'Shop'), {
      canceled: false,
      name: 'Shop.bddb'
    });
    assert.deepEqual(await fs.readdir(folder), ['Shop.bddb']);
    choose.open = `${file}.bddb`;
    assert.deepEqual(await call('database:file:open'), { name: 'Shop', text });
    const tables = (await readTableFile(`${file}.bddb`)).sheets;
    assert.deepEqual(
      tables.map(table => table.name),
      ['Table1', 'People']
    );
    assert.deepEqual(tables[1].rows, [
      ['Name', 'Town', 'Age'],
      ['Ann', 'Perth', 40]
    ]);
    choose.open = null;
    assert.equal(await call('database:file:open'), null);
  } finally {
    await fs.rm(folder, { recursive: true, force: true });
  }
});


function stopDatabaseWriteAt(step) {
  const stopped = Object.assign(new Error(\`stopped at \${step}\`), { code: 'EIO' });
  return {
    ...fs,
    async open(target, flags, mode) {
      if (step === 'open' && flags === 'wx') throw stopped;
      const handle = await fs.open(target, flags, mode);
      if (flags !== 'wx') return handle;
      let written = 0;
      return {
        async write(buffer, offset, length, position) {
          if (step === 'write' && written > 0) throw stopped;
          const size = step === 'write' ? Math.max(1, Math.floor(length / 2)) : length;
          const result = await handle.write(buffer, offset, size, position);
          written += result.bytesWritten;
          return result;
        },
        async sync() {
          if (step === 'sync') throw stopped;
          return handle.sync();
        },
        close: () => handle.close()
      };
    },
    async rename(from, to) {
      if (step === 'rename') throw stopped;
      return fs.rename(from, to);
    }
  };
}

test('saving a .bddb file stopped at any disk step keeps the previous database whole', async () => {
  for (const step of ['open', 'write', 'sync', 'rename']) {
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-database-interrupted-file-'));
    try {
      const file = path.join(folder, 'Shop.bddb');
      const previous = care.pack({ database: shop(), files: [] });
      const changed = service.addRecord(shop(), 'people', { name: 'Grace', home: 'perth', age: 33 }, { id: 'grace' });
      const next = care.pack({ database: changed, files: [] });
      await fs.writeFile(file, previous, 'utf8');

      const broken = desktop(folder, { save: file, io: stopDatabaseWriteAt(step) });
      await assert.rejects(
        broken.call('database:file:save', next, 'Shop'),
        new RegExp(\`stopped at \${step}\`)
      );
      assert.equal(await fs.readFile(file, 'utf8'), previous, \`the previous database stays complete after \${step}\`);
      assert.deepEqual(await fs.readdir(folder), ['Shop.bddb'], \`no partial database file remains after \${step}\`);

      const healthy = desktop(folder, { save: file, open: file });
      assert.deepEqual(await healthy.call('database:file:save', next, 'Shop'), { canceled: false, name: 'Shop.bddb' });
      const reopened = await healthy.call('database:file:open');
      assert.equal(care.unpack(reopened.text).database.tables[1].rows.length, 2);
      assert.deepEqual((await fs.readdir(folder)).sort(), ['Shop.bddb']);
    } finally {
      await fs.rm(folder, { recursive: true, force: true });
    }
  }
});
