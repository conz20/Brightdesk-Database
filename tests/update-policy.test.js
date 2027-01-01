'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { getUpdaterPreferences } = require('../src/update-policy');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, 'src', file), 'utf8');

test('official update checks never download or install without customer consent', () => {
  assert.deepEqual(getUpdaterPreferences(), {
    autoDownload: false,
    autoInstallOnAppQuit: false, requestHeaders: { 'x-user-staging-id': 'none' }
  });
});

test('the main process applies customer-controlled updater preferences', () => {
  const main = read('main.js');
  assert.match(main, /Object\.assign\(autoUpdater, getUpdaterPreferences\(\)\)/);
  assert.doesNotMatch(main, /autoUpdater\.autoDownload\s*=\s*true/);
  assert.doesNotMatch(main, /autoUpdater\.autoInstallOnAppQuit\s*=\s*true/);
});

test('an available update has a separate download action and install remains separate', () => {
  const app = read('app.js');
  const preload = read('preload.js');
  const main = read('main.js');
  assert.match(app, /window\.brightdesk\.downloadUpdate\(\)/);
  assert.match(app, /window\.brightdesk\.installUpdate\(\)/);
  assert.match(preload, /updates:download/);
  assert.match(preload, /updates:install/);
  assert.match(main, /ipcMain\.handle\('updates:download'/);
  assert.match(main, /ipcMain\.handle\('updates:install'/);
});

test('official update checks remain available without automatic downloads', () => {
  const main = read('main.js');
  assert.match(main, /checkForUpdates/);
  assert.match(main, /Download the update when you are ready/);
  assert.doesNotMatch(main, /autoUpdater\.autoDownload\s*=\s*true/);
});

test('download labels are present in every bundled language', () => {
  for (const locale of ['en-AU', 'de-DE', 'es-ES', 'fr-FR']) {
    const pack = JSON.parse(fs.readFileSync(path.join(root, 'src', 'languages', locale + '.json'), 'utf8'));
    assert.equal(typeof pack.translations['common.downloadUpdate'], 'string');
    assert.ok(pack.translations['common.downloadUpdate'].trim().length > 0);
  }
});
