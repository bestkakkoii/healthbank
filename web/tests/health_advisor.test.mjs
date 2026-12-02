// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Synthetic data only: question-driven reading plans and their model input.
import assert from 'node:assert/strict';
import test from 'node:test';
import { exportDataset } from '../src/health-dataset.ts';
import { openResearchSnapshot } from '../src/research-snapshot.ts';
import { researchModelRequest } from '../src/research-model.ts';
import { createLocalResearchClient, localResearchAvailable, ResearchContextError } from '../src/research-http.ts';
import { ADVISOR_MAX_EVIDENCE, ADVISOR_MAX_SOURCES, ADVISOR_SYSTEM_PROMPT, advisorCitationPosition, buildAdvisorEvidence,
  createAdvisorAnswerTask, fitAdvisorEvidence, orderAdvisorEvidence, planAdvisorQuestion, selectAdvisorEvidence } from '../src/health_advisor.ts';

// Official catalog ids and labels (internal/nhi provider specs), a subset.
const categories = [
  { id: 'medicine', label: '用藥紀錄', group: '用藥與就醫', range_mode: 'source' },
  { id: 'chronic', label: '慢性病連續處方箋', group: '用藥與就醫', range_mode: 'source' },
  { id: 'western', label: '西醫就醫', group: '用藥與就醫', range_mode: 'source' },
  { id: 'dental', label: '牙醫就醫', group: '用藥與就醫', range_mode: 'source' },
  { id: 'procedure', label: '手術與處置', group: '用藥與就醫', range_mode: 'source' },
  { id: 'hospital', label: '住院紀錄', group: '用藥與就醫', range_mode: 'source' },
  { id: 'recent_visits', label: '近期就醫來源摘要', group: '用藥與就醫', range_mode: 'source' },
  { id: 'recent_medicine', label: '近期用藥摘要', group: '官方近期摘要', range_mode: 'source' },
  { id: 'allergies', label: '過敏紀錄', group: '個人醫療紀錄', range_mode: 'source' },
  { id: 'vaccinations', label: '預防接種', group: '個人醫療紀錄', range_mode: 'source' },
  { id: 'lipids', label: '血脂專區歷史', group: '檢驗與量測', range_mode: 'source' },
];
const lab = (key, name, category, date, result, status = 'within') => ({ id: `${key}-${date}`, item_id: key, configuration_key: key,
  item_name: name, display_name: name, category, exam_date: date, visit_date: date, raw_check_date: date.replaceAll('-', '/'),
  order_code: '', order_name: '', result, unit: 'mg/dL', reference_low: null, reference_high: null, reference_text: '<130',
  institution: '合成院所', source: 'SYNTHETIC', level: null, reference_status: status, interpretation: '', numeric_value: Number(result),
  value_kind: 'number', rule_source: '' });
const years = ['2020-05-01', '2021-05-01', '2022-05-01', '2023-05-01', '2024-05-01'];
const records = [
  ...years.map((date, index) => lab('ldl', 'LDL-C', 'lipids', date, String(160 - index * 10), index < 2 ? 'high' : 'within')),
  ...years.map((date, index) => lab('tg', 'Triglyceride', 'lipids', date, String(200 - index * 5))),
  ...years.map((date, index) => lab('hba1c', 'HbA1c', 'glucose', date, `${6 + index / 10}`, index === 4 ? 'high' : 'within')),
  lab('creatinine', 'Creatinine', 'renal', '2024-05-01', '1.6', 'high'),
];

test('questions select only the places they need, with the words that chose them', () => {
  const lipid = planAdvisorQuestion('我的膽固醇這幾年有變化嗎？', categories, records);
  assert.deepEqual(lipid.laboratoryCategories, ['lipids']);
  assert.deepEqual(lipid.sources, ['lipids'], 'the official lipid page is the place for this question');
  assert.equal(lipid.attention, false);
  assert.deepEqual(lipid.topics.map(topic => [topic.label, topic.kind, topic.matched]), [['血脂', 'laboratory', ['膽固醇']]]);
  // Latin abbreviations match whole tokens: "HbA1c" is not "Hb" (blood) or "A1c" twice.
  const glucose = planAdvisorQuestion('我的ＨｂＡ１ｃ最近怎樣', categories, records);
  assert.deepEqual(glucose.topics.map(topic => topic.id), ['glucose', 'item:HbA1c']);
  const medicine = planAdvisorQuestion('我目前有哪些用藥和過敏紀錄？', categories, records);
  assert.equal(medicine.laboratory, false);
  assert.deepEqual(medicine.sources, ['recent_medicine', 'medicine', 'chronic', 'allergies'], 'only offered sources, in topic priority order');
  const general = planAdvisorQuestion('最近有什麼需要注意的？', categories, records);
  assert.equal(general.attention, true);
  assert.equal(general.laboratory, true);
  assert.deepEqual(general.sources, ['recent_visits', 'recent_medicine', 'allergies'], 'a general question reads the recent summaries, not every source');
  const wide = planAdvisorQuestion('用藥、看診、過敏、疫苗、手術、牙齒和住院都整理一下', categories, records);
  assert.equal(wide.sources.length, ADVISOR_MAX_SOURCES);
  assert.equal(wide.omittedSources, 10 - ADVISOR_MAX_SOURCES, 'sources past the bound are reported, not silently read');
});

