'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../src/database-rules.js');
const service = require('../src/database-service.js');
const query = require('../src/database-query.js');

const TODAY = '2026-12-20';
function shop() {
  let db = service.createDatabase({ name: 'Shop' }, { tableId: 'people' });
  db = service.addField(db, 'people', { name: 'Name' }, { id: 'name' });
  db = service.addField(db, 'people', { name: 'Phone' }, { id: 'phone' });
  db = service.addField(db, 'people', { name: 'Spent', type: 'currency' }, { id: 'spent' });
  db = service.addField(db, 'people', { name: 'Limit', type: 'currency' }, { id: 'limit' });
  return service.addRecord(db, 'people', { name: 'Ann', phone: '12', spent: 5, limit: 10 }, { id: 'ann' });
}
const valuesOf = (db, id) => db.tables[0].rows.find(row => row.id === id).values;

test('an input mask puts the brackets and spaces in by itself', () => {
  assert.equal(rules.finish('(00) 0000 0000', '0298765432'), '(02) 9876 5432');
  assert.equal(rules.finish('(00) 0000 0000', '(02) 9876 5432'), '(02) 9876 5432');
  assert.equal(rules.finish('>LL00', 'ab12'), 'AB12');
  assert.equal(rules.finish('>L<??', 'aNN'), 'Ann');
  assert.equal(rules.finish('\\A-000', '123'), 'A-123');
});

test('letters and numbers that may be left out are left out', () => {
  assert.equal(rules.finish('9990', '7'), '7');
  assert.equal(rules.finish('9990', '1234'), '1234');
  assert.equal(rules.finish('>L?09 0LL', 'sw1a 1aa'), null);
  assert.equal(rules.finish('>L?0A 0LL', 'sw1a1aa'), 'SW1A 1AA');
});

test('words that do not fit an input mask are not taken', () => {
  for (const wrong of ['123', 'abcd', '12345']) assert.equal(rules.finish('0000', wrong), null);
});

test('a box with a mask fills in while somebody types', () => {
  assert.equal(rules.typing('(00) 0000 0000', '0'), '(0');
  assert.equal(rules.typing('(00) 0000 0000', '029'), '(02) 9');
  assert.equal(rules.typing('(00) 0000 0000', '(02) 98x7'), '(02) 987');
  assert.equal(rules.typing('0000', '12345'), '1234');
  assert.equal(rules.typing('0000', ''), '');
});

test('a mask needs at least one place to type in', () => {
  assert.throws(() => rules.checkMask('---'), /place to type/);
  assert.throws(() => rules.checkMask('0'.repeat(200)), /too long/);
  assert.equal(rules.checkMask(' 0000 '), '0000');
  for (const [, mask] of rules.MASKS) assert.equal(rules.checkMask(mask), mask);
});

test('a field keeps its mask and uses it for new and changed records', () => {
  let db = service.updateField(shop(), 'people', 'phone', {
    mask: '0000 000 000'
  });
  db = service.addRecord(db, 'people', { name: 'Bo', phone: '0412345678' }, { id: 'bo' });
  assert.equal(valuesOf(db, 'bo').phone, '0412 345 678');
  assert.throws(() => service.addRecord(db, 'people', { name: 'Cy', phone: '04' }), /Phone has to look like 0000 000 000/);
  assert.throws(() => service.updateRecord(db, 'people', 'bo', { phone: 'x' }), /look like/);
  assert.equal(valuesOf(service.updateRecord(db, 'people', 'bo', { phone: '' }), 'bo').phone, null);
});

test('a record from before the mask can still be changed elsewhere', () => {
  const db = service.updateField(shop(), 'people', 'phone', {
    mask: '0000 000 000'
  });
  assert.equal(valuesOf(db, 'ann').phone, '12');
  assert.equal(valuesOf(service.updateRecord(db, 'people', 'ann', { name: 'Anna' }), 'ann').name, 'Anna');
  assert.equal(service.misfits(db, 'people', 'phone'), 1);
});

test('a validation rule refuses what does not fit, in your own words', () => {
  let db = service.updateField(shop(), 'people', 'spent', {
    rule: { is: 'least', value: '0', text: 'Spent cannot be below zero.' }
  });
  assert.throws(() => service.updateRecord(db, 'people', 'ann', { spent: -1 }), /Spent cannot be below zero\./);
  assert.equal(valuesOf(service.updateRecord(db, 'people', 'ann', { spent: 0 }), 'ann').spent, 0);
  assert.equal(valuesOf(service.updateRecord(db, 'people', 'ann', { spent: '' }), 'ann').spent, null);
  db = service.updateField(db, 'people', 'spent', {
    rule: { is: 'between', value: '1', to: '9' }
  });
  assert.throws(() => service.updateRecord(db, 'people', 'ann', { spent: 10 }), /Spent is between 1 and 9/);
  db = service.updateField(db, 'people', 'spent', { rule: null });
  assert.equal(valuesOf(service.updateRecord(db, 'people', 'ann', { spent: -1 }), 'ann').spent, -1);
});

