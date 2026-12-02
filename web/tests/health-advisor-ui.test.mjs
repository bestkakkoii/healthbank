// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Synthetic data only: display rules of the 健康問答 report that protect
// clinical meaning (exact values, intervals, civil dates, outcome labels).
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addDays, attestationStatus, describeStep, formatDayWindow, formatExact, formatMeasurement, measurementPoint, outputSummary, reportOutcome,
  sufficiencyFacts, unitLabel,
} from '../src/advisor-ui/model.ts';

const exact = (numerator, denominator = '1') => ({ numerator, denominator });

test('exact values print exactly or are visibly marked as rounded', () => {
  assert.deepEqual(formatExact(exact('1', '8')), { text: '0.125', exact: true, fraction: '1/8' });
  assert.deepEqual(formatExact(exact('-61', '2')), { text: '-30.5', exact: true, fraction: '-61/2' });
  assert.equal(formatExact(exact('12345678')).text, '12,345,678');
  assert.deepEqual(formatExact(exact('926', '7')), { text: '≈ 132.286', exact: false, fraction: '926/7' });
  assert.equal(formatExact(exact('2', '3')).text, '≈ 0.667');
  assert.equal(formatExact(exact('-2', '3')).text, '≈ -0.667');
  // A value that rounds to zero never shows a sign; a negative denominator is normalised.
  assert.equal(formatExact(exact('-1', '3000')).text, '≈ 0');
  assert.deepEqual(formatExact(exact('3', '-4')), { text: '-0.75', exact: true, fraction: '-3/4' });
  // Terminating but longer than the display limit is still marked as rounded.
  const tiny = formatExact(exact('1', String(2 ** 20)));
  assert.equal(tiny.exact, false);
  assert.equal(tiny.text, '≈ 0');
  assert.deepEqual(formatExact(exact('1', String(2 ** 20)), 3, 20), { text: '0.00000095367431640625', exact: true, fraction: '1/1048576' });
  assert.throws(() => formatExact(exact('1', '0')), /zero_denominator/);
});

test('intervals stay intervals and never become chart points', () => {
  const bound = (value, inclusive = true) => ({ value, inclusive });
  assert.equal(formatMeasurement({ low: bound('5.6'), high: bound('5.6') }), '5.6');
  assert.equal(measurementPoint({ low: bound('5.6'), high: bound('5.6') }), 5.6);
  assert.equal(formatMeasurement({ low: null, high: bound('5', false) }), '< 5');
  assert.equal(measurementPoint({ low: null, high: bound('5', false) }), null);
  assert.equal(formatMeasurement({ low: bound('3'), high: bound('5') }), '3–5');
  assert.equal(measurementPoint({ low: bound('3'), high: bound('5') }), null);
  assert.equal(measurementPoint({ low: bound('7', false), high: bound('7', false) }), null);
  assert.equal(formatMeasurement(null), '無數值');
});

test('relative day windows map to civil dates independent of timezone', () => {
  assert.equal(addDays('2024-03-01', -1), '2024-02-29');
  assert.equal(addDays('2026-11-30', -364), '2025-12-01');
  assert.equal(formatDayWindow('2026-11-30', -364, 0), '2025/12/01 至 2026/11/30（共 365 日）');
  assert.equal(formatDayWindow('2026-11-30', null, null), '全部已取得期間');
  assert.equal(formatDayWindow('2026-11-30', -30, null), '2026/10/31 起');
  assert.throws(() => addDays('2026/11/30', 1), /invalid_date/);
});

test('program units read as Chinese without changing their meaning', () => {
  assert.equal(unitLabel('count'), '筆');
  assert.equal(unitLabel('count/30day'), '次／30 日');
  assert.equal(unitLabel('mg/dL/day'), 'mg/dL／日');
  assert.equal(unitLabel('mmol/L'), 'mmol/L');
  assert.equal(unitLabel(null), '');
});

