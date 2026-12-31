// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSyncGate, due, neededSource, shouldWakeSync } from '../src/auto-sync.ts';

test('restored device data waits for explicit refresh on entry and resume', () => {
  assert.equal(shouldWakeSync(true, false, false), false);
  assert.equal(shouldWakeSync(true, true, true), false);
  assert.equal(shouldWakeSync(false, false, false), true);
  assert.equal(shouldWakeSync(false, true, true), true);
  assert.equal(neededSource('data', '', Date.now(), true), '');
  assert.equal(neededSource('data', '', Date.now(), false), 'medicine');
});

test('saved snapshot stays visible until success and concurrent acquisition is skipped', async () => {
  const gate = createSyncGate();
  const pending = Promise.withResolvers();
  const saved = { label: 'saved', time: 1 };
  let view = saved;
  const run = () => gate.run('official', '', () => pending.promise, () => true, value => { view = value; });
  const first = run();
  await run();
  assert.equal(view, saved);
  pending.resolve({ label: 'live', time: 2 });
  await first;
  assert.equal(view.label, 'live');
});

test('failure and cancellation retain original label and time, with backoff', async () => {
  for (const cancel of [true, false]) {
    const gate = createSyncGate();
    const saved = { label: 'saved', time: 1 };
    let view = saved;
    await assert.rejects(gate.run('official', '', async () => {
      if (!cancel) throw new Error('503');
      gate.cancel();
      return {};
    }, () => true, value => { view = value; }));
    await gate.run('official', '', assert.fail, () => true, assert.fail);
    assert.equal(view, saved);
  }
});

test('changed session discards a pending result', async () => {
  const pending = Promise.withResolvers();
  let generation = 1;
  const run = createSyncGate().run('official', '', () => pending.promise, () => generation === 1, assert.fail);
  generation++;
  pending.resolve({});
  await run;
});

test('15 minute boundary and local modes', () => {
  const epoch = new Date(0).toISOString();
  assert.equal(due('official', epoch, 899999, 0), false);
  assert.equal(due('official', epoch, 900000, 0), true);
  for (const mode of ['demo', 'import', 'anonymous']) assert.equal(due(mode, '', 900000, 0), false);
});