test('evidence keeps each item newest first, then its previous and earliest results, within the bound', () => {
  const plan = planAdvisorQuestion('膽固醇和血糖', categories, records);
  const selection = selectAdvisorEvidence(plan, records, {});
  const picked = selection.items.map(item => `${records[item.index].configuration_key}@${records[item.index].exam_date}`);
  assert.deepEqual(picked.slice(0, 3), ['ldl@2024-05-01', 'tg@2024-05-01', 'hba1c@2024-05-01'], 'every item appears before any repeats');
  assert.ok(picked.includes('ldl@2020-05-01') && picked.includes('hba1c@2020-05-01'), 'the earliest result shows the change over time');
  assert.equal(selection.laboratoryMatches, 15);
  assert.equal(new Set(picked).size, picked.length);
  const attention = selectAdvisorEvidence(planAdvisorQuestion('有什麼要注意', categories, records), records, {});
  assert.deepEqual(attention.items.map(item => `${records[item.index].configuration_key}@${records[item.index].exam_date}`),
    ['hba1c@2024-05-01', 'creatinine@2024-05-01'], 'a general question uses items whose latest result is flagged; LDL has returned to range');
  const entries = Array.from({ length: 9 }, (_, index) => ({ title: `合成藥 ${index}`, date: `2024-0${index + 1}-01`, institution: '', source: 'SYNTHETIC', fields: [] }));
  const reports = { medicine: { category: 'medicine', entries, fetched_at: '', complete: false, coverage: '' } };
  const mixed = selectAdvisorEvidence(planAdvisorQuestion('最近的用藥和膽固醇', categories, records), records, reports);
  const sourceItems = mixed.items.filter(item => item.kind === 'entry');
  assert.deepEqual(sourceItems.map(item => entries[item.index].date), ['2024-09-01', '2024-08-01', '2024-07-01', '2024-06-01']);
  assert.ok(mixed.items.length <= ADVISOR_MAX_EVIDENCE);
  // People read the chosen set by item, newest first; priority only decides what fits.
  const ordered = orderAdvisorEvidence(selection.items, records, {});
  assert.deepEqual(ordered.map(item => `${records[item.index].configuration_key}@${records[item.index].exam_date}`).slice(0, 5),
    ['ldl@2024-05-01', 'ldl@2023-05-01', 'ldl@2022-05-01', 'ldl@2020-05-01', 'tg@2024-05-01']);
  assert.deepEqual(new Set(ordered), new Set(selection.items), 'ordering neither drops nor adds records');
});

