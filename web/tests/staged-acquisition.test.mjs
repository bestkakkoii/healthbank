// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { stageHealthDataRefresh } from '../src/staged-acquisition.ts';
import { emptyHealthData, healthDataEntryCount } from '../src/health-data.ts';
import { detachHealthDataWorkspace, MAX_ARCHIVE_ATTACHMENT_BYTES } from '../src/health-dataset.ts';

const handle = 'a'.repeat(48);
const row = { title: '合成紀錄', date: '', institution: '', source: '', fields: [] };
const report = entries => ({ category: 'medicine', entries, complete: false, fetched_at: '', coverage: '總數未知' });
function baseline() {
  const snapshot = emptyHealthData();
  snapshot.reports.medicine = report([{ ...row, detail_id: handle,
    document_actions: [{ id: handle, name: '合成操作', kind: 'prepare' }],
    attachments: [{ id: handle, name: '合成附件.pdf', content_type: 'application/pdf' }] }]);
  snapshot.details.medicine = { [handle]: report([row, { ...row }]) };
  snapshot.states.medicine = { status: 'ready', detail_errors: {}, query: { from: '', to: '' } };
  return snapshot;
}
function options(extra = {}) {
  return { snapshot: baseline(), categories: ['medicine'], query: { from: '', to: '' },
    signal: new AbortController().signal, onUpdate() {}, onProgress() {},
    classifyFailure: error => ({ message: error.message, expired: error.message === 'expired', retryable: false }),
    fetchReport: async () => report([]), ...extra };
}

test('staging detaches old capabilities before requests and retains duplicates and loaded relationships', async () => {
  const snapshot = baseline(), before = structuredClone(snapshot);
  let published;
  const result = await stageHealthDataRefresh(options({ snapshot, onUpdate: state => { published = state; },
    fetchReport: async () => {
      const retained = published.retained;
      const entry = retained.reports.medicine.entries[0];
      assert.equal(JSON.stringify(retained).includes(handle), false);
      assert.equal(entry.document_actions, undefined);
      assert.equal(retained.details.medicine[entry.detail_id].entries.length, 2);
      assert.equal(retained.reports.medicine.cache_provenance, undefined);
      assert.equal(retained.reports.medicine.complete, false);
      return report([row]);
    },
  }));
  assert.equal(result.status, 'ready');
  assert.equal(healthDataEntryCount(result.retained), 3);
  assert.equal(healthDataEntryCount(result.candidate), 1);
  assert.deepEqual(snapshot, before);
});

test('list failure retains baseline separately without presenting old data as a new successful result', async () => {
  const result = await stageHealthDataRefresh(options({ fetchReport: async () => { throw new Error('unavailable'); } }));
  assert.equal(result.status, 'partial');
  assert.equal(healthDataEntryCount(result.retained), 3);
  assert.equal(result.candidate.reports.medicine, undefined);
  assert.equal(result.candidate.states.medicine.status, 'failed');
});

test('shared capacity accounts for both retained records and candidate without truncating either response', async () => {
  const result = await stageHealthDataRefresh(options({ limits: { entries: 4, detailRequests: 10 },
    fetchReport: async () => report([row, row]),
  }));
  assert.equal(result.status, 'partial');
  assert.equal(healthDataEntryCount(result.retained), 3);
  assert.equal(healthDataEntryCount(result.candidate), 0);
});

test('nested failure is partial; successful siblings remain only in candidate', async () => {
  const result = await stageHealthDataRefresh(options({ fetchReport: async (_category, reference) => {
    if (!reference) return report([{ ...row, detail_id: 'child' }]);
    throw new Error('missing detail');
  } }));
  assert.equal(result.status, 'partial');
  assert.equal(result.candidate.states.medicine.detail_errors.child, 'missing detail');
  assert.equal(healthDataEntryCount(result.retained), 3);
});

test('cancellation rejects a late response and never publishes after cancellation', async () => {
  const controller = new AbortController();
  const result = await stageHealthDataRefresh(options({ signal: controller.signal,
    onUpdate: () => assert.equal(controller.signal.aborted, false),
    fetchReport: async () => { controller.abort(); return report([row]); },
  }));
  assert.equal(result.status, 'cancelled');
  assert.equal(result.candidate.states.medicine.status, 'cancelled');
  assert.equal(healthDataEntryCount(result.candidate), 0);
  assert.equal(healthDataEntryCount(result.retained), 3);
});

test('authentication expiry clears both generations, including previously retained data', async () => {
  let published;
  const result = await stageHealthDataRefresh(options({ onUpdate: state => { published = state; },
    fetchReport: async () => { throw new Error('expired'); },
  }));
  assert.equal(result.status, 'expired');
  assert.deepEqual(result.retained, emptyHealthData());
  assert.deepEqual(result.candidate, emptyHealthData());
  assert.equal(published, result);
  assert.deepEqual(result.retainedAttachments, []);
});

const attachment = (extra = {}) => ({ category: 'medicine', id: handle, name: '下載檔案.pdf',
  content_type: 'application/pdf', bytes: new TextEncoder().encode('%PDF-合成內容'), ...extra });

test('retained attachments share the snapshot mapping, use inspected metadata, and own their bytes', async () => {
  const file = attachment(), original = new Uint8Array(file.bytes);
  const result = await stageHealthDataRefresh(options({ attachments: [file] }));
  const linked = result.retained.reports.medicine.entries[0].attachments[0];
  const saved = result.retainedAttachments[0];
  assert.equal(linked.id, saved.id);
  assert.notEqual(saved.id, handle);
  assert.equal(linked.name, file.name);
  assert.equal(linked.size, original.byteLength);
  assert.deepEqual(saved.bytes, original);
  file.bytes.fill(0);
  assert.deepEqual(saved.bytes, original);
  assert.equal(saved.content_type, 'application/pdf');
});

test('unlinked saved originals survive and identical source handles stay isolated by category', () => {
  const missing = 'b'.repeat(48), snapshot = baseline();
  snapshot.reports.medicine.entries[0].attachments.push({ id: missing, name: '未下載.pdf', content_type: 'application/pdf' });
  const detached = detachHealthDataWorkspace(snapshot, [attachment(), attachment({ category: 'hospital' })]);
  assert.equal(new Set(detached.attachments.map(file => file.id)).size, 2);
  const missingID = detached.snapshot.reports.medicine.entries[0].attachments[1].id;
  assert.equal(detached.attachments.some(file => file.id === missingID), false);
  assert.equal(detached.attachments[1].category, 'hospital');
  const again = detachHealthDataWorkspace(detached.snapshot, detached.attachments);
  assert.equal(again.snapshot.reports.medicine.entries[0].attachments[0].id, again.attachments[0].id);
  assert.deepEqual(again.attachments[1].bytes, detached.attachments[1].bytes);
});

test('duplicate or oversized attachment sets fail before official requests or publication', async () => {
  const oversized = attachment({ bytes: new Uint8Array(MAX_ARCHIVE_ATTACHMENT_BYTES + 1) });
  for (const files of [[attachment(), attachment()], [oversized]]) {
    await assert.rejects(stageHealthDataRefresh(options({ attachments: files,
      onUpdate: () => assert.fail('invalid attachments must not publish'),
      fetchReport: async () => assert.fail('invalid attachments must not contact official source'),
    })));
  }
});

test('authentication expiry discards retained attachments as well as records', async () => {
  const result = await stageHealthDataRefresh(options({ attachments: [attachment()],
    fetchReport: async () => { throw new Error('expired'); },
  }));
  assert.equal(result.status, 'expired');
  assert.deepEqual(result.retainedAttachments, []);
});