test('a rule that cannot work is not kept', () => {
  assert.throws(
    () =>
      service.updateField(shop(), 'people', 'spent', {
        rule: { is: 'least', value: 'many' }
      }),
    /number/
  );
  assert.throws(
    () =>
      service.updateField(shop(), 'people', 'spent', {
        rule: { is: 'contains', value: 'a' }
      }),
    /another rule/
  );
  assert.equal(
    service
      .updateField(shop(), 'people', 'spent', {
        rule: { is: 'least', value: '0' }
      })
      .tables[0].fields.find(f => f.id === 'spent').rule.value,
    '0'
  );
});

test('changing the kind of a field lets go of a rule that no longer suits it', () => {
  let db = service.updateField(shop(), 'people', 'spent', {
    rule: { is: 'least', value: '0' }
  });
  db = service.updateField(db, 'people', 'spent', { type: 'text' });
  assert.equal(db.tables[0].fields.find(field => field.id === 'spent').rule, undefined);
});

test('a rule for the whole record compares its fields', () => {
  const db = service.setTableRule(shop(), 'people', {
    formula: '[Spent]<=[Limit]',
    text: 'Over the limit.'
  });
  assert.throws(() => service.updateRecord(db, 'people', 'ann', { spent: 11 }), /Over the limit\./);
  assert.equal(valuesOf(service.updateRecord(db, 'people', 'ann', { spent: 10 }), 'ann').spent, 10);
  assert.throws(
    () =>
      service.addRecords(db, 'people', [
        { spent: 1, limit: 2 },
        { spent: 3, limit: 2 }
      ]),
    /Over the limit\./
  );
  assert.throws(() => service.setTableRule(db, 'people', { formula: '[Nothing]>1' }), /Nothing/);
  assert.equal(service.setTableRule(db, 'people', null).tables[0].rule, undefined);
});

test('the record rule follows a field that gets a new name, and keeps a field from being deleted', () => {
  let db = service.setTableRule(shop(), 'people', {
    formula: '[Spent]<=[Limit]'
  });
  assert.throws(() => service.deleteField(db, 'people', 'limit'), /rule/);
  db = service.updateField(db, 'people', 'limit', { name: 'Most' });
  assert.equal(db.tables[0].rule.formula, '[Spent]<=[Most]');
  assert.throws(() => service.updateRecord(db, 'people', 'ann', { spent: 99 }), /Spent/);
});

test('colour rules mark one box or the whole record', () => {
  let db = service.setColours(shop(), 'people', [
    { field: 'spent', is: 'more', value: '4', colour: 'red' },
    { field: 'name', is: 'starts', value: 'a', colour: 'blue', line: true },
    { field: 'spent', is: 'more', value: '0', colour: 'green' }
  ]);
  assert.deepEqual(service.coloursOf(db, 'people', 'ann', TODAY), {
    line: 'blue',
    fields: { spent: 'red' }
  });
  db = service.updateRecord(db, 'people', 'ann', { name: 'Bea', spent: 1 });
  assert.deepEqual(service.coloursOf(db, 'people', 'ann', TODAY), {
    line: '',
    fields: { spent: 'green' }
  });
  assert.throws(() => service.setColours(db, 'people', [{ field: 'spent', is: 'more', value: 'x', colour: 'red' }]), /number/);
  assert.throws(() => service.setColours(db, 'people', [{ field: 'spent', is: 'more', value: '1', colour: 'url(x)' }]), /colour/);
  assert.deepEqual(
    service.deleteField(db, 'people', 'spent').tables[0].colours.map(rule => rule.field),
    ['name']
  );
});

test('reports and queries know which record a line is, so colours follow it', () => {
  const db = service.setColours(shop(), 'people', [{ field: 'spent', is: 'more', value: '4', colour: 'red' }]);
  const found = query.run(db, {
    table: 'people',
    columns: [{ path: 'name' }, { path: 'spent' }]
  });
  assert.deepEqual(query.colours(db, { table: 'people' }, found), [{ line: '', cells: ['', 'red'] }]);
  const added = query.run(db, {
    table: 'people',
    totals: true,
    columns: [{ path: 'spent', total: 'sum' }]
  });
  assert.deepEqual(query.colours(db, { table: 'people', totals: true }, added), [{ line: '', cells: [''] }]);
  const report = query.report(db, {
    name: 'R',
    source: 'tables:people',
    hidden: ['phone']
  });
  assert.deepEqual(report.groups[0].colours, [{ line: '', cells: ['', 'red', ''] }]);
});

test('a record rule waits until the boxes it uses are filled in', () => {
  const db = service.setTableRule(shop(), 'people', { formula: '[Spent]<=[Limit]' });
  assert.equal(valuesOf(service.updateRecord(db, 'people', 'ann', { limit: '' }), 'ann').limit, null);
});
