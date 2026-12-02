// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from '../node_modules/typescript/lib/typescript.js';

const source = await readFile(new URL('../src/official_keepalive.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext },
}).outputText;
const { startOfficialKeepAlive, KEEPALIVE_CHECK_MS, KEEPALIVE_ACTIVITY_WINDOW_MS } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
);
const MINUTE = 60_000;

// A manual clock: each advance runs the interval checks, then lets promises settle.
function fakePage() {
  const page = { now: 0, checks: new Set(), marks: new Set() };
  return {
    page,
    environment: {
      now: () => page.now,
      every: (ms, check) => { assert.equal(ms, KEEPALIVE_CHECK_MS); page.checks.add(check); return () => page.checks.delete(check); },
      onActivity: mark => { page.marks.add(mark); return () => page.marks.delete(mark); },
    },
    async advance() {
      page.now += KEEPALIVE_CHECK_MS;
      for (const check of [...page.checks]) check();
      await new Promise(resolve => setImmediate(resolve));
    },
    input() { for (const mark of page.marks) mark(); },
  };
}

test('an official login is kept only while the page is in active use', async () => {
  assert.ok(KEEPALIVE_CHECK_MS < 8 * MINUTE && KEEPALIVE_ACTIVITY_WINDOW_MS >= KEEPALIVE_CHECK_MS);
  const fake = fakePage(), sent = [];
  const stop = startOfficialKeepAlive(fake.environment, {
    send: async () => { sent.push(fake.page.now / MINUTE); },
    isExpiry: () => false,
    onExpired: () => assert.fail('an ordinary check reported expiry'),
  });
  for (let round = 0; round < 7; round++) await fake.advance();
  // Signing in counts as use; with no further input the checks stop after the window.
  assert.deepEqual(sent, [2, 4, 6, 8, 10]);
  fake.input();
  await fake.advance();
  assert.deepEqual(sent, [2, 4, 6, 8, 10, 16]);
  stop();
  assert.equal(fake.page.checks.size, 0);
  assert.equal(fake.page.marks.size, 0);
  await fake.advance();
  assert.deepEqual(sent, [2, 4, 6, 8, 10, 16], 'a stopped page still sent a check');
});

test('an expired login is reported once and ordinary failures are not', async () => {
  const fake = fakePage(), expiry = new Error('synthetic expiry');
  let expired = 0, attempts = 0;
  startOfficialKeepAlive(fake.environment, {
    send: async () => { attempts++; throw attempts === 1 ? new Error('synthetic busy') : expiry; },
    isExpiry: failure => failure === expiry,
    onExpired: () => { expired++; },
  });
  await fake.advance();
  assert.equal(expired, 0, 'a transient failure was treated as expiry');
  await fake.advance();
  assert.equal(expired, 1);
  fake.input(); // still in use: only the recorded expiry may stop further checks
  await fake.advance();
  assert.equal(expired, 1);
  assert.equal(attempts, 2, 'an expired login kept sending checks');
});

test('checks never overlap and stopping aborts the one in flight', async () => {
  const fake = fakePage();
  let attempts = 0, inFlight = null, expired = 0;
  const stop = startOfficialKeepAlive(fake.environment, {
    send: signal => { attempts++; inFlight = signal; return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))); },
    isExpiry: () => true,
    onExpired: () => { expired++; },
  });
  await fake.advance();
  await fake.advance();
  assert.equal(attempts, 1, 'a second check started while one was pending');
  stop();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(inFlight.aborted, true);
  assert.equal(expired, 0, 'an aborted check was reported as expiry');
});
