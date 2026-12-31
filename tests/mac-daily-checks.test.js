'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', name), 'utf8');
const files = ['font-checks.yml', 'offline-acceptance.yml', 'product-installers.yml', 'voice-conversion-validation.yml'];

for (const name of files) {
  test(`${name} checks Mac once a day and in runs started by hand, not on every change`, () => {
    const workflow = read(name);
    assert.match(workflow, /^  schedule:\n    - cron: '\d+ \d+ \* \* \*'$/m, 'runs every day');
    assert.match(workflow, /^  workflow_dispatch:/m, 'can be started by hand, as every release is');
    const lists = [...workflow.matchAll(/fromJSON\(\(github\.event_name == 'schedule' \|\| github\.event_name == 'workflow_dispatch'(?:(?: \|\| \(github\.event_name == 'pull_request' && github\.head_ref == '([^']+)'\)))?\)\s+&& '([^']+)'\s+\|\| '([^']+)'\)/g)];
    assert.ok(lists.length > 0, 'the machine list depends on what started the run');
    for (const [, branch, daily, change] of lists) {
      if (branch) {
        assert.equal(branch, 'fix/database-recovery-acceptance-selection-2026-12-31', 'only the named recovery-verification PR gets an extra Mac run');
        assert.ok(['offline-acceptance.yml', 'product-installers.yml'].includes(name), 'only the two recovery-verification workflows may add the scoped Mac run');
      }
      const systems = JSON.parse(daily).map(item => item.runner || item);
      const everyChange = JSON.parse(change).map(item => item.runner || item);
      for (const system of ['ubuntu', 'windows', 'macos']) {
        assert.ok(systems.some(item => item.startsWith(system)), `${system} runs every day`);
      }
      assert.deepEqual(everyChange, systems.filter(item => !item.startsWith('macos')), 'only Mac is left out for a change');
    }
    const group = /^concurrency:\n(?:  #.*\n)*  group: (.*)$/m.exec(workflow);
    if (group) assert.match(group[1], /github\.event_name/, 'a new change does not cancel the daily run');
  });
}

test('the Intel Mac installer check runs whenever the Mac installer is built', () => {
  const workflow = read('product-installers.yml');
  const intel = /^  intel-mac:\\n    name: .*\\n    if: (.*)\\n    needs: build$/m.exec(workflow);
  assert.ok(intel, 'the Intel Mac verification job remains present');
  assert.ok([
    "github.event_name != 'pull_request'",
    "github.event_name != 'pull_request' || github.head_ref == 'fix/database-recovery-acceptance-selection-2026-12-31'"
  ].includes(intel[1]), 'the Intel Mac job keeps its normal policy with only the exact recovery PR exception');
});
