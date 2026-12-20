'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/database-service.js');
const sql = require('../src/database-sql.js');
const query = require('../src/database-query.js');
const macros = require('../src/database-macros.js');

function shop() {
  let db = service.createDatabase({ name: 'Shop' }, { tableId: 'towns' });
  db = service.renameTable(db, 'towns', 'Towns');
  db = service.addField(db, 'towns', { name: 'Town' }, { id: 'town' });
  db = service.addRecord(db, 'towns', { town: 'Perth' }, { id: 'perth' });
  db = service.addRecord(db, 'towns', { town: 'Hobart' }, { id: 'hobart' });
  db = service.addTable(db, { name: 'People' }, { id: 'people' });
  db = service.addField(db, 'people', { name: 'Name' }, { id: 'name' });
  db = service.addField(db, 'people', { name: 'Town', type: 'lookup', link: { table: 'towns' } }, { id: 'home' });
  db = service.addField(db, 'people', { name: 'Price', type: 'currency' }, { id: 'price' });
  db = service.addField(db, 'people', { name: 'Paid', type: 'checkbox' }, { id: 'paid' });
  db = service.addRecord(db, 'people', { name: 'Ann', home: 'perth', price: 10, paid: true }, { id: 'ann' });
  db = service.addRecord(db, 'people', { name: 'Bo', home: 'hobart', price: 20, paid: false }, { id: 'bo' });
  db = service.addTable(db, { name: 'Old' }, { id: 'old' });
  db = service.addField(db, 'old', { name: 'Person' }, { id: 'person' });
  db = service.addField(db, 'old', { name: 'Cost', type: 'number' }, { id: 'cost' });
  return service.addRecord(db, 'old', { person: 'Zed', cost: 3 }, { id: 'zed' });
}
const table = (db, id) => db.tables.find(other => other.id === id);
const names = found => found.rows.map(row => row.text[0]);

test('SQL asks about a name in square brackets that is not a field', () => {
  const db = shop();
  const text = 'SELECT Name FROM People WHERE Town = [Which town?] AND [Price] > [At least]';
  assert.deepEqual(sql.questions(db, text), ['Which town?', 'At least']);
  const answers = { 'Which town?': 'Hobart', 'At least': '9' };
  assert.deepEqual(
    sql.run(db, text, { answers }).rows.map(row => row.cells[0]),
    ['Bo']
  );
  assert.throws(() => sql.run(db, text), /Which town\?/);
  assert.deepEqual(query.questions({ sql: text }, db), ['Which town?', 'At least']);
  assert.deepEqual(names(query.run(db, { sql: text }, { answers })), ['Bo']);
});

test('names of fields and of columns are never questions', () => {
  const db = shop();
  assert.deepEqual(sql.questions(db, 'SELECT [Name], [Price] * 2 AS [Twice as much] FROM [People] ORDER BY [Twice as much]'), []);
  assert.deepEqual(sql.questions(db, 'SELECT * FROM People WHERE People.[Price] > 1'), []);
  assert.throws(() => sql.run(db, 'SELECT Nothing FROM People'), /no field called Nothing/);
  assert.deepEqual(sql.questions(db, 'this is not SQL'), []);
});

test('SQL that changes records can ask too', () => {
  const db = shop();
  const text = 'UPDATE People SET Price = [New price] WHERE Name = [Who?]';
  assert.deepEqual(sql.questions(db, text), ['New price', 'Who?']);
  const done = sql.change(db, text, {
    answers: { 'New price': '55', 'Who?': 'bo' }
  });
  assert.equal(done.count, 1);
  assert.equal(table(done.database, 'people').rows[1].values.price, 55);
});

test('UNION puts the answers of several SELECTs under each other', () => {
  const db = shop();
  const both = sql.run(db, "SELECT Name, Price FROM People UNION SELECT Person, Cost FROM Old UNION SELECT 'ann', 10 FROM Old ORDER BY Name DESC");
  assert.deepEqual(
    both.columns.map(column => column.caption),
    ['Name', 'Price']
  );
  assert.deepEqual(
    both.rows.map(row => row.cells),
    [
      ['Zed', 3],
      ['Bo', 20],
      ['Ann', 10]
    ]
  );
  assert.equal(both.columns[1].field.type, 'currency');
  const all = sql.run(db, 'SELECT Town FROM Towns UNION ALL SELECT Town FROM Towns ORDER BY 1 LIMIT 3');
  assert.deepEqual(
    all.rows.map(row => row.cells[0]),
    ['Hobart', 'Hobart', 'Perth']
  );
  assert.throws(() => sql.run(db, 'SELECT Name, Price FROM People UNION SELECT Town FROM Towns'), /same number of columns/);
  assert.throws(() => sql.run(db, 'SELECT Name FROM People UNION SELECT Person FROM Old ORDER BY Cost'), /Cost/);
});

