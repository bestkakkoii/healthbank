// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import test from 'node:test';
import { exportDataset } from '../src/health-dataset.ts';
import { openResearchSnapshot } from '../src/research-snapshot.ts';
import { emptyResearchNotebook, putResearchNote, validateResearchNotebook } from '../src/research-notebook.ts';
import { migrateResearchNotebook, writeResearchMigrationReport } from '../src/research_migration.ts';

const catalog = [{ id: 'medicine', label: '合成來源', group: '合成', range_mode: 'date_search' }];
function lab(item, result) {
  return { exam_date: '2026-10-01', raw_check_date: '115/10/01', visit_date: '', order_code: '', order_name: '', item_name: item,
    result, unit: '合成單位', reference_text: '', institution: '合成院所', source: 'SYNTHETIC', official_flag: '' };
}
function row(title, value, detail) {
  return { ...(detail ? { detail_id: detail } : {}), title, date: '2026-10-01', institution: '合成院所', source: 'SYNTHETIC',
    fields: [{ name: '合成欄位', value, unit: 'mg' }] };
}
/** Builds a synthetic dataset; `prefix` entries shift list positions and the
 * export-local archive handles so identical rows move between versions. */
async function dataset({ labs, entries, details }) {
  const source = { category: 'medicine', entries, fetched_at: '2026-10-29T00:00:00Z', complete: false, coverage: '未知' };
  return exportDataset({ records: labs, fetched_at: '', complete: false, warnings: [] },
    { reports: { medicine: source }, details: { medicine: Object.fromEntries(Object.entries(details).map(([id, rows]) => [id, { ...source, entries: rows }])) },
      states: { medicine: { status: 'ready', detail_errors: {} } }, query: { from: '', to: '' } }, [], catalog);
}
const signal = () => new AbortController().signal;
async function open(content) { return openResearchSnapshot(new Blob([content]), signal()); }
function sourceOf(snapshot, kind, category = kind === 'laboratory' ? 'laboratory' : 'medicine') {
  return snapshot.manifest.sources.findIndex(value => value.kind === kind && value.category === category);
}

test('research notes carry only identical cited originals across dataset versions and report the rest for review', async () => {
  const detailA = 'a'.repeat(48), detailB = 'b'.repeat(48);
  const previous = await open(await dataset({
    labs: [lab('合成甲', '1.00000000000000001'), lab('合成乙', '7.10')],
    entries: [row('合成清單一', '同值', detailA), row('合成清單一', '同值'), row('合成清單二', '舊值')],
    details: { [detailA]: [row('合成明細', '明細值')] },
  }));
  const current = await open(await dataset({
    labs: [lab('新增合成', '3'), lab('合成甲', '1.00000000000000001'), lab('合成乙', '7.20')],
    entries: [row('新增清單', '新'), row('合成清單一', '同值'), row('合成清單一', '同值', detailB), row('合成清單二', '新值')],
    details: { [detailB]: [row('合成明細', '明細值')] },
  }));
  const labSource = sourceOf(previous, 'laboratory'), listSource = sourceOf(previous, 'list'), detailSource = sourceOf(previous, 'detail');
  const ids = Array.from({ length: 5 }, () => crypto.randomUUID());
  let book = emptyResearchNotebook(previous);
  const notes = [
    { id: ids[0], kind: 'question', text: '甲的原值是否保留？', citation: previous.citation(labSource, 0) },
    { id: ids[1], kind: 'hypothesis', text: '乙的變化需要追蹤', citation: previous.citation(labSource, 1) },
    { id: ids[2], kind: 'personal_note', text: '第二筆相同清單', citation: previous.citation(listSource, 1) },
    { id: ids[3], kind: 'question', text: '清單二改變了嗎？', citation: previous.citation(listSource, 2) },
    { id: ids[4], kind: 'personal_note', text: '明細引用', citation: previous.citation(detailSource, 0) },
  ];
  for (const note of notes) book = putResearchNote(book, note, previous);
  const before = structuredClone(book);
  const { notebook, report } = await migrateResearchNotebook(book, previous, current, signal());
  assert.deepEqual(book, before, 'the previous notebook is never modified');
  assert.equal(report.previous_dataset_sha256, previous.manifest.dataset_sha256);
  assert.equal(report.dataset_sha256, current.manifest.dataset_sha256);
  assert.deepEqual(report.summary, { notes: 5, carried_exact: 2, carried_identical_duplicate: 1, review_required: 2 });
  const byId = new Map(report.items.map(item => [item.id, item]));
  // Exact lab row moved from index 0 to 1; its original string is preserved.
  assert.equal(byId.get(ids[0]).status, 'carried_exact');
  assert.equal(current.resolve(byId.get(ids[0]).citation).result, '1.00000000000000001');
  // A changed value is not re-pointed to the nearest row.
  assert.equal(byId.get(ids[1]).status, 'source_changed_or_missing');
  assert.equal(byId.get(ids[1]).citation, null);
  assert.equal(byId.get(ids[1]).text, '乙的變化需要追蹤');
  // Identical duplicates map by order and disclose multiplicity; detail_id is export-local.
  assert.equal(byId.get(ids[2]).status, 'carried_identical_duplicate');
  assert.equal(byId.get(ids[2]).previous_identical_occurrences, 2);
  assert.equal(byId.get(ids[2]).current_identical_occurrences, 2);
  assert.equal(byId.get(ids[2]).citation, current.citation(sourceOf(current, 'list'), 2));
  assert.equal(byId.get(ids[3]).status, 'source_changed_or_missing');
  assert.equal(byId.get(ids[4]).status, 'carried_exact');
  assert.equal(current.resolve(byId.get(ids[4]).citation).title, '合成明細');
  // The carried notebook is bound to the current version and validates independently.
  assert.equal(notebook.dataset_sha256, current.manifest.dataset_sha256);
  assert.deepEqual(notebook.notes.map(note => note.id).sort(), [ids[0], ids[2], ids[4]].sort());
  assert.deepEqual(validateResearchNotebook(structuredClone(notebook), current), notebook);
  assert.throws(() => validateResearchNotebook(structuredClone(notebook), previous), /引用版本/);
  const written = JSON.parse(writeResearchMigrationReport(report));
  assert.equal(written.schema, 'healthbank.research-notes-migration.v1');
  assert.equal(written.items.length, 5);
});

