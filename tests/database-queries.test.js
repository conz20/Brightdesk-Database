'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/database-service.js');
const query = require('../src/database-query.js');

// Customers and their orders. Each order is linked to one customer.
function shop(onDelete = 'stop') {
  let db = service.createDatabase({ name: 'Shop' }, { tableId: 'people' });
  db = service.renameTable(db, 'people', 'Customers');
  db = service.addField(db, 'people', { name: 'Name', type: 'text' }, { id: 'name' });
  db = service.addField(db, 'people', { name: 'Town', type: 'text' }, { id: 'town' });
  db = service.addTable(db, { name: 'Orders' }, { id: 'orders' });
  db = service.addField(db, 'orders', { name: 'Customer', type: 'lookup', link: { table: 'people', onDelete } }, { id: 'who' });
  db = service.addField(db, 'orders', { name: 'Price', type: 'currency' }, { id: 'price' });
  db = service.addField(db, 'orders', { name: 'Amount', type: 'number' }, { id: 'amount' });
  db = service.addField(db, 'orders', { name: 'Ordered', type: 'date' }, { id: 'day' });
  db = service.addField(db, 'orders', { name: 'Paid', type: 'checkbox' }, { id: 'paid' });
  db = service.addRecord(db, 'people', { name: 'Amara', town: 'Leeds' }, { id: 'a' });
  db = service.addRecord(db, 'people', { name: 'Bruno', town: 'York' }, { id: 'b' });
  const orders = [
    ['o1', 'a', 10, 2, '2026-12-01', true],
    ['o2', 'a', 4.5, 1, '2026-12-18', false],
    ['o3', 'b', 20, 3, '2026-11-02', true],
    ['o4', null, 7, null, null, false]
  ];
  for (const [id, who, price, amount, day, paid] of orders) db = service.addRecord(db, 'orders', { who, price, amount, day, paid }, { id });
  return db;
}
const run = (db, more) => query.run(db, { table: 'orders', columns: [{ path: 'price' }], ...more }, { today: '2026-12-20' });
const ids = result => result.rows.map(row => row.id);

test('a linked field keeps a real record and shows it by name', () => {
  const db = shop();
  const field = db.tables[1].fields.find(item => item.id === 'who');
  assert.equal(service.display(db, field, 'a'), 'Amara');
  assert.deepEqual(service.choicesOf(db, field), [
    ['a', 'Amara'],
    ['b', 'Bruno']
  ]);
  assert.throws(() => service.updateRecord(db, 'orders', 'o1', { who: 'nobody' }), /record in Customers/);
});

test('deleting a record that is in use is stopped, cleared or passed on, as the link says', () => {
  assert.throws(() => service.deleteRecord(shop('stop'), 'people', 'a'), /2 records in Orders use this record/);
  const cleared = service.deleteRecord(shop('clear'), 'people', 'a');
  assert.deepEqual(
    cleared.tables[1].rows.map(row => row.values.who),
    [null, null, 'b', null]
  );
  const passed = service.deleteRecord(shop('delete'), 'people', 'a');
  assert.deepEqual(
    passed.tables[1].rows.map(row => row.id),
    ['o3', 'o4']
  );
});

test('a table that others are linked to cannot be deleted', () => {
  assert.throws(() => service.deleteTable(shop(), 'people'), /Orders is linked to Customers/);
});

test('two tables that name each other do not go round for ever', () => {
  let db = service.createDatabase({ name: 'Pairs' }, { tableId: 'x' });
  db = service.addField(db, 'x', { name: 'Partner', type: 'lookup', link: { table: 'x' } }, { id: 'p' });
  db = service.addTable(db, { name: 'Y' }, { id: 'y' });
  db = service.addField(db, 'y', { name: 'Back', type: 'lookup', link: { table: 'x' } }, { id: 'back' });
  db = service.addRecord(db, 'x', {}, { id: 'one' });
  db = service.addRecord(db, 'y', { back: 'one' }, { id: 'two' });
  db = service.updateField(db, 'x', 'p', { link: { table: 'y' } });
  db = service.updateRecord(db, 'x', 'one', { p: 'two' });
  assert.equal(service.labelOf(db, 'x', 'one'), '');
});

