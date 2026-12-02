// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileCurrentLaboratory, reconcileLaboratoryStage } from '../src/laboratory-stage.ts';

const token = 'a'.repeat(64);
const record = { raw_check_date: '115/01/02', item_name: '合成項目', result: '1.00000000000000001', unit: '合成單位' };
const report = { records: [record, { ...record }], fetched_at: '2026-10-29T00:00:00Z', complete: false, warnings: [], session_token: token };
const stage = { id: 'b'.repeat(64), base_report_revision: 7, expires_at: '2026-10-29T00:05:00Z', report };
const session = { authenticated: true, mode: 'official', csrf_token: token, report_revision: 8, settings: {}, version: 'synthetic' };
const signal = () => new AbortController().signal;

test('lost-response reconciliation reads only and accepts stable generation/revision with exact duplicate source content', async () => {
  const calls = [];
  const result = await reconcileLaboratoryStage(stage, signal(), async () => { calls.push('session'); return session; },
    async () => { calls.push('report'); return { ...report, records: report.records.map(row => ({ ...row, level: 3 })) }; });
  assert.equal(result.status, 'matched');
  assert.deepEqual(calls, ['session', 'report', 'session']);
});

test('matching counts or revision cannot conceal changed exact values, missing duplicates or cached provenance', async () => {
  for (const current of [
    { ...report, records: [record] },
    { ...report, records: [{ ...record, result: '1' }, record] },
    { ...report, fetched_at: '2026-10-28T00:00:00Z' },
    { ...report, cache_provenance: { kind: 'device_cache' } },
  ]) {
    assert.equal((await reconcileLaboratoryStage(stage, signal(), async () => session, async () => current)).status, 'not_matched');
  }
});

test('revision and identity changes during reconciliation never publish a candidate', async () => {
  for (const [after, status] of [[{ ...session, report_revision: 9 }, 'not_matched'],
    [{ ...session, csrf_token: 'c'.repeat(64) }, 'session_changed']]) {
    let count = 0;
    const result = await reconcileLaboratoryStage(stage, signal(), async () => ++count === 1 ? session : after, async () => report);
    assert.equal(result.status, status);
  }
  const result = await reconcileLaboratoryStage(stage, signal(), async () => ({ ...session, report_revision: 7 }),
    async () => assert.fail('unchanged base revision must not be called adopted'));
  assert.equal(result.status, 'not_matched');
});

test('cancellation during reconciliation stops before the next read', async () => {
  const controller = new AbortController();
  await assert.rejects(reconcileLaboratoryStage(stage, controller.signal, async () => { controller.abort(); return session; },
    async () => assert.fail('cancelled reconciliation must stop')), { name: 'AbortError' });
});

test('keeping the retained version requires matching current source data, not merely the same account', async () => {
  const other = { ...report, records: [{ ...record, result: '2' }] };
  assert.equal((await reconcileCurrentLaboratory(report, token, signal(), async () => session, async () => other)).status, 'not_matched');
  assert.equal((await reconcileCurrentLaboratory(report, token, signal(), async () => session, async () => report)).status, 'matched');
});
