// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/reading.js', import.meta.url), 'utf8');

function boot(getItem) {
  const applied = [];
  runInNewContext(source, {
    localStorage: { getItem },
    document: { documentElement: { style: { setProperty: (key, value) => applied.push([key, value]) } } },
  });
  return applied;
}

test('reading scale applies only the three local choices before rendering', () => {
  for (const value of ['1', '1.15', '1.3']) {
    assert.deepEqual(boot(key => key === 'reading-size' ? value : null), [['--reading', value]]);
  }
  for (const value of [null, '', '0', '2', '-1', 'auto']) assert.deepEqual(boot(() => value), []);
});

test('blocked local storage still allows the default first paint', () => {
  assert.deepEqual(boot(() => { throw new Error('Unavailable'); }), []);
});