test('a spreadsheet file shows linked records by name', () => {
  assert.match(service.toCSV(shop(), 'orders'), /^o1,Amara,10,2,2026-12-01,true$/m);
});

test('a query can show fields from the linked table', () => {
  const result = run(shop(), {
    columns: [{ path: 'who' }, { path: 'who.town' }, { path: 'price' }]
  });
  assert.deepEqual(
    result.columns.map(column => column.caption),
    ['Customer', 'Customer: Town', 'Price']
  );
  assert.deepEqual(result.rows[0].text, ['Amara', 'Leeds', '10.00']);
  assert.equal(result.rows[3].text[1], '');
});

test('all the rules, or any of them, decide which records are shown', () => {
  const rules = [
    { path: 'price', is: 'more', value: 5 },
    { path: 'paid', is: 'yes' }
  ];
  assert.deepEqual(ids(run(shop(), { rules })), ['o1', 'o3']);
  assert.deepEqual(ids(run(shop(), { rules, match: 'any' })), ['o1', 'o3', 'o4']);
});

test('rules work on words, numbers, dates and empty boxes', () => {
  const only = rule => ids(run(shop(), { rules: [rule] }));
  assert.deepEqual(only({ path: 'who', is: 'contains', value: 'MAR' }), ['o1', 'o2']);
  assert.deepEqual(only({ path: 'who.town', is: 'is', value: 'york' }), ['o3']);
  assert.deepEqual(only({ path: 'price', is: 'between', value: 5, to: 10 }), ['o1', 'o4']);
  assert.deepEqual(only({ path: 'day', is: 'before', value: '2026-12-01' }), ['o3']);
  assert.deepEqual(only({ path: 'day', is: 'lastDays', value: 7 }), ['o2']);
  assert.deepEqual(only({ path: 'day', is: 'thisMonth' }), ['o1', 'o2']);
  assert.deepEqual(only({ path: 'amount', is: 'empty' }), ['o4']);
  assert.deepEqual(only({ path: 'amount', is: 'less', value: 2 }), ['o2'], 'an empty box is not a small number');
});

test('records are put in order by one column and then the next, with empty ones last', () => {
  const columns = [
    { path: 'who', sort: 'asc' },
    { path: 'price', sort: 'desc' }
  ];
  assert.deepEqual(ids(run(shop(), { columns })), ['o1', 'o2', 'o3', 'o4']);
  assert.deepEqual(ids(run(shop(), { columns: [{ path: 'amount', sort: 'desc' }] })), ['o3', 'o1', 'o2', 'o4']);
  assert.deepEqual(ids(run(shop(), { columns: [{ path: 'price', sort: 'desc' }], top: 2 })), ['o3', 'o1']);
});

test('a column can be worked out from others', () => {
  const result = run(shop(), {
    columns: [{ path: 'price' }, { calc: '[Price] * [Amount] + 1', caption: 'Cost' }]
  });
  assert.deepEqual(
    result.rows.map(row => row.cells[1]),
    [21, 5.5, 61, null]
  );
  const words = run(shop(), {
    columns: [{ calc: '[Customer] & " of " & [Customer: Town]', caption: 'Who' }]
  });
  assert.equal(words.rows[0].text[0], 'Amara of Leeds');
});

test('a wrong sum is refused with a reason and never run as a program', () => {
  const work = calc => run(shop(), { columns: [{ calc, caption: 'X' }] });
  assert.throws(() => work('[Price] *'), /finish/i);
  assert.throws(() => work('[Nothing] + 1'), /Nothing/);
  assert.throws(() => work('alert(1)'), /understand/i);
  assert.equal(work('[Price] / 0').rows[0].cells[0], null);
  assert.equal(work('2 + 3 * (4 - 1) / -3').rows[0].cells[0], -1);
});

test('a totals query makes one row for each group', () => {
  const result = run(shop(), {
    totals: true,
    columns: [
      { path: 'who', sort: 'asc' },
      { path: 'price', total: 'sum' },
      { path: 'price', total: 'count' },
      { calc: '[Price] * [Amount]', caption: 'Cost', total: 'maximum' }
    ]
  });
  assert.deepEqual(
    result.rows.map(row => row.cells),
    [
      ['a', 14.5, 2, 20],
      ['b', 20, 1, 60],
      [null, 7, 1, null]
    ]
  );
  assert.deepEqual(
    result.columns.map(column => column.caption),
    ['Customer', 'Sum of Price', 'Count of Price', 'Largest Cost']
  );
});

