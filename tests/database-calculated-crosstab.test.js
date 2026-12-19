'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/database-service.js');
const query = require('../src/database-query.js');
const bulk = require('../src/database-import.js');

const today = '2026-12-20';
function shop() {
  let db = service.createDatabase({ name: 'Shop' }, { id: 'db', tableId: 'sales' });
  const field = (id, name, type, more = {}) => (db = service.addField(db, 'sales', { name, type, ...more }, { id }));
  field('what', 'Product', 'text');
  field('town', 'Town', 'select', { options: ['Perth', 'Hobart'] });
  field('price', 'Price', 'currency');
  field('count', 'Amount', 'number');
  field('day', 'Sold on', 'date');
  for (const [id, what, town, price, count, day] of [
    ['a', 'Pots', 'Perth', 2, 10, '2026-10-05'],
    ['b', 'Pots', 'Hobart', 2, 5, '2026-11-20'],
    ['c', 'Spade', 'Perth', 24, 1, '2026-11-02'],
    ['d', 'Pots', 'Perth', 3, 1, '2027-01-09'],
    ['e', 'Spade', null, 24, null, null]
  ])
    db = service.addRecord(db, 'sales', { what, town, price, count, day }, { id });
  return db;
}
const withTotal = (db = shop()) => service.addField(db, 'sales', { name: 'Total', type: 'calculated', formula: '[Price]*[Amount]' }, { id: 'total' });
const table = db => db.tables[0];
const valuesOf = (db, id) => table(db).rows.map(row => row.values[id]);
const fieldOf = (db, id) => table(db).fields.find(field => field.id === id);

test('a calculated field is filled in for every record and has the right kind', () => {
  const db = withTotal();
  assert.equal(fieldOf(db, 'total').type, 'currency');
  assert.equal(fieldOf(db, 'total').formula, '[Price]*[Amount]');
  assert.deepEqual(valuesOf(db, 'total'), [20, 10, 24, 3, 0]);
});

test('it follows every change, and what is typed there is not used', () => {
  let db = service.updateRecord(withTotal(), 'sales', 'a', {
    count: 100,
    total: 7
  });
  assert.equal(valuesOf(db, 'total')[0], 200);
  db = service.addRecord(db, 'sales', { what: 'Hose', price: 5, count: 3, total: 1 }, { id: 'f' });
  assert.equal(valuesOf(db, 'total').at(-1), 15);
  db = bulk.changeMany(service, db, 'sales', ['a', 'b'], {
    field: 'price',
    how: 'set',
    value: '10'
  }).database;
  assert.deepEqual(valuesOf(db, 'total').slice(0, 2), [1000, 50]);
});

test('renaming a field changes the calculation, and a field in use cannot be deleted', () => {
  let db = service.updateField(withTotal(), 'sales', 'price', {
    name: 'Unit price'
  });
  assert.equal(fieldOf(db, 'total').formula, '[Unit price]*[Amount]');
  assert.deepEqual(valuesOf(db, 'total'), [20, 10, 24, 3, 0]);
  assert.throws(() => service.deleteField(db, 'sales', 'count'), /Total uses/);
  db = service.updateField(db, 'sales', 'total', { name: 'Worth' });
  assert.equal(fieldOf(db, 'total').type, 'currency');
  assert.equal(fieldOf(db, 'total').formula, '[Unit price]*[Amount]');
});

test('the calculation can be changed, and the field can become an ordinary one again', () => {
  let db = service.updateField(withTotal(), 'sales', 'total', {
    type: 'calculated',
    formula: 'IF([Amount]>4,"Many","Few")'
  });
  assert.equal(fieldOf(db, 'total').type, 'text');
  assert.deepEqual(valuesOf(db, 'total'), ['Many', 'Many', 'Few', 'Few', 'Few']);
  assert.throws(
    () =>
      service.updateField(db, 'sales', 'total', {
        type: 'calculated',
        formula: '[Total]+1'
      }),
    /circle|itself/i
  );
  assert.throws(
    () =>
      service.updateField(db, 'sales', 'total', {
        type: 'calculated',
        formula: '[Nothing]'
      }),
    /no field called Nothing/
  );
  db = service.updateField(db, 'sales', 'total', { type: 'memo' });
  assert.equal(fieldOf(db, 'total').formula, undefined);
  assert.equal(service.updateRecord(db, 'sales', 'a', { total: 'My words' }).tables[0].rows[0].values.total, 'My words');
});

test('a sum that cannot be done is left empty and says why', () => {
  const db = service.addField(shop(), 'sales', { name: 'Each', type: 'calculated', formula: '[Price]/([Amount]-1)' }, { id: 'each' });
  assert.equal(valuesOf(db, 'each')[2], null);
  assert.match(table(db).rows[2].problems.each, /divide by zero/i);
  assert.equal(table(db).rows[0].problems, undefined);
});

