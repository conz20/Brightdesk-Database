'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const service = require('../src/database-service');
const {
  FONT_FAMILIES,
  normalizeFontFamily,
  fontFamilyStack,
  setDatabaseFontFamily,
  getDatabaseFontFamily
} = require('../src/database-typography');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('allows the eight bundled font families and five Aptos system-only names', () => {
  for (const family of [
    'Inter', 'Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display',
    'Archivo', 'Geist Mono', 'Carter One', 'Aptos', 'Aptos Display',
    'Aptos Mono', 'Aptos Narrow', 'Aptos Serif'
  ]) {
    assert.equal(normalizeFontFamily(family), family);
    assert.ok(FONT_FAMILIES.includes(family));
  }
});

test('accepts any font on the computer or in the Brightdesk font list, in any language', () => {
  for (const family of ['Calibri', 'Noto Sans JP', 'Khmer Busra', 'M PLUS 1p', 'メイリオ']) assert.equal(normalizeFontFamily(family), family);
});

test('rejects unsafe CSS family names', () => {
  for (const value of ['Inter"; color: red', 'url(javascript:alert(1))', 'Inter; background:url(x)', '', null, 42]) {
    assert.equal(normalizeFontFamily(value), null);
  }
});

test('returns a local font stack and Inter fallback', () => {
  assert.equal(fontFamilyStack('Roboto'), '"Roboto", "Inter", system-ui, sans-serif');
  assert.equal(fontFamilyStack('Aptos Display'), '"Aptos Display", "Inter", system-ui, sans-serif');
  assert.equal(fontFamilyStack('bad;value'), '"Inter", system-ui, sans-serif');
});

test('saves a database-wide font preference without altering tables or records', () => {
  const database = service.createDatabase({ name: 'Research' }, { now: '2026-12-14T00:00:00.000Z' });
  const updated = setDatabaseFontFamily(database, 'IBM Plex Sans');
  assert.equal(updated.fontFamily, 'IBM Plex Sans');
  assert.deepEqual(updated.tables, database.tables);
  assert.equal(database.fontFamily, undefined);
  assert.equal(getDatabaseFontFamily(updated), 'IBM Plex Sans');
});

test('database font preference survives existing service operations and JSON persistence', () => {
  let database = service.createDatabase({ name: 'Research' }, { now: '2026-12-14T00:00:00.000Z' });
  database = setDatabaseFontFamily(database, 'Playfair Display');
  const table = database.tables[0];
  database = service.addField(database, table.id, { name: 'Owner', type: 'text' }, { now: '2026-12-14T00:01:00.000Z' });
  database = service.addRecord(database, table.id, { [database.tables[0].fields[1].id]: 'Conz' }, { now: '2026-12-14T00:02:00.000Z' });
  const restored = JSON.parse(JSON.stringify(database));
  assert.equal(restored.fontFamily, 'Playfair Display');
  assert.equal(restored.tables[0].rows[0].values[restored.tables[0].fields[1].id], 'Conz');
});

test('normalizes untrusted imported database font settings before applying display styles', () => {
  assert.equal(getDatabaseFontFamily({ fontFamily: 'Carter One' }), 'Carter One');
  assert.equal(getDatabaseFontFamily({ fontFamily: 'url(javascript:alert(1))' }), null);
  assert.equal(getDatabaseFontFamily({}), null);
});

test('Database loads the typography helper and exposes a saved database font selector', () => {
  const html = read('src/index.html');
  const workspace = read('src/database-workspace.js');
  assert.ok(html.indexOf('database-typography.js') >= 0);
  assert.ok(html.indexOf('database-typography.js') < html.indexOf('database-workspace.js'));
  assert.ok(html.includes('id="database-font-family"'));
  assert.ok(workspace.includes('databaseTypography.setDatabaseFontFamily('));
  assert.ok(workspace.includes('BrightdeskDocumentText.paint('));
});

test('Database README records saved typography and CSV export boundaries', () => {
  const readme = read('README.md');
  assert.match(readme, /choose a font family for the database/i);
  assert.match(readme, /CSV export remains plain text/i);
  assert.match(readme, /Aptos is local-system only/i);
});
