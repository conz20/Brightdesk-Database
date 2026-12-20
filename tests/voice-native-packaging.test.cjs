'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
  EXPECTED_ONEDNN_REVISION,
  EXPECTED_RUNTIME_REVISION,
  verifyNativeVoiceRuntime
} = require('../scripts/verify-native-voice-runtime');

function makeRuntime(platform = 'linux', extraFiles = []) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-voice-native-'));
  const executable = platform === 'win32'
    ? 'brightdesk-voice-native-host.exe'
    : 'brightdesk-voice-native-host';
  const library = platform === 'win32'
    ? 'dnnl.dll'
    : platform === 'darwin'
      ? 'libdnnl.3.dylib'
      : 'libdnnl.so.3';
  const names = [
    [executable, 'brightdesk-native-host'],
    [library, 'oneDNN native runtime'],
    ['LICENSE-ONEDNN.txt', 'Apache License 2.0'],
    ['THIRD-PARTY-PROGRAMS-ONEDNN.txt', 'oneDNN third-party notices'],
    ...extraFiles
  ];
  const files = names.map(([name, content]) => {
    fs.writeFileSync(path.join(directory, name), content);
    return {
      name,
      sha256: crypto.createHash('sha256').update(content).digest('hex')
    };
  });
  fs.writeFileSync(path.join(directory, 'voice-runtime-manifest.json'), JSON.stringify({
    version: 1,
    runtimeRevision: EXPECTED_RUNTIME_REVISION,
    oneDNNRevision: EXPECTED_ONEDNN_REVISION,
    platform,
    arch: platform === 'darwin' ? 'universal2' : 'x64',
    files
  }));
  return directory;
}

test('native runtime verifier accepts complete Windows, macOS and Linux resource sets', () => {
  for (const platform of ['win32', 'darwin', 'linux']) {
    const directory = makeRuntime(platform);
    try {
      const result = verifyNativeVoiceRuntime({ directory, platform });
      assert.equal(result.fileCount, 4);
      assert.equal(result.platform, platform);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  }
});

test('native runtime verifier rejects a modified binary or dynamic library', () => {
  const directory = makeRuntime('linux');
  try {
    fs.appendFileSync(path.join(directory, 'libdnnl.so.3'), 'tampered');
    assert.throws(
      () => verifyNativeVoiceRuntime({ directory, platform: 'linux' }),
      /SHA-256/
    );
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('native runtime verifier rejects model weights in the installer payload', () => {
  const directory = makeRuntime('linux', [['unexpected.vfrm', 'model weights']]);
  try {
    assert.throws(
      () => verifyNativeVoiceRuntime({ directory, platform: 'linux' }),
      /Model weights must not be bundled/
    );
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('native runtime verifier rejects a mismatched source revision', () => {
  const directory = makeRuntime('linux');
  try {
    const manifestPath = path.join(directory, 'voice-runtime-manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.runtimeRevision = '0'.repeat(40);
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    assert.throws(
      () => verifyNativeVoiceRuntime({ directory, platform: 'linux' }),
      /does not match the pinned build/
    );
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
