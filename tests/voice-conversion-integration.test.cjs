'use strict';
const normaliseGitUrl = value => value.replace(/^git\\+ssh:\\/\\/git@github\\.com\\//, 'git+https://github.com/');


const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const packageJson = JSON.parse(read('package.json'));
const packageLock = JSON.parse(read('package-lock.json'));
const voiceRevision = '4c2bb3d5d3c535bce2f1941eb9548388afac7150';
const voiceDependency = `git+https://github.com/conz20/Brightdesk-Voice.git#${voiceRevision}`;

test('Brightdesk Voice runtime is pinned to the reviewed immutable Git revision', () => {
  assert.equal(normaliseGitUrl(packageJson.dependencies['@brightdesk/voice']), voiceDependency);
  assert.equal(normaliseGitUrl(packageLock.packages[''].dependencies['@brightdesk/voice']), voiceDependency);
  assert.equal(
    packageLock.packages['node_modules/@brightdesk/voice'].resolved,
    voiceDependency
  );
});

test('Electron main owns and disposes the local voice manager host', () => {
  const main = read('src/main.js');
  assert.match(main, /require\('@brightdesk\/voice\/electron\/voice-manager'\)/);
  assert.match(main, /createVoiceManagerHost\(/);
  assert.match(main, /getMainWindow:\s*\(\)\s*=>\s*mainWindow/);
  assert.match(main, /voiceManagerHost\?\.dispose\(\)/);
});

test('the isolated preload exposes only the voice manager launch action', () => {
  const preload = read('src/preload.js');
  assert.match(preload, /openVoiceConversion:\s*\(\)\s*=>\s*ipcRenderer\.invoke\('brightdesk:voice-conversion:open-manager'\)/);
  assert.doesNotMatch(preload, /ipcRenderer\.on\(['"]brightdesk:voice-conversion:audio/);
});

test('a visible accessible sidebar control opens the local model and conversion manager', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  assert.match(html, /id="manage-voice-conversion"/);
  assert.match(html, /<b>Voice conversion<\/b>/);
  assert.match(app, /\$\('manage-voice-conversion'\)\.addEventListener\('click'/);
  assert.match(app, /window\.brightdesk\.openVoiceConversion\(\)/);
});

test('the installer prepares and includes the native host and its matching oneDNN runtime', () => {
  const config = read('electron-builder.app.config.js');
  assert.match(config, /prepareNativeHost\(/);
  assert.match(config, /release\/voice-native-host/);
  assert.match(config, /to:\s*'native-host'/);
  assert.match(config, /NSMicrophoneUsageDescription/);
});

test('licence verification records the pinned RVC and oneDNN notices', () => {
  const verifier = read('scripts/verify-licenses.js');
  assert.match(verifier, /requiredVoiceDependency/);
  assert.match(verifier, /BUNDLED_VOICE_NOTICE_LINES/);
  assert.match(verifier, /oneDNN 3\.14\.2/);
  assert.match(verifier, /source-voice permission/);
});