test('a question in square brackets is asked when the query is run', () => {
  const asking = {
    table: 'orders',
    columns: [{ path: 'price' }],
    rules: [{ path: 'who.town', is: 'is', value: '[Which town?]' }]
  };
  assert.deepEqual(query.questions(asking), ['Which town?']);
  assert.deepEqual(ids(query.run(shop(), asking, { answers: { 'Which town?': 'Leeds' } })), ['o1', 'o2']);
});

test('a query that has lost a field says so instead of showing the wrong records', () => {
  const lost = service.deleteField(shop(), 'orders', 'paid');
  assert.throws(() => run(lost, { rules: [{ path: 'paid', is: 'yes' }] }), /no longer/);
});

test('queries, entry forms and reports are kept with the database', () => {
  let db = query.keep(shop(), 'queries', { name: 'Unpaid', table: 'orders', columns: [{ path: 'price' }] }, { id: 'q' });
  db = service.addRecord(db, 'people', { name: 'Chidi' }, { id: 'c' });
  assert.equal(query.find(db, 'queries', 'q').name, 'Unpaid');
  assert.throws(
    () =>
      query.keep(db, 'queries', {
        name: 'unpaid',
        table: 'orders',
        columns: []
      }),
    /already/
  );
  db = query.keep(db, 'queries', {
    ...query.find(db, 'queries', 'q'),
    name: 'Still to pay'
  });
  assert.deepEqual(
    db.queries.map(item => item.name),
    ['Still to pay']
  );
  assert.equal(query.drop(db, 'queries', 'q').queries.length, 0);
});

test('a report groups records and adds up each group and everything', () => {
  let db = query.keep(
    shop(),
    'queries',
    {
      name: 'Sales',
      table: 'orders',
      columns: [{ path: 'who' }, { path: 'day', sort: 'asc' }, { path: 'price' }]
    },
    { id: 'q' }
  );
  db = query.keep(
    db,
    'reports',
    {
      name: 'Sales by customer',
      source: 'queries:q',
      group: 'who',
      totals: { price: 'sum' }
    },
    { id: 'r' }
  );
  const report = query.report(db, query.find(db, 'reports', 'r'));
  assert.equal(report.title, 'Sales by customer');
  assert.deepEqual(
    report.columns.map(column => column.caption),
    ['Ordered', 'Price']
  );
  assert.deepEqual(
    report.groups.map(group => [group.caption, group.rows.length, group.totals[1]]),
    [
      ['Amara', 2, '14.50'],
      ['Bruno', 1, '20.00'],
      ['(empty)', 1, '7.00']
    ]
  );
  assert.deepEqual(report.totals, ['', '41.50']);
  assert.equal(report.count, 4);
});

test('a report can be made straight from a table', () => {
  const db = query.keep(shop(), 'reports', { name: 'Towns', source: 'tables:people', group: '', totals: {} }, { id: 'r' });
  const report = query.report(db, db.reports[0]);
  assert.deepEqual(
    report.columns.map(column => column.caption),
    ['Name', 'Town']
  );
  assert.equal(report.groups.length, 1);
  assert.deepEqual(report.groups[0].rows[1], ['Bruno', 'York']);
});

test('records linked to the one on show can be listed under it', () => {
  const under = query.under(shop(), 'people', 'a');
  assert.equal(under.length, 1);
  assert.equal(under[0].table.name, 'Orders');
  assert.deepEqual(
    under[0].rows.map(row => row.id),
    ['o1', 'o2']
  );
});

test('a column worked out from money shows as money, and joined words read as words', () => {
  const type = calc => run(shop(), { columns: [{ calc, caption: 'X' }] });
  assert.equal(type('[Price] * [Amount]').rows[0].text[0], '20.00');
  assert.equal(type('[Amount] * 2').rows[0].text[0], '4');
  assert.equal(type('[Customer] & "!"').columns[0].field.type, 'text');
});
