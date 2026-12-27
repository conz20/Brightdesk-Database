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
