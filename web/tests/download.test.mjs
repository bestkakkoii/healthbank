// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import test from 'node:test';
import { downloadBlob, downloadBytes, downloadText } from '../src/download.ts';

test('local downloads report creation faults inside the modal, preserve focus, release URLs and allow retry', t => {
  const trigger = { getBoundingClientRect: () => ({ top: 300 }) };
  const revoked = [], timers = [], anchors = new Set();
  let notice, mode = 'url', serial = 0;
  const modal = { append(node) { notice = node; } };
  const globals = {
    window: { innerHeight: 390, setTimeout(callback, ms) { timers.push({ callback, ms }); } },
    MouseEvent: class { constructor(type, options) { this.type = type; Object.assign(this, options); } },
    document: {
      activeElement: trigger,
      body: { append(node) { anchors.add(node); } },
      querySelector(selector) { return selector === 'dialog[open]' ? modal : notice; },
      createElement(tag) {
        if (tag === 'div') return {
          classList: { add() {} },
          setAttribute(key, value) { this[key] = value; },
          remove() { if (notice === this) notice = undefined; },
        };
        return {
          dispatchEvent(event) {
            assert.equal(event.type, 'click');
            assert.equal(event.cancelable, true);
            if (mode === 'dispatch') throw new Error('synthetic dispatch failure');
            return mode !== 'cancel';
          },
          remove() { anchors.delete(this); },
        };
      },
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  t.mock.method(URL, 'createObjectURL', () => {
    if (mode === 'url') throw new Error('synthetic URL failure');
    return 'blob:synthetic-' + ++serial;
  });
  t.mock.method(URL, 'revokeObjectURL', url => revoked.push(url));
  assert.equal(downloadBlob(() => { throw new Error('synthetic Blob failure'); }, 'one'), false);
  assert.equal(notice.role, 'alert');
  assert.equal(downloadText('test', 'two', 'text/plain'), false);
  assert.match(notice.textContent, /無法建立下載檔案/);
  assert.match(notice.className, /notice-error/);
  assert.equal(globalThis.document.activeElement, trigger);
  mode = 'dispatch';
  assert.equal(downloadBytes(new Uint8Array([1]), 'three', 'application/zip'), false);
  assert.deepEqual(revoked, ['blob:synthetic-1']);
  assert.equal(notice.role, 'alert');
  mode = 'cancel';
  assert.equal(downloadText('cancel', 'four', 'text/plain'), false);
  assert.equal(notice, undefined);
  assert.deepEqual(revoked, ['blob:synthetic-1', 'blob:synthetic-2']);
  mode = 'success';
  assert.equal(downloadText('retry', 'five', 'text/plain'), true);
  assert.equal(anchors.size, 0);
  assert.equal(notice, undefined);
  assert.equal(revoked.length, 2);
  timers.find(timer => timer.ms === 60000).callback();
  assert.deepEqual(revoked, ['blob:synthetic-1', 'blob:synthetic-2', 'blob:synthetic-3']);
});