const version = { dataset: 'D', cache: 'C', epoch: 1 };
const sufficiency = { n: 3, validN: 2, missingDates: 0, missingValues: 1, duplicateDays: 0, gaps: [{ from: '2026-01-01', to: '2026-03-01', days: 59 }], coverage: 'partial' };
const result = (overrides = {}) => ({ id: 'R1', kind: 'statistic', op: 'mean', operatorVersion: 'v', status: 'ok', reason: null,
  provenance: { recordIds: [], version }, unit: 'mg/dL', sufficiency, value: exact('10'), exposureDays: null, recordIds: [], groups: [], pairs: [],
  referenceRows: [], ...overrides });
const report = (overrides = {}) => ({ schema: 'healthbank.advisor-report.v1', version,
  interpretation: { conceptIds: [], categories: [], dateRoles: [], fromDay: null, toDay: null }, steps: [], results: [result()], sufficiency: [sufficiency],
  refusal: null, sources: [], layout: 'summary', complete: true, rounds: 1, ...overrides });

test('report outcome comes from program fields: a partial answer is never shown as complete', () => {
  assert.equal(reportOutcome(report()), 'complete');
  assert.equal(reportOutcome(report({ complete: false })), 'partial');
  assert.equal(reportOutcome(report({ complete: false, refusal: { status: 'budget_exceeded', label: '超過執行上限' } })), 'partial');
  assert.equal(reportOutcome(report({ results: [], complete: false, refusal: { status: 'insufficient', label: '資料不足' } })), 'refused');
});

test('sufficiency facts flag every gap, missing value and unusable record', () => {
  const facts = sufficiencyFacts(sufficiency);
  assert.deepEqual(facts.map(fact => [fact.label, fact.value, fact.attention]), [
    ['符合條件', '3 筆', false], ['可計算', '2 筆', true], ['缺數值', '1 筆', true], ['時間缺口', '1 段，最長 59 日', true],
  ]);
});

test('steps and receipts use fixed templates with catalog labels and validated arguments only', () => {
  const stepOf = id => (id === 'R1' ? '第 1 步結果' : '先前結果');
  const filter = { category: 'lab', concept: 'LDL', date_role: 'collection', from_day: -364, to_day: 0, institution: null, drug_class: null,
    predicate: { op: 'gte', value: '130', unit: 'mg/dL' } };
  assert.equal(describeStep('filter', filter, { LDL: 'LDL 膽固醇' }, '2026-11-30', stepOf),
    '檢驗・LDL 膽固醇・依採檢日・2025/12/01 至 2026/11/30（共 365 日）・數值 ≥ 130 mg/dL');
  assert.equal(describeStep('aggregate', { input_id: 'R1', group_id: null, op: 'slope', period_days: null }, {}, '2026-11-30', stepOf), '趨勢斜率，取用第 1 步結果');
  assert.equal(describeStep('finish', { result_ids: ['R2', 'R3'], layout_enum: 'series', status: 'ok' }, {}, '2026-11-30', stepOf), '採用 2 個結果，以「趨勢」呈現');
  assert.equal(outputSummary(result({ value: exact('926', '7') })), '≈ 132.286 mg/dL');
  assert.equal(outputSummary(result({ kind: 'comparison', op: 'reference', value: null, unit: null,
    referenceRows: [{ recordId: 'a', status: 'high' }, { recordId: 'b', status: 'within' }, { recordId: 'c', status: 'unknown' }] })), '1／3 筆超出範圍');
  assert.equal(outputSummary(result({ status: 'unit_mismatch' })), '單位不相容');
});

test('account-settings confirmation gates questions until confirmed for the connected key', () => {
  assert.deepEqual(attestationStatus(null, 'key-1'), { kind: 'needed', reason: 'first' });
  const record = { keyId: 'key-1', confirmedAt: '今天 10:45', withdrawn: false };
  assert.deepEqual(attestationStatus(record, 'key-1'), { kind: 'confirmed', confirmedAt: '今天 10:45' });
  assert.deepEqual(attestationStatus(record, 'key-2'), { kind: 'needed', reason: 'new_key' });
  // A withdrawal wins even for the same key.
  assert.deepEqual(attestationStatus({ ...record, withdrawn: true }, 'key-1'), { kind: 'needed', reason: 'withdrawn' });
});
