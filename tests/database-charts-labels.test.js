'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/database-service.js');
const query = require('../src/database-query.js');
const charts = require('../src/database-chart.js');
const labels = require('../src/database-labels.js');

function shop() {
  let db = service.createDatabase({ name: 'Shop' }, { tableId: 'people' });
  db = service.renameTable(db, 'people', 'People');
  db = service.addField(db, 'people', { name: 'Name' }, { id: 'name' });
  db = service.addField(db, 'people', { name: 'Street' }, { id: 'street' });
  db = service.addField(db, 'people', { name: 'Town' }, { id: 'town' });
  db = service.addRecord(db, 'people', { name: 'Ann', street: '1 High St', town: 'Perth' }, { id: 'ann' });
  db = service.addRecord(db, 'people', { name: 'Bo', town: 'Hobart' }, { id: 'bo' });
  db = service.addTable(db, { name: 'Orders' }, { id: 'orders' });
  db = service.addField(db, 'orders', { name: 'Who', type: 'lookup', link: { table: 'people' } }, { id: 'who' });
  db = service.addField(db, 'orders', { name: 'On', type: 'date' }, { id: 'on' });
  db = service.addField(db, 'orders', { name: 'Cost', type: 'currency' }, { id: 'cost' });
  return service.addRecords(db, 'orders', [
    { who: 'ann', on: '2026-01-05', cost: 10 },
    { who: 'ann', on: '2026-01-20', cost: 5 },
    { who: 'bo', on: '2026-02-01', cost: 20 },
    { who: 'bo', cost: -3 }
  ]);
}
const pairs = found => found.rows.map(row => [row.name, row.total]);

test('a chart adds up one field for each group of another', () => {
  const db = shop();
  const spec = {
    source: 'tables:orders',
    group: 'who',
    value: 'cost',
    total: 'sum'
  };
  assert.deepEqual(pairs(query.chart(db, spec)), [
    ['Ann', 15],
    ['Bo', 17]
  ]);
  assert.equal(query.chart(db, spec).rows[0].text, '15.00');
  assert.deepEqual(pairs(query.chart(db, { ...spec, total: 'count' })), [
    ['Ann', 2],
    ['Bo', 2]
  ]);
  assert.deepEqual(pairs(query.chart(db, { ...spec, group: 'on', by: 'month' })), [
    ['2026-01', 15],
    ['2026-02', 20],
    ['(Empty)', -3]
  ]);
});

test('a chart on a form can show only what belongs to the record', () => {
  const db = shop();
  const spec = {
    source: 'tables:orders',
    group: 'on',
    by: 'month',
    value: 'cost',
    total: 'sum',
    link: 'who'
  };
  assert.deepEqual(pairs(query.chart(db, spec, { record: 'ann' })), [['2026-01', 15]]);
  assert.deepEqual(pairs(query.chart(db, { ...spec, link: '' }, { record: 'ann' })).length, 3);
});

test('a chart can use a query, and says what it still needs', () => {
  let db = shop();
  db = query.keep(
    db,
    'queries',
    {
      name: 'Big',
      table: 'orders',
      columns: [{ path: 'who' }, { path: 'cost' }],
      rules: [{ path: 'cost', is: 'more', value: '6' }]
    },
    { id: 'big' }
  );
  assert.deepEqual(
    pairs(
      query.chart(db, {
        source: 'queries:big',
        group: 'who',
        value: 'cost',
        total: 'sum'
      })
    ),
    [
      ['Ann', 10],
      ['Bo', 20]
    ]
  );
  assert.throws(
    () =>
      query.chart(db, {
        source: 'tables:orders',
        group: '',
        value: 'cost',
        total: 'sum'
      }),
    /Choose/
  );
  assert.throws(
    () =>
      query.chart(db, {
        source: 'tables:orders',
        group: 'on',
        value: 'who',
        total: 'sum'
      }),
    /not a number/
  );
  assert.throws(
    () =>
      query.chart(db, {
        source: 'tables:gone',
        group: 'on',
        value: 'who',
        total: 'count'
      }),
    /no longer/
  );
});

test('the steps of a chart are round and reach below zero when needed', () => {
  assert.deepEqual(charts.steps([0, 17]), [0, 5, 10, 15, 20]);
  assert.deepEqual(charts.steps([-3, 17]), [-5, 0, 5, 10, 15, 20]);
  assert.deepEqual(charts.steps([0]), [0, 1]);
  assert.deepEqual(charts.steps([0.2, 0.7]), [0, 0.2, 0.4, 0.6, 0.8]);
  for (const values of [[1234567], [-90, -10], [3, 4]]) {
    const found = charts.steps(values);
    assert.ok(found[0] <= Math.min(0, ...values) && found.at(-1) >= Math.max(0, ...values) && found.length <= 9, String(found));
  }
});

