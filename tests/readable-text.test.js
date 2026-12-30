'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');

const frame = read('frame/frame-window.css');
const styles = read('database-window.css');

// The part between the braces of the last rule with this selector.
const rule = (sheet, selector) => {
  const start = `\n${sheet}`.lastIndexOf(`\n${selector} {`);
  assert.ok(start >= 0, `no rule for ${selector}`);
  return sheet.slice(sheet.indexOf('{', start) + 1, sheet.indexOf('}', start));
};
const colours = body => Object.fromEntries([...body.matchAll(/(--bd-[a-z0-9]+):\s*(#[0-9a-f]{3,6})/gi)].map(([, name, value]) => [name, value]));
const light = colours(rule(frame, 'html.bd-window'));
const dark = { ...light, ...colours(rule(frame, 'html.bd-window.bd-dark')) };

const luminance = hex => {
  const full = hex.length === 4 ? [...hex.slice(1)].map(x => x + x).join('') : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) / 255).map(x => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (text, behind) => {
  const [high, low] = [luminance(text), luminance(behind)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
};

test('the hint in an empty box can be read in light and dark mode', () => {
  const body = rule(styles, 'html.bd-database :is(input, textarea)::placeholder');
  const text = /(?:^|[;\s])color:\s*var\((--bd-[a-z0-9]+)\)/.exec(body)?.[1];
  assert.ok(text, 'the hint does not follow the window');
  assert.match(body, /opacity:\s*1/);
  for (const [mode, set] of [['light', light], ['dark', dark]]) {
    const value = contrast(set[text], set['--bd-field']);
    assert.ok(value >= 4.5, `the hint in ${mode} mode has a contrast of only ${value.toFixed(2)}`);
  }
});
