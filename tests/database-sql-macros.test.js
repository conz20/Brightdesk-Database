'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const service = require('../src/database-service.js');
const query = require('../src/database-query.js');
const sql = require('../src/database-sql.js');
const macros = require('../src/database-macros.js');
const { readTableFile } = require('../src/table-file.js');

const today = '2026-12-20';
function shop() {
  let db = service.createDatabase({ name: 'Shop' }, { id: 'db', tableId: 'people' });
  db = service.renameTable(db, 'people', 'People');
  db = service.addField(db, 'people', { name: 'Name', type: 'text' }, { id: 'name' });
  db = service.addField(db, 'people', { name: 'Town', type: 'text' }, { id: 'town' });
  for (const [id, name, town] of [
    ['p1', 'Amara', 'Perth'],
    ['p2', 'Bruno', 'Hobart'],
    ['p3', "O'Neil", null]
  ])
    db = service.addRecord(db, 'people', { name, town }, { id });
  db = service.addTable(db, { name: 'Big orders' }, { id: 'orders' });
  const field = (id, name, type, more = {}) => (db = service.addField(db, 'orders', { name, type, ...more }, { id }));
  field('what', 'Item', 'text');
  field('who', 'Customer', 'lookup', {
    link: { table: 'people', onDelete: 'stop' }
  });
  field('price', 'Price', 'currency');
  field('count', 'Amount', 'number');
  field('day', 'Day', 'date');
  field('paid', 'Paid', 'checkbox');
  for (const [id, what, who, price, count, day, paid] of [
    ['a', 'Pots', 'p1', 2, 10, '2026-10-05', true],
    ['b', 'Spade', 'p1', 24, 1, '2026-11-20', false],
    ['c', 'Pots', 'p2', 2, 3, '2026-12-19', false],
    ['d', 'Hose', null, 18, null, null, false]
  ])
    db = service.addRecord(db, 'orders', { what, who, price, count, day, paid }, { id });
  return db;
}
const cells = (text, db = shop()) => sql.run(db, text, { today }).rows.map(row => row.cells);

/* ---------- SQL that shows records ---------- */
test('SELECT shows the chosen columns, worked out, sorted and cut short', () => {
  assert.deepEqual(cells('SELECT Item, Price * Amount AS Total FROM [Big orders] WHERE Amount IS NOT NULL ORDER BY Total DESC'), [
    ['Spade', 24],
    ['Pots', 20],
    ['Pots', 6]
  ]);
  assert.deepEqual(cells('select top 1 name from people order by name desc;'), [["O'Neil"]]);
  assert.deepEqual(cells('SELECT DISTINCT Item FROM [Big orders] ORDER BY 1 LIMIT 2'), [['Hose'], ['Pots']]);
  const all = sql.run(shop(), 'SELECT * FROM People', { today });
  assert.deepEqual(
    all.columns.map(column => column.caption),
    ['Name', 'Town']
  );
});

test('WHERE understands words, lists, ranges, dates and empty boxes', () => {
  const items = where => cells(`SELECT Item, Amount FROM [Big orders] WHERE ${where}`).map(([item]) => item);
  assert.deepEqual(items("Item LIKE 'p*'"), ['Pots', 'Pots']);
  assert.deepEqual(items("Item LIKE '%ad_'"), ['Spade']);
  assert.deepEqual(items("Item NOT IN ('Pots', 'hose')"), ['Spade']);
  assert.deepEqual(items('Amount BETWEEN 2 AND 10 AND NOT Paid'), ['Pots']);
  assert.deepEqual(items('Day >= #2026-11-01# AND Day < DATE()'), ['Spade', 'Pots']);
  assert.deepEqual(items('Amount <> 3'), ['Pots', 'Spade'], 'an empty box is never equal or unequal');
  assert.deepEqual(items("Customer = 'Amara'"), ['Pots', 'Spade']);
  assert.deepEqual(cells("SELECT Town FROM People WHERE Name = 'O''Neil'"), [[null]]);
});

test('tables can be joined, also when nothing matches', () => {
  assert.deepEqual(cells('SELECT o.Item, p.Town FROM [Big orders] AS o INNER JOIN People AS p ON o.Customer = p.ID WHERE p.Town = "Perth"'), [
    ['Pots', 'Perth'],
    ['Spade', 'Perth']
  ]);
  assert.deepEqual(
    cells('SELECT p.Name, COUNT(o.Item) AS Orders FROM People p LEFT JOIN [Big orders] o ON p.ID = o.Customer GROUP BY p.Name ORDER BY Orders DESC, p.Name'),
    [
      ['Amara', 2],
      ['Bruno', 1],
      ["O'Neil", 0]
    ]
  );
});