test('a union query without SQL matches columns by their names', () => {
  let db = shop();
  db = query.keep(db, 'queries', { name: 'Old names', table: 'old', columns: [{ path: 'person' }] }, { id: 'q1' });
  db = service.updateField(db, 'old', 'person', { name: 'Name' });
  db = service.addRecord(db, 'old', { person: 'Ann' });
  const found = query.run(db, {
    union: { sources: ['tables:people', 'queries:q1'], all: false }
  });
  assert.deepEqual(
    found.columns.map(column => column.caption),
    ['Name', 'Town', 'Price', 'Paid']
  );
  assert.deepEqual(names(found), ['Ann', 'Bo', 'Zed', 'Ann']);
  assert.deepEqual(found.rows[0].text, ['Ann', 'Perth', '10.00', 'Yes']);
  assert.deepEqual(found.rows[2].text, ['Zed', '', '', '']);
  const twice = { sources: ['queries:q1', 'queries:q1'] };
  assert.equal(query.run(db, { union: { ...twice, all: false } }).rows.length, 2);
  assert.equal(query.run(db, { union: { ...twice, all: true } }).rows.length, 4);
  assert.deepEqual(names(query.run(db, { union: { ...twice, sort: 'Name', down: true } })), ['Zed', 'Ann']);
});

test('a union query needs two parts, and cannot hold itself', () => {
  let db = shop();
  assert.throws(() => query.run(db, { union: { sources: ['tables:old'] } }), /two/);
  db = query.keep(db, 'queries', { name: 'Loop', union: { sources: ['tables:old', 'queries:loop'] } }, { id: 'loop' });
  assert.throws(() => query.run(db, query.find(db, 'queries', 'loop')), /itself/);
});

test('a union query asks the questions of its parts', () => {
  const db = query.keep(
    shop(),
    'queries',
    {
      name: 'Ask',
      table: 'people',
      columns: [{ path: 'name' }],
      rules: [{ path: 'name', is: 'is', value: '[Who?]' }]
    },
    { id: 'ask' }
  );
  const item = { union: { sources: ['tables:old', 'queries:ask'], all: true } };
  assert.deepEqual(query.questions(item, db), ['Who?']);
  assert.equal(query.run(db, item, { answers: { 'Who?': 'Bo' } }).rows.length, 2);
});

test('an update query changes only the records that fit', () => {
  const db = shop();
  const item = {
    table: 'people',
    action: {
      kind: 'update',
      sets: [
        { path: 'price', value: '[Price] * 1.5' },
        { path: 'paid', value: 'yes' },
        { path: 'home', value: 'Perth' }
      ]
    },
    rules: [{ path: 'name', is: 'is', value: 'Bo' }]
  };
  assert.equal(query.isChange(item), true);
  const done = query.change(db, item);
  assert.deepEqual([done.count, done.words, done.table], [1, 'changed', 'people']);
  const { values } = table(done.database, 'people').rows[1];
  assert.deepEqual([values.price, values.paid, values.home], [30, true, 'perth']);
  assert.equal(table(done.database, 'people').rows[0].values.price, 10);
  assert.equal(table(db, 'people').rows[1].values.price, 20);
  assert.throws(() => query.run(db, item), /only runs/);
});

test('an update query can ask, can use a linked field, and can empty a box', () => {
  const db = shop();
  const change = sets => query.change(db, { table: 'people', action: { kind: 'update', sets } }, { answers: { 'New price': '7' } }).database;
  assert.deepEqual(
    query.questions(
      {
        table: 'people',
        action: {
          kind: 'update',
          sets: [
            { path: 'price', value: '[New price]' },
            { path: 'name', value: '[Name]' }
          ]
        }
      },
      db
    ),
    ['New price']
  );
  assert.equal(table(change([{ path: 'price', value: '[New price]' }]), 'people').rows[0].values.price, 7);
  assert.equal(table(change([{ path: 'name', value: '[Name] & " of " & [Town: Town]' }]), 'people').rows[0].values.name, 'Ann of Perth');
  assert.equal(table(change([{ path: 'price', value: '' }]), 'people').rows[0].values.price, null);
  assert.throws(() => change([{ path: 'home', value: 'Atlantis' }]), /Atlantis/);
  assert.throws(() => change([]), /Choose at least one field/);
});

