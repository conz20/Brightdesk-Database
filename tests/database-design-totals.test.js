'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/database-service.js');

function sample() {
  let db = service.createDatabase({ name: 'Garden' }, { tableId: 't' });
  db = service.addField(db, 't', { name: 'Name', type: 'text' }, { id: 'name' });
  db = service.addField(db, 't', { name: 'Plots', type: 'number' }, { id: 'plots' });
  db = service.addField(db, 't', { name: 'Paid', type: 'checkbox' }, { id: 'paid' });
  db = service.addRecord(db, 't', { name: 'Amara', plots: 4, paid: true }, { id: 'a' });
  db = service.addRecord(db, 't', { name: 'Bruno', plots: 7, paid: false }, { id: 'b' });
  return service.addRecord(db, 't', { name: '', plots: '', paid: true }, { id: 'c' });
}
const field = (db, id) => db.tables[0].fields.find(item => item.id === id);

test('a total can be a sum, average, count, smallest or largest', () => {
  const db = sample();
  const total = kind => service.fieldTotal(field(db, 'plots'), db.tables[0].rows, kind);
  assert.equal(total('sum'), 11);
  assert.equal(total('average'), 5.5);
  assert.equal(total('count'), 2);
  assert.equal(total('minimum'), 4);
  assert.equal(total('maximum'), 7);
  assert.equal(total(''), null);
});

test('a total of nothing is empty rather than a wrong number', () => {
  const db = sample();
  assert.equal(service.fieldTotal(field(db, 'plots'), [], 'average'), null);
  assert.equal(service.fieldTotal(field(db, 'plots'), [], 'count'), 0);
});

test('number fields offer every total and other fields offer only a count', () => {
  const db = sample();
  assert.deepEqual(service.totalKinds(field(db, 'plots')), ['sum', 'average', 'count', 'minimum', 'maximum']);
  assert.deepEqual(service.totalKinds(field(db, 'name')), ['count']);
});

test('a yes or no field counts the ticked records', () => {
  const db = sample();
  assert.equal(service.fieldTotal(field(db, 'paid'), db.tables[0].rows, 'count'), 2);
});

test('the chosen total is kept with the field', () => {
  const db = service.setFieldTotal(sample(), 't', 'plots', 'sum');
  assert.equal(field(db, 'plots').total, 'sum');
  assert.equal(field(service.updateField(db, 't', 'plots', { name: 'Beds' }), 'plots').total, 'sum');
  assert.throws(() => service.setFieldTotal(db, 't', 'name', 'sum'), /total/i);
});

test('a field can have a description', () => {
  const db = service.updateField(sample(), 't', 'name', {
    description: 'Full name'
  });
  assert.equal(field(db, 'name').description, 'Full name');
});

test('fields can be put in another order, with the ID field staying first', () => {
  const order = db => db.tables[0].fields.map(item => item.id);
  assert.deepEqual(order(service.moveField(sample(), 't', 'paid', -1)), ['id', 'name', 'paid', 'plots']);
  assert.deepEqual(order(service.moveField(sample(), 't', 'name', -1)), ['id', 'name', 'plots', 'paid']);
  assert.deepEqual(order(service.moveField(sample(), 't', 'paid', 1)), ['id', 'name', 'plots', 'paid']);
});