test('GROUP BY and HAVING add up', () => {
  assert.deepEqual(cells('SELECT Item, SUM(Price*Amount), COUNT(*) FROM [Big orders] GROUP BY Item HAVING COUNT(*) > 1'), [['Pots', 26, 2]]);
  assert.deepEqual(cells('SELECT AVG(Price), MIN(Day), MAX(Day) FROM [Big orders]'), [[11.5, '2026-10-05', '2026-12-19']]);
  assert.deepEqual(cells("SELECT SUM(Amount) FROM [Big orders] WHERE Item = 'None'"), [[null]]);
});

test('functions and the kind of each column', () => {
  assert.deepEqual(cells("SELECT IIF(Paid, 'yes', 'no'), UPPER(Item), YEAR(Day), NZ(Amount, 0), Item & '!' FROM [Big orders] WHERE Item = 'Hose'"), [
    ['no', 'HOSE', null, 0, 'Hose!']
  ]);
  const { columns } = sql.run(shop(), 'SELECT Price, Price*2 AS Two, COUNT(*) AS N, Item FROM [Big orders] GROUP BY Price, Item', { today });
  assert.deepEqual(
    columns.map(column => column.field.type),
    ['currency', 'currency', 'number', 'text']
  );
});

test('mistakes are explained in plain words', () => {
  const wrong = (text, words) => assert.throws(() => sql.run(shop(), text, { today }), words, text);
  wrong('SELECT Nme FROM People', /no field called Nme/i);
  wrong('SELECT Name FROM Persons', /no table called Persons/i);
  wrong('SELECT Name FROM People WHERE', /not finished/i);
  wrong('SELECT Item, Price FROM [Big orders] GROUP BY Item', /Price/);
  wrong('SELECT ID FROM People p, People q', /more than one/i);
  wrong('DROP TABLE People', /SELECT, INSERT, UPDATE or DELETE/);
  wrong('SELECT Name FROM People WHERE SUM(Name) > 1', /HAVING/);
  wrong("SELECT 'open FROM People", /.+/);
  wrong('', /write/i);
});

/* ---------- SQL that changes records ---------- */
test('UPDATE changes the chosen records, or none when one does not suit', () => {
  const done = sql.change(shop(), "UPDATE [Big orders] SET Price = Price + 1, Customer = 'Bruno' WHERE Item = 'Pots'", { today });
  assert.equal(done.count, 2);
  assert.deepEqual(
    done.database.tables[1].rows.map(row => [row.values.price, row.values.who]),
    [
      [3, 'p2'],
      [24, 'p1'],
      [3, 'p2'],
      [18, null]
    ]
  );
  const db = shop();
  assert.throws(() => sql.change(db, "UPDATE [Big orders] SET Amount = 'many'", { today }), /Amount must be a valid number/);
  assert.equal(db.tables[1].rows[0].values.count, 10);
});

test('INSERT adds and DELETE takes away, and links are respected', () => {
  let { database, count } = sql.change(shop(), "INSERT INTO People (Name, Town) VALUES ('Chidi', 'Sydney'), ('Dana', NULL)", { today });
  assert.equal(count, 2);
  assert.deepEqual(database.tables[0].rows.at(-2).values.town, 'Sydney');
  ({ database, count } = sql.change(database, "INSERT INTO People (Name) SELECT Item FROM [Big orders] WHERE Item = 'Hose'", { today }));
  assert.equal(count, 1);
  ({ database, count } = sql.change(database, 'DELETE FROM People WHERE Town IS NULL', { today }));
  assert.equal(count, 3);
  assert.throws(
    () =>
      sql.change(database, "DELETE FROM People WHERE Name = 'Amara'", {
        today
      }),
    /use this record/
  );
  assert.equal(sql.isChange('  delete from x'), true);
  assert.equal(sql.isChange('SELECT * FROM x'), false);
});