test('a delete query takes away the records that fit', () => {
  const done = query.change(shop(), {
    table: 'people',
    action: { kind: 'delete' },
    rules: [{ path: 'price', is: 'more', value: '15' }]
  });
  assert.deepEqual([done.count, done.words], [1, 'deleted']);
  assert.deepEqual(
    table(done.database, 'people').rows.map(row => row.id),
    ['ann']
  );
});

test('an append query adds its answers to another table', () => {
  const item = {
    table: 'people',
    columns: [{ path: 'name', to: 'person' }, { path: 'price', to: 'cost' }, { path: 'paid' }],
    action: { kind: 'append', into: 'old' },
    rules: [{ path: 'paid', is: 'yes' }]
  };
  const done = query.change(shop(), item);
  assert.deepEqual([done.count, done.words, done.table], [1, 'added', 'old']);
  assert.deepEqual(
    table(done.database, 'old').rows.map(row => [row.values.person, row.values.cost]),
    [
      ['Zed', 3],
      ['Ann', 10]
    ]
  );
  const toTowns = {
    table: 'old',
    columns: [{ path: 'person', to: 'town' }],
    action: { kind: 'append', into: 'towns' }
  };
  assert.equal(table(query.change(shop(), toTowns).database, 'towns').rows.length, 3);
  assert.throws(() => query.change(shop(), { ...item, columns: [{ path: 'name' }] }), /where/);
});

test('a make-table query makes a table with fields of the same kinds', () => {
  const item = {
    table: 'people',
    columns: [{ path: 'name' }, { path: 'home' }, { calc: '[Price] * 2', caption: 'Twice' }],
    action: { kind: 'make', name: 'Copy' }
  };
  const done = query.change(shop(), item);
  assert.deepEqual([done.count, done.words], [2, 'made']);
  const made = table(done.database, done.table);
  assert.equal(made.name, 'Copy');
  assert.deepEqual(
    made.fields.slice(1).map(field => [field.name, field.type]),
    [
      ['Name', 'text'],
      ['Town', 'lookup'],
      ['Twice', 'currency']
    ]
  );
  assert.deepEqual(
    made.rows.map(row => Object.values(row.values).slice(1)),
    [
      ['Ann', 'perth', 20],
      ['Bo', 'hobart', 40]
    ]
  );
  assert.throws(() => query.change(shop(), { ...item, action: { kind: 'make', name: 'Old' } }), /already exists/);
  assert.throws(() => query.change(shop(), { ...item, action: { kind: 'make', name: '' } }), /name/i);
});

test('what a change would do can be read first', () => {
  const item = {
    table: 'people',
    action: { kind: 'update', sets: [{ path: 'price', value: '1' }] }
  };
  const { preview } = query.change(shop(), item);
  assert.deepEqual(preview.headings, ['Name', 'Price now', 'Price after']);
  assert.deepEqual(preview.rows[0], ['Ann', '10.00', '1.00']);
});

test('macros offer queries that change records for that step only', () => {
  let db = shop();
  db = query.keep(db, 'queries', { name: 'Look', table: 'people', columns: [{ path: 'name' }] }, { id: 'look' });
  db = query.keep(db, 'queries', { name: 'Clear', table: 'people', action: { kind: 'delete' } }, { id: 'clear' });
  assert.deepEqual(
    macros.choicesFor(db, 'change').map(item => item.id),
    ['clear']
  );
  assert.deepEqual(
    macros.choicesFor(db, 'openQuery').map(item => item.id),
    ['look']
  );
});

test('a sum can hold a question', () => {
  const db = shop();
  const item = { table: 'people', action: { kind: 'update', sets: [{ path: 'price', value: '[Price] + [How much?]' }] } };
  assert.deepEqual(query.questions(item, db), ['How much?']);
  assert.equal(table(query.change(db, item, { answers: { 'How much?': '5' } }).database, 'people').rows[0].values.price, 15);
  const shown = { table: 'people', columns: [{ calc: '[Price] * [Rate]', caption: 'Cost' }] };
  assert.deepEqual(query.questions(shown, db), ['Rate']);
  assert.deepEqual(names(query.run(db, shown, { answers: { Rate: '2' } })), ['20.00', '40.00']);
  assert.throws(() => query.run(db, shown), /Rate/);
});