test('the model input carries verbatim fields and labels only, and answers map back to exact records', async () => {
  const entry = { detail_id: 'a'.repeat(48), title: '合成用藥', date: '2024-03-01', institution: '合成診所', source: 'SYNTHETIC',
    fields: [{ name: '原始小數', value: '0.00000000000000000001', unit: 'mg' }], medicine: { code: 'X', name: '合成藥', quantity: '28', days: '28' } };
  const reports = { medicine: { category: 'medicine', entries: [entry], fetched_at: '2026-10-29T00:00:00Z', complete: false, coverage: '' } };
  const report = { records, fetched_at: '2026-10-29T00:00:00Z', complete: false, warnings: [] };
  const content = await exportDataset(report, { reports, details: {}, states: { medicine: { status: 'ready', detail_errors: {} } }, query: { from: '', to: '' } }, [], categories);
  const snapshot = await openResearchSnapshot(new Blob([content]), new AbortController().signal);
  const plan = planAdvisorQuestion('膽固醇和用藥', categories, records);
  const { items } = selectAdvisorEvidence(plan, records, reports);
  const labels = Object.fromEntries(categories.map(category => [category.id, category.label]));
  const built = buildAdvisorEvidence(snapshot, '膽固醇和用藥', items, records, labels);
  const input = JSON.parse(built.evidence);
  assert.equal(input.schema, 'healthbank.advisor-evidence.v1');
  assert.deepEqual(input.evidence.map(value => value.ref), items.map((_, index) => `E${index + 1}`));
  const medicine = input.evidence.find(value => value.type === '用藥紀錄');
  assert.equal(medicine.fields['原始小數'], '0.00000000000000000001 mg', 'values stay verbatim');
  assert.equal(medicine.fields['給藥日數'], '28');
  const first = input.evidence[0];
  assert.equal(first.fields['檢查日期（原文）'], '2024/05/01');
  assert.deepEqual(first.program, { 日期: '2024-05-01', 參考範圍比較: '在原院參考範圍內' });
  for (const forbidden of ['a'.repeat(48), 'archive_', 'sha256:', 'http']) assert.ok(!built.evidence.includes(forbidden), `model input excludes ${forbidden}`);
  const task = createAdvisorAnswerTask(snapshot, built.evidence, built.citations);
  const request = JSON.parse(researchModelRequest(task, 'healthbank-local'));
  assert.equal(request.messages[0].content, ADVISOR_SYSTEM_PROMPT);
  const answer = task.readAnswer(JSON.stringify({ task_id: task.task_id, claims: [{ text: '合成主張', citations: ['E1', 'E2'] }], unknowns: [] }));
  assert.deepEqual(answer.claims[0].citations.map(citation => advisorCitationPosition(items, citation)), [0, 1]);
  assert.deepEqual(answer.originals[0].original.result, records[items[0].index].result);
  assert.throws(() => buildAdvisorEvidence(snapshot, '問題', items.slice(0, 1), records.slice(0, 0), labels), /檢驗紀錄與研究快照不一致/);
  const full = new TextEncoder().encode(built.evidence).length;
  const fitted = fitAdvisorEvidence(snapshot, '膽固醇和用藥', items, records, labels, full - 1);
  assert.ok(fitted.items.length < items.length && fitted.items.length > 0, 'an oversized input keeps the highest-priority prefix');
  assert.deepEqual(fitted.items, items.slice(0, fitted.items.length));
});

test('a device model that cannot fit the input is reported distinctly, and remote pages never probe for one', async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'location');
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'location', previous); else delete globalThis.location; });
  Object.defineProperty(globalThis, 'location', { configurable: true, writable: true, value: new URL('https://healthbank.example/') });
  const calls = [];
  let code = 'research_context_insufficient';
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(String(url));
    if (options.method === 'POST') return Response.json({ error: { code, message: '合成' } }, { status: 413 });
    return Response.json({ available: true, model: 'healthbank-local', schema: 'healthbank.local-research.v1' });
  });
  const token = 'a'.repeat(64), signal = new AbortController().signal;
  assert.equal(await localResearchAvailable(token, signal), false);
  assert.equal(calls.length, 0, 'a deployed page sends nothing to look for a model');
  globalThis.location = new URL('http://127.0.0.1:8787/');
  assert.equal(await localResearchAvailable(token, signal), true);
  const entry = { title: '合成用藥', date: '2024-03-01', institution: '', source: 'SYNTHETIC', fields: [] };
  const reports = { medicine: { category: 'medicine', entries: [entry], fetched_at: '', complete: false, coverage: '' } };
  const content = await exportDataset({ records: [], fetched_at: '', complete: false, warnings: [] },
    { reports, details: {}, states: { medicine: { status: 'ready', detail_errors: {} } }, query: { from: '', to: '' } }, [], categories);
  const snapshot = await openResearchSnapshot(new Blob([content]), signal);
  const items = [{ kind: 'entry', category: 'medicine', index: 0 }];
  const built = buildAdvisorEvidence(snapshot, '用藥', items, [], { medicine: '用藥紀錄' });
  const session = { token, signal, isCurrent: () => true };
  const client = createLocalResearchClient();
  await assert.rejects(client(createAdvisorAnswerTask(snapshot, built.evidence, built.citations), session, signal), ResearchContextError);
  code = 'research_failed';
  await assert.rejects(client(createAdvisorAnswerTask(snapshot, built.evidence, built.citations), session, signal),
    error => !(error instanceof ResearchContextError) && /HTTP 413/.test(error.message));
});