test('a kept SQL query runs, and a report can use it', () => {
  const db = query.keep(
    shop(),
    'queries',
    {
      name: 'Sums',
      sql: 'SELECT Item, SUM(Price) AS Money FROM [Big orders] GROUP BY Item'
    },
    { id: 'q' }
  );
  assert.deepEqual(query.run(db, query.find(db, 'queries', 'q'), { today }).rows[1].text, ['Spade', '24.00']);
  assert.equal(query.report(db, { source: 'queries:q', totals: {}, hidden: [] }, { today }).count, 3);
  assert.throws(() => query.run(db, { sql: 'DELETE FROM People' }, { today }), /changes records/i);
});

/* ---------- attachments ---------- */
const photo = { id: 'f1', name: 'pots.png', size: 12, type: 'image/png' };
test('an attachment field keeps files, and shows their names', () => {
  let db = service.addField(shop(), 'people', { name: 'Files', type: 'attachment' }, { id: 'files' });
  db = service.updateRecord(db, 'people', 'p1', {
    files: [
      { ...photo, path: 'C:/pots.png' },
      { id: 'f2', name: 'note.txt', size: 1, type: '' }
    ]
  });
  const [row] = db.tables[0].rows;
  assert.deepEqual(row.values.files[0], photo);
  assert.deepEqual(service.filesIn(db), ['f1', 'f2']);
  assert.equal(service.display(db, db.tables[0].fields.at(-1), row.values.files), 'pots.png, note.txt');
  assert.match(service.toCSV(db, 'people'), /"pots\.png, note\.txt"/);
  assert.equal(service.queryRecords(db, 'people', { search: 'note.txt' }).length, 1);
  assert.deepEqual(cells("SELECT Files FROM People WHERE Files LIKE '*.png*'", db), [['pots.png, note.txt']]);
  assert.equal(service.updateRecord(db, 'people', 'p1', { files: [] }).tables[0].rows[0].values.files, null);
  assert.throws(() => service.updateRecord(db, 'people', 'p1', { files: 'x' }), /Files/);
});

/* ---------- macros ---------- */
test('a macro does its steps in order, and stops at a No', async () => {
  const did = [];
  const act = Object.fromEntries(Object.keys(macros.STEPS).map(name => [name, step => (did.push(name), name !== 'question' || step.text !== 'Stop?')]));
  assert.equal(
    await macros.run([{ do: 'openTable', what: 't' }, { do: 'message', text: 'Hi' }, { do: 'question', text: 'Go on?' }, { do: 'newRecord' }], act),
    true
  );
  assert.deepEqual(did, ['openTable', 'message', 'question', 'newRecord']);
  did.length = 0;
  assert.equal(await macros.run([{ do: 'question', text: 'Stop?' }, { do: 'newRecord' }], act), false);
  assert.deepEqual(did, ['question']);
});

test('a macro says which step is not finished or has lost what it opens', () => {
  let db = query.keep(shop(), 'macros', { name: 'Morning', steps: [] }, { id: 'm' });
  assert.equal(query.find(db, 'macros', 'm').name, 'Morning');
  assert.equal(macros.problem(db, []), 'This macro has no steps yet.');
  assert.match(
    macros.problem(db, [
      { do: 'openTable', what: 'orders' },
      { do: 'message', text: '' }
    ]),
    /Step 2/
  );
  assert.match(macros.problem(db, [{ do: 'openTable', what: 'gone' }]), /Step 1/);
  assert.equal(
    macros.problem(db, [
      { do: 'openTable', what: 'orders' },
      { do: 'message', text: 'Hi' }
    ]),
    ''
  );
  db = query.keep(db, 'queries', { name: 'Show', sql: 'SELECT * FROM People' }, { id: 'q' });
  assert.match(macros.problem(db, [{ do: 'change', what: 'q' }]), /Step 1/, 'only a query that changes records fits here');
});

/* ---------- Access files ---------- */
const sample = name => path.join(__dirname, 'fixtures', 'access', name);
test('the tables of Access files are read, old and new', async () => {
  for (const name of ['old.mdb', 'new.accdb']) {
    const { title, sheets } = await readTableFile(sample(name));
    assert.equal(title, name.split('.')[0]);
    assert.ok(sheets.length >= 1, name);
    assert.ok(sheets.every(sheet => sheet.named && sheet.rows.length > 1 && sheet.rows[0].every(cell => typeof cell === 'string')));
  }
});

test('an Access file with a password is refused in plain words', async () => {
  await assert.rejects(readTableFile(sample('locked.accdb')), /password/i);
});