test('linked records are used by name, and a new name there is followed', () => {
  let db = service.addTable(shop(), { name: 'People' }, { id: 'people' });
  db = service.addField(db, 'people', { name: 'Name', type: 'text' }, { id: 'name' });
  db = service.addRecord(db, 'people', { name: 'Amara' }, { id: 'p1' });
  db = service.addField(db, 'sales', { name: 'Seller', type: 'lookup', link: { table: 'people' } }, { id: 'seller' });
  db = service.updateRecord(db, 'sales', 'a', { seller: 'p1' });
  db = service.addField(db, 'sales', { name: 'Note', type: 'calculated', formula: '[Seller]&": "&[Product]' }, { id: 'note' });
  assert.equal(valuesOf(db, 'note')[0], 'Amara: Pots');
  db = service.updateRecord(db, 'people', 'p1', { name: 'Amara Okafor' });
  assert.equal(valuesOf(db, 'note')[0], 'Amara Okafor: Pots');
});

test('queries and totals can use a calculated field', () => {
  const db = withTotal();
  const found = query.run(
    db,
    {
      table: 'sales',
      totals: true,
      columns: [{ path: 'what' }, { path: 'total', total: 'sum' }]
    },
    { today }
  );
  assert.deepEqual(
    found.rows.map(row => row.cells),
    [
      ['Pots', 33],
      ['Spade', 24]
    ]
  );
  assert.equal(service.fieldTotal(fieldOf(db, 'total'), table(db).rows, 'sum'), 57);
});

/* ---------- crosstabs ---------- */
const cross = (more = {}) => ({
  table: 'sales',
  cross: {
    rows: ['what'],
    columns: 'town',
    value: 'total',
    total: 'sum',
    sums: true,
    ...more
  }
});
const grid = (db, item) => {
  const found = query.run(db, item, { today });
  return [found.columns.map(column => column.caption), ...found.rows.map(row => row.cells)];
};

test('a crosstab puts one field down the side and one across the top', () => {
  assert.deepEqual(grid(withTotal(), cross()), [
    ['Product', 'Total', 'Hobart', 'Perth', '(Empty)'],
    ['Pots', 33, 10, 23, null],
    ['Spade', 24, null, 24, 0]
  ]);
});

test('dates across the top can be put together by month, quarter or year', () => {
  const columns = by =>
    grid(withTotal(), {
      ...cross({ columns: 'day', by, sums: false }),
      rules: [{ path: 'day', is: 'filled' }]
    })[0];
  assert.deepEqual(columns('year'), ['Product', '2026', '2027']);
  assert.deepEqual(columns('quarter'), ['Product', '2026 Q4', '2027 Q1']);
  assert.deepEqual(columns('month'), ['Product', '2026-10', '2026-11', '2027-01']);
  assert.deepEqual(columns('').length, 5);
});

test('a crosstab can count, use two fields down the side, and keeps to the rules', () => {
  const item = {
    ...cross({
      rows: ['what', 'price'],
      value: 'count',
      total: 'count',
      sums: false
    }),
    rules: [{ path: 'town', is: 'is', value: 'Perth' }]
  };
  assert.deepEqual(grid(withTotal(), item), [
    ['Product', 'Price', 'Perth'],
    ['Pots', 2, 1],
    ['Pots', 3, 1],
    ['Spade', 24, 1]
  ]);
});

test('a crosstab that is not finished, or far too wide, says so', () => {
  assert.throws(() => grid(withTotal(), cross({ rows: [''] })), /down the side/i);
  assert.throws(() => grid(withTotal(), cross({ columns: '' })), /across the top/i);
  assert.throws(() => grid(withTotal(), cross({ value: '' })), /work out/i);
  assert.throws(() => grid(withTotal(), cross({ columns: 'what' })), /same field/i);
  let db = withTotal();
  for (let at = 0; at < 70; at += 1)
    db = service.addRecord(db, 'sales', {
      what: `Thing ${at}`,
      price: 1,
      count: 1
    });
  assert.throws(() => grid(db, cross({ rows: ['town'], columns: 'what' })), /72 columns/);
});

test('a report can use a crosstab like any other query', () => {
  const db = query.keep(withTotal(), 'queries', { name: 'By town', ...cross() }, { id: 'q' });
  const found = query.report(
    db,
    {
      source: 'queries:q',
      title: 'x',
      group: '',
      totals: {},
      hidden: [],
      details: true
    },
    { today }
  );
  assert.ok(JSON.stringify(found).includes('Hobart'));
});
