// What can be printed, and what then lands on the paper. The Print page itself is tested in Brightdesk-Printing.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { create } = require('../src/database-print.js');

const make = (tag, { text, ...more } = {}, children = []) => ({ tag, text, style: {}, children, ...more });
const cells = [];
const printTable = (headings, rows) => ({ tag: 'table', headings, rows, style: {}, querySelectorAll: () => cells });
const ids = printing => printing.scopes().map(scope => scope.id);
const texts = parts => parts.filter(part => part.text).map(part => part.text);

test('every choice has a word in every language', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/database-print.js'), 'utf8');
  const shown = [...source.matchAll(/\b(?:caption|note): '((?:[^'\\]|\\.)+)'/g)].map(match => match[1]);
  assert.ok(shown.length >= 3);
  const folder = path.join(__dirname, '../src/window-words');
  for (const file of fs.readdirSync(folder)) {
    const words = JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8'));
    for (const english of shown) assert.ok(words[english], `${file}: ${english}`);
  }
});

const rows = [
  { id: '1', values: { a: 'Ann', b: '2026-12-24' } },
  { id: '2', values: { a: '', b: '' } }
];
const start = ({ found = rows, last = null, open = false } = {}) =>
  create({
    make,
    printTable,
    current: () => ({ name: 'People', rows }),
    fields: () => [
      { id: 'a', name: 'Name' },
      { id: 'b', name: 'Born' }
    ],
    shown: () => found,
    textOf: (field, record) => record.values[field.id],
    last: () => last,
    objectOpen: () => open,
    drawObject: () => [make('h1', { text: 'report' })]
  });

test('the choices follow the search, the record worked in and an open report', () => {
  assert.deepEqual(ids(start()), ['all', 'details']);
  assert.deepEqual(ids(start({ found: [rows[0]], last: '1' })), ['all', 'shown', 'record', 'details']);
  // A record that was deleted is not offered.
  assert.deepEqual(ids(start({ last: '9' })), ['all', 'details']);
  const report = start({ open: true });
  assert.deepEqual(ids(report), []);
  assert.deepEqual(texts(report.printed()), ['report']);
});

test('all records, found records, one record and details are different papers', () => {
  const printing = start({ found: [rows[0]], last: '2' });
  const last = id => (printing.choose(id), printing.printed().at(-1));
  assert.equal(last(null).rows.length, 2);
  assert.deepEqual(last('shown').rows, [['Ann', '2026\u201112\u201124']]);
  assert.deepEqual(last('record').rows, [
    ['Name', ''],
    ['Born', '']
  ]);
  const every = start();
  every.choose('details');
  assert.deepEqual(texts(every.printed()), ['People', 'Ann', 'Record 2']);
});

test('chosen fields come first, follow a search, and never leave an empty paper', () => {
  const people = printFields => ({ name: 'People', rows, printFields });
  const with_ = (printFields, found = rows) =>
    create({
      make,
      printTable,
      current: () => people(printFields),
      fields: () => [
        { id: 'a', name: 'Name' },
        { id: 'b', name: 'Born' }
      ],
      shown: () => found,
      textOf: (field, record) => record.values[field.id],
      last: () => null,
      objectOpen: () => false,
      drawObject: () => []
    });
  assert.deepEqual(ids(with_(['b'])), ['fields', 'all', 'details']);
  const printing = with_(['b'], [rows[0]]);
  printing.choose('fields');
  assert.deepEqual(printing.printed().at(-1).headings, ['Born']);
  assert.deepEqual(printing.printed().at(-1).rows, [['2026\u201112\u201124']]);
  printing.choose('all');
  assert.deepEqual(printing.printed().at(-1).headings, ['Name', 'Born']);
  assert.equal(printing.printed().at(-1).rows.length, 2);
  // Every field, no field, or a field that is gone: nothing was chosen.
  for (const nothing of [undefined, [], ['a', 'b'], ['gone']]) assert.deepEqual(ids(with_(nothing)), ['all', 'details']);
});

test('the fields for paper are kept with the table, in saved files too', () => {
  const service = require('../src/database-service.js');
  const care = require('../src/database-care.js');
  let db = service.createDatabase({ name: 'Shop' });
  const { id } = db.tables[0];
  for (const name of ['First', 'Second', 'Third']) db = service.addField(db, id, { name, type: 'text' });
  const own = () => db.tables[0].fields.filter(field => !field.system).map(field => field.id);
  const all = own();
  db = service.setPrintFields(db, id, [all[2], all[0], 'unknown']);
  assert.deepEqual(db.tables[0].printFields, [all[0], all[2]]);
  assert.deepEqual(care.repair(JSON.parse(JSON.stringify(db))).database.tables[0].printFields, [all[0], all[2]]);
  db = service.deleteField(db, id, all[0]);
  assert.deepEqual(db.tables[0].printFields, [all[2]]);
  db = service.deleteField(db, id, all[2]);
  assert.equal(Object.hasOwn(db.tables[0], 'printFields'), false);
  assert.equal(Object.hasOwn(service.setPrintFields(db, id, own()).tables[0], 'printFields'), false);
});

test('the words of the button and its window are known in every language', () => {
  const folder = path.join(__dirname, '../src/window-words');
  for (const file of fs.readdirSync(folder)) {
    const words = JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8'));
    for (const english of ['Fields to print', 'Print', 'Save']) assert.ok(words[english], `${file}: ${english}`);
  }
});