test('columns and bars start at zero, whichever way they go', () => {
  const { marks, zero } = charts.columns([{ total: 10 }, { total: -5 }, { total: 0 }], { width: 300, height: 200 });
  assert.ok(marks[0].y < zero && Math.abs(marks[0].y + marks[0].height - zero) < 0.02);
  assert.equal(marks[1].y, zero);
  assert.equal(marks[2].height, 0);
  const bars = charts.bars([{ total: 10 }, { total: -5 }], { width: 300 });
  assert.equal(bars.marks[0].x, bars.zero);
  assert.ok(Math.abs(bars.marks[1].x + bars.marks[1].width - bars.zero) < 0.02);
});

test('a pie has no more pieces than colours, and refuses less than zero', () => {
  const many = Array.from({ length: 12 }, (_, index) => ({
    name: `N${index}`,
    total: index + 1
  }));
  const pieces = charts.pie(many);
  assert.equal(pieces.length, 8);
  assert.equal(pieces.at(-1).name, 'Others');
  assert.equal(
    pieces.reduce((sum, piece) => sum + piece.total, 0),
    78
  );
  assert.throws(() => charts.pie([{ name: 'A', total: -1 }]), /below zero/);
  assert.equal(charts.pie([{ name: 'A', total: 4 }]).length, 1);
});

test('labels leave out empty lines and fill sheets from the first free label', () => {
  const db = shop();
  const item = {
    source: 'tables:people',
    labels: {
      sheet: 'a4-21',
      text: '[Name]\n[Street]\n[Town] [Nothing here]',
      skip: 20
    }
  };
  const made = labels.lay(query.run(db, query.sourceOf(db, item.source)), item.labels);
  assert.equal(made.pages.length, 2);
  assert.equal(made.pages[0].length, 21);
  assert.equal(made.pages[0][19], null);
  assert.deepEqual(made.pages[0][20], ['Ann', '1 High St', 'Perth']);
  assert.deepEqual(made.pages[1][0], ['Bo', 'Hobart']);
  assert.equal(made.count, 2);
});

test('labels can be printed more than once, and stay within reason', () => {
  const db = shop();
  const found = query.run(db, query.sourceOf(db, 'tables:people'));
  const made = labels.lay(found, {
    sheet: 'letter-10',
    text: '[name]',
    copies: 3
  });
  assert.deepEqual(
    made.pages[0].slice(0, 6).map(lines => lines[0]),
    ['Ann', 'Ann', 'Ann', 'Bo', 'Bo', 'Bo']
  );
  assert.equal(labels.lay(found, { sheet: 'nothing', text: '' }).sheet, labels.SHEETS['a4-21']);
  assert.deepEqual(labels.lay(found, { sheet: 'a4-21', text: '' }).pages, []);
  assert.equal(labels.first(found.columns), '[Name]\n[Street]\n[Town]');
  for (const sheet of Object.values(labels.SHEETS)) {
    const [width, height] = labels.PAPERS[sheet.paper];
    assert.ok(sheet.left + sheet.across * sheet.width + (sheet.across - 1) * sheet.gap <= width + 0.5);
    assert.ok(sheet.top + sheet.down * sheet.height <= height + 0.5);
  }
});

test('a form is never put inside itself', () => {
  let db = shop();
  db = query.keep(
    db,
    'forms',
    {
      name: 'A',
      table: 'people',
      parts: [{ id: 'p', kind: 'form', form: 'b' }]
    },
    { id: 'a' }
  );
  db = query.keep(db, 'forms', { name: 'B', table: 'orders' }, { id: 'b' });
  db = query.keep(db, 'forms', { name: 'Menu', nav: { tabs: [{ what: 'forms:a' }] } }, { id: 'menu' });
  assert.equal(query.holds(db, 'a', 'b'), true);
  assert.equal(query.holds(db, 'b', 'a'), false);
  assert.equal(query.holds(db, 'a', 'a'), true);
  assert.equal(query.holds(db, 'menu', 'b'), true);
  db = query.keep(db, 'forms', {
    ...query.find(db, 'forms', 'b'),
    parts: [{ id: 'q', kind: 'form', form: 'a' }]
  });
  assert.equal(query.holds(db, 'b', 'menu'), false);
});