test('research note migration reduces duplicate multiplicity explicitly and rejects same-version, foreign and cancelled input', async () => {
  const previous = await open(await dataset({ labs: [lab('合成甲', '5'), lab('合成甲', '5')], entries: [row('清單', '值')], details: {} }));
  const current = await open(await dataset({ labs: [lab('合成甲', '5')], entries: [row('清單', '值')], details: {} }));
  const labSource = sourceOf(previous, 'laboratory');
  let book = emptyResearchNotebook(previous);
  const first = crypto.randomUUID(), second = crypto.randomUUID();
  book = putResearchNote(book, { id: first, kind: 'question', text: '第一筆', citation: previous.citation(labSource, 0) }, previous);
  book = putResearchNote(book, { id: second, kind: 'question', text: '第二筆', citation: previous.citation(labSource, 1) }, previous);
  const { notebook, report } = await migrateResearchNotebook(book, previous, current, signal());
  assert.deepEqual(report.items.map(item => item.status), ['carried_identical_duplicate', 'source_changed_or_missing']);
  assert.deepEqual(report.items.map(item => [item.previous_identical_occurrences, item.current_identical_occurrences]), [[2, 1], [2, 1]]);
  assert.equal(notebook.notes.length, 1);
  await assert.rejects(migrateResearchNotebook(book, previous, previous, signal()), /同一版本/);
  await assert.rejects(migrateResearchNotebook({ ...book, dataset_sha256: current.manifest.dataset_sha256 }, previous, current, signal()), /引用版本/);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(migrateResearchNotebook(book, previous, current, controller.signal), { name: 'AbortError' });
});

test('research fingerprints ignore only export-local references and keep every other field exact', async () => {
  const a = await open(await dataset({ labs: [], entries: [row('清單', '1.0', 'c'.repeat(48))], details: { ['c'.repeat(48)]: [row('明細', 'x')] } }));
  // The leading row takes the first export-local handle, shifting the next one.
  const b = await open(await dataset({ labs: [], entries: [row('前置', '0', 'f'.repeat(48)), row('清單', '1.0', 'd'.repeat(48))],
    details: { ['f'.repeat(48)]: [row('前置明細', 'y')], ['d'.repeat(48)]: [row('明細', 'x')] } }));
  const c = await open(await dataset({ labs: [], entries: [row('清單', '1.00', 'e'.repeat(48))], details: { ['e'.repeat(48)]: [row('明細', 'x')] } }));
  const [printA] = await a.fingerprints(sourceOf(a, 'list'), signal());
  const printsB = await b.fingerprints(sourceOf(b, 'list'), signal());
  const [printC] = await c.fingerprints(sourceOf(c, 'list'), signal());
  assert.notEqual(a.resolve(a.citation(sourceOf(a, 'list'), 0)).detail_id, b.resolve(b.citation(sourceOf(b, 'list'), 1)).detail_id);
  assert.equal(printA, printsB[1]);
  assert.notEqual(printA, printC, '1.0 and 1.00 are different original strings');
  assert.deepEqual(a.locate(a.citation(sourceOf(a, 'list'), 0)), { source: sourceOf(a, 'list'), occurrence: 0 });
  await assert.rejects(a.fingerprints(999, signal()), /來源不存在/);
});
