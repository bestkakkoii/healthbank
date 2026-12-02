// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import test from 'node:test';
import { AdvisorOperators } from '../src/advisor-operators.ts';
import { civilDay, decimal, exact } from '../src/advisor-exact.ts';
import { dataset, filter, scalar } from './fixtures/advisor.mjs';

const engine = data => new AdvisorOperators(data ?? dataset(), '2024-01-05');
const aggregate = (ops, input, op, extras = {}) => ops.aggregate({ input_id: input.id, group_id: null, op, period_days: null, ...extras });
const value = result => result.value ? `${result.value.numerator}/${result.value.denominator}` : null;
for (const [op, expected] of [['count', '4/1'], ['mean', '130/1'], ['median', '130/1'], ['min', '100/1'], ['max', '160/1'],
  ['first', '160/1'], ['last', '100/1'], ['delta', '-60/1'], ['percent_change', '-75/2'], ['slope', '-15/1']]) {
  test(`synthetic exact ${op} preserves all four occurrences and version provenance`, () => {
    const ops = engine(), selected = ops.filter(filter()), result = aggregate(ops, selected, op);
    assert.equal(result.status, 'ok'); assert.equal(value(result), expected);
    assert.equal(result.sufficiency.n, 4); assert.equal(result.sufficiency.duplicateDays, 1);
    assert.equal(result.sufficiency.gaps.length, 2); assert.equal(result.provenance.recordIds.length, 4);
    assert.deepEqual(result.provenance.version, dataset().version);
  });
}
test('exact decimals never round before comparison, including tiny intervals', () => {
  const data = dataset(); data.records[0].value = scalar('0.100000000000000000001');
  const ops = engine(data), selected = ops.filter(filter({ predicate: { op: 'gt', value: '0.1', unit: 'mg/dL' } }));
  assert.equal(selected.recordIds.length, 4);
  assert.deepEqual(exact(decimal('0.100000000000000000001')), { numerator: '100000000000000000001', denominator: '1000000000000000000000' });
  for (const bad of ['Infinity', 'NaN', '<1', '1e999', '0x10', '1,000', '1.', 0.1]) assert.throws(() => decimal(bad));
});
test('mixed units and missing units refuse; finite spelling aliases do not fold SI prefixes', () => {
  for (const unit of ['mmol/L', 'Mg/dL', null]) {
    const data = dataset(); data.records[0].unit = unit;
    const ops = engine(data); assert.equal(aggregate(ops, ops.filter(filter()), 'mean').status, 'unit_mismatch');
  }
  const data = dataset(); data.records[0].unit = 'mg/dl';
  const ops = engine(data); assert.equal(value(aggregate(ops, ops.filter(filter()), 'mean')), '130/1');
});
test('same-unit different analytes cannot be averaged into one measurement', () => {
  const data = dataset(); data.records[0].concept = 'HDL';
  const ops = engine(data); assert.equal(aggregate(ops, ops.filter(filter({ concept: null })), 'mean').status, 'concept_mismatch');
});
test('explicit comparisons keep two analytes distinct rather than pooling their measurements', () => {
  const data = dataset(); data.records[0].concept = 'HDL';
  const ops = engine(data), ldl = aggregate(ops, ops.filter(filter()), 'mean'), hdl = aggregate(ops, ops.filter(filter({ concept: 'HDL' })), 'mean');
  const compared = ops.compare({ left_id: ldl.id, right_id: hdl.id, mode: 'difference' });
  assert.equal(value(compared), '40/1'); assert.equal(compared.provenance.recordIds.length, 4);
});
test('rates use the explicit inclusive exposure window, never the observed first/last span', () => {
  const ops = engine(), selected = ops.filter(filter({ from_day: -29, to_day: 0 }));
  const rate = aggregate(ops, selected, 'rate', { period_days: 30 });
  assert.equal(value(rate), '4/1'); assert.equal(rate.exposureDays, 30); assert.equal(rate.unit, 'count/30day');
  assert.equal(aggregate(ops, ops.filter(filter()), 'rate', { period_days: 30 }).status, 'insufficient');
});
test('cached Wiki reads are bound to dataset/cache/operator versions and cannot import prose', () => {
  const ops = engine(), result = aggregate(ops, ops.filter(filter()), 'mean');
  assert.throws(() => ops.cachePage('W1', result.id, { ...ops.version(), cache: 'old' }), /stale/);
  ops.cachePage('W1', result.id, ops.version());
  const cached = ops.execute({ name: 'wiki_read', args: { page_id: 'W1' } });
  assert.deepEqual(cached.value, result.value); assert.deepEqual(cached.provenance, result.provenance);
  assert.equal(cached.operatorVersion, 'healthbank.advisor-operators.v1');
  assert.equal(ops.execute({ name: 'wiki_read', args: { page_id: 'W2' } }).status, 'not_acquired');
});
test('native clinical refusals have result ids, typed status and provenance rather than throwing into a model loop', () => {
  const ops = engine(), set = ops.filter(filter());
  const refused = ops.execute({ name: 'aggregate', args: { input_id: set.id, group_id: null, op: 'rate', period_days: 30 } });
  assert.equal(refused.status, 'insufficient'); assert.equal(refused.reason, 'missing_exposure_window');
  assert.ok(refused.id); assert.deepEqual(refused.provenance.version, ops.version());
  const missing = ops.execute({ name: 'before_after', args: { series: filter(), event: filter({ category: 'visit', concept: 'visit', date_role: 'visit' }), take: 1, window_days: 10 } });
  assert.equal(missing.status, 'insufficient'); assert.ok(missing.provenance.recordIds.length);
});
test('unknown/unbounded original reference never becomes within-range; empty references refuse', () => {
  const data = dataset(); data.records.forEach(row => { row.reference = { low: null, high: null, unit: 'mg/dL' }; });
  const ops = engine(data), result = ops.compare({ left_id: ops.filter(filter()).id, right_id: null, mode: 'reference' });
  assert.equal(result.status, 'insufficient'); assert.ok(result.referenceRows.every(row => row.status === 'unknown'));
  const empty = ops.filter(filter({ from_day: 100, to_day: 101 }));
  assert.equal(ops.compare({ left_id: empty.id, right_id: null, mode: 'reference' }).status, 'insufficient');
});
test('reference crossings refuse mixed institutions, duplicate dates and incompatible reference units', () => {
  const ops = engine(); assert.equal(ops.compare({ left_id: ops.filter(filter()).id, right_id: null, mode: 'crossings' }).status, 'ambiguous');
  const data = dataset(); data.records[0].reference.unit = 'mmol/L';
  const mixed = engine(data); assert.equal(mixed.compare({ left_id: mixed.filter(filter()).id, right_id: null, mode: 'crossings' }).status, 'unit_mismatch');
});
test('interval tolerance and source date roles are enforced; finite record/result bounds refuse', () => {
  const ops = engine(), a = ops.filter(filter({ from_day: -4, to_day: -4 })), b = ops.filter(filter({ from_day: 0, to_day: 0 }));
  assert.equal(ops.align({ input_id: a.id, events_id: b.id, mode: 'interval', window_days: 1, take: 1, ties: 'reject' }).status, 'insufficient');
  const bad = dataset(); bad.records[0].dateRole = 'prescribed'; assert.throws(() => engine(bad), /invalid_call/);
  const oversized = dataset(); oversized.records = Array.from({ length: 10_001 }, (_, index) => ({ ...oversized.records[0], id: `EXTRA-${index}` }));
  assert.throws(() => engine(oversized), /invalid_call/);
  const bounded = engine(); for (let i = 0; i < 24; i++) bounded.filter(filter());
  assert.throws(() => bounded.filter(filter()), /budget_exceeded/);
});
test('unknown coverage is not an absent source; acquired empty set count is zero but mean refuses', () => {
  const ops = engine(), missing = ops.filter(filter({ category: 'visit', concept: 'visit', date_role: 'visit' }));
  assert.equal(missing.status, 'ok'); assert.equal(missing.sufficiency.coverage, 'partial');
  assert.equal(value(aggregate(ops, missing, 'count')), '0/1'); assert.equal(aggregate(ops, missing, 'mean').status, 'insufficient');
  const data = dataset(); delete data.coverage.lab;
  const unknown = engine(data).filter(filter()); assert.equal(unknown.status, 'not_acquired');
});

test('empty intermediate groups, comparisons and alignments cannot upgrade partial coverage', () => {
  const ops = engine(), empty = ops.filter(filter({ category: 'visit', concept: 'visit', date_role: 'visit' }));
  assert.equal(ops.group({ input_id: empty.id, by: 'month' }).sufficiency.coverage, 'partial');
  const complete = ops.filter(filter()), zero = aggregate(ops, empty, 'count'), count = aggregate(ops, complete, 'count');
  assert.equal(ops.compare({ left_id: zero.id, right_id: count.id, mode: 'difference' }).sufficiency.coverage, 'partial');
  const alignment = ops.align({ input_id: empty.id, events_id: complete.id, mode: 'nearest', window_days: 10, take: 1, ties: 'reject' });
  assert.equal(alignment.status, 'insufficient'); assert.equal(alignment.sufficiency.coverage, 'partial');
});

test('unit-filter refusal preserves the offending original occurrence and version', () => {
  const ops = engine(), refused = ops.execute({ name: 'filter', args: filter({ predicate: { op: 'gt', value: '100', unit: 'mmol/L' } }) });
  assert.equal(refused.status, 'unit_mismatch'); assert.equal(refused.value, null);
  assert.deepEqual(refused.provenance.recordIds, [dataset().records[0].id]);
  assert.deepEqual(refused.provenance.version, ops.version());
  assert.equal(ops.sources(refused.provenance.recordIds).length, 1);
});

test('record-set tools reject scalars and intervals instead of silently recomputing source records', () => {
  const ops = engine(), selected = ops.filter(filter()), mean = aggregate(ops, selected, 'mean');
  assert.throws(() => aggregate(ops, mean, 'count'), /invalid_call/);
  assert.throws(() => ops.group({ input_id: mean.id, by: 'month' }), /invalid_call/);
  assert.throws(() => ops.compare({ left_id: mean.id, right_id: null, mode: 'reference' }), /invalid_call/);
  const a = ops.filter(filter({ from_day: -4, to_day: -4 })), b = ops.filter(filter({ from_day: 0, to_day: 0 }));
  const interval = ops.align({ input_id: a.id, events_id: b.id, mode: 'interval', window_days: 10, take: 1, ties: 'reject' });
  assert.throws(() => aggregate(ops, interval, 'count'), /invalid_call/);
  assert.throws(() => ops.align({ input_id: mean.id, events_id: a.id, mode: 'nearest', window_days: 10, take: 1, ties: 'all' }), /invalid_call/);
});

test('multiple alignment pairs never manufacture additional source occurrences', () => {
  const data = dataset(), event = data.records.at(-1);
  data.records.push({ ...event, id: 'LOCAL-EVENT-OCCURRENCE-2', date: '2024-01-04' });
  const ops = engine(data), selected = ops.filter(filter({ from_day: -4, to_day: -4 }));
  const events = ops.filter(filter({ category: 'prescription', concept: 'statin', date_role: 'prescribed' }));
  const aligned = ops.align({ input_id: selected.id, events_id: events.id, mode: 'before', window_days: 10, take: 1, ties: 'all' });
  assert.equal(aligned.pairs.length, 2); assert.equal(aligned.recordIds.length, 1);
  assert.equal(value(aggregate(ops, aligned, 'count')), '1/1');
  assert.equal(aligned.provenance.recordIds.length, 3);
});
test('bounded filtering preserves unknown-date uncertainty and rejects guessed predicates', () => {
  const data = dataset(); data.records[0].date = null;
  const ops = engine(data), result = ops.filter(filter({ from_day: -5 }));
  assert.equal(result.status, 'ambiguous'); assert.equal(result.recordIds.length, 3);
  assert.throws(() => ops.filter(filter({ from_day: 2, to_day: -2 })), /invalid_call/);
  assert.throws(() => ops.filter(filter({ institution: 'unknown' })), /invalid_call/);
  assert.throws(() => ops.filter(filter({ predicate: { op: 'gt', value: '100', unit: 'mmol/L' } })), /unit_mismatch/);
});
test('interval observations are preserved, never chart points or fabricated aggregate numbers', () => {
  const data = dataset(); data.records[0].value = { low: null, high: { value: '130', inclusive: false } };
  const ops = engine(data), selected = ops.filter(filter());
  assert.equal(aggregate(ops, selected, 'mean').status, 'insufficient');
  const compared = ops.compare({ left_id: selected.id, right_id: null, mode: 'reference' });
  assert.equal(compared.referenceRows[0].status, 'within');
  assert.equal(compared.referenceRows[3].status, 'high', 'use original institution range 90 rather than another institution range 130');
});
test('incompatible institutional reference unit refuses instead of applying a generic range', () => {
  const data = dataset(); data.records[0].reference.unit = 'mmol/L';
  const ops = engine(data); assert.equal(ops.compare({ left_id: ops.filter(filter()).id, right_id: null, mode: 'reference' }).status, 'unit_mismatch');
});
test('same-day endpoint duplicates are ambiguous for first/last/delta; mean still counts both', () => {
  const data = dataset(); data.records[0].date = '2024-01-03';
  const ops = engine(data), selected = ops.filter(filter());
  assert.equal(aggregate(ops, selected, 'first').status, 'ambiguous');
  assert.equal(aggregate(ops, selected, 'delta').status, 'ambiguous');
  assert.equal(aggregate(ops, selected, 'last').status, 'ok');
});
test('zero denominator and same-day slopes refuse', () => {
  const data = dataset(); data.records[0].value = scalar(0);
  const ops = engine(data); assert.equal(aggregate(ops, ops.filter(filter()), 'percent_change').status, 'insufficient');
  const same = dataset(); same.records.forEach(row => { row.date = '2024-01-03'; });
  const sameOps = engine(same); assert.equal(aggregate(sameOps, sameOps.filter(filter()), 'slope').status, 'insufficient');
});
test('group preserves local calendar labels, every occurrence and an unknown-date group', () => {
  const data = dataset(); data.records[0].date = null;
  const ops = engine(data), grouped = ops.group({ input_id: ops.filter(filter()).id, by: 'month' });
  assert.deepEqual(grouped.groups.map(group => group.label), ['日期未知', '2024-01']);
  assert.equal(grouped.groups.reduce((n, group) => n + group.recordIds.length, 0), 4);
  assert.equal(value(aggregate(ops, grouped, 'mean', { group_id: 'G2' })), '120/1');
  assert.throws(() => aggregate(ops, grouped, 'mean'), /invalid_call/);
});
test('before/after excludes same-day unknown ordering, macro equals generic primitives', () => {
  const ops = engine(), series = ops.filter(filter()), events = ops.filter(filter({ category: 'prescription', concept: 'statin', date_role: 'prescribed' }));
  const before = ops.align({ input_id: series.id, events_id: events.id, mode: 'before', take: 1, window_days: 10, ties: 'reject' });
  const after = ops.align({ input_id: series.id, events_id: events.id, mode: 'after', take: 1, window_days: 10, ties: 'reject' });
  assert.deepEqual(before.pairs.map(pair => pair.days), [-2]); assert.deepEqual(after.pairs.map(pair => pair.days), [2]);
  const a = aggregate(ops, before, 'mean'), b = aggregate(ops, after, 'mean');
  const comparison = ops.compare({ left_id: a.id, right_id: b.id, mode: 'difference' });
  const macro = ops.execute({ name: 'before_after', args: { series: filter(), event: filter({ category: 'prescription', concept: 'statin', date_role: 'prescribed' }), take: 1, window_days: 10 } });
  assert.equal(value(comparison), '-60/1'); assert.deepEqual(macro.value, comparison.value);
  assert.deepEqual(macro.provenance.recordIds, comparison.provenance.recordIds);
});
test('nearest ties require an explicit all/reject policy and preserve duplicates', () => {
  const ops = engine(), series = ops.filter(filter()), events = ops.filter(filter({ category: 'prescription', concept: 'statin', date_role: 'prescribed' }));
  const args = { input_id: series.id, events_id: events.id, mode: 'nearest', window_days: 10, take: 1 };
  assert.equal(ops.align({ ...args, ties: 'reject' }).status, 'ambiguous');
  assert.equal(ops.align({ ...args, ties: 'all' }).pairs.length, 2);
});
test('civil intervals use exact day maths through leap day; invalid dates never normalise silently', () => {
  assert.equal(civilDay('2024-03-01') - civilDay('2024-02-28'), 2);
  assert.equal(civilDay('2024-03-11') - civilDay('2024-03-10'), 1);
  assert.throws(() => civilDay('2023-02-29')); assert.throws(() => civilDay('2024-13-01'));
  const ops = engine(), a = ops.filter(filter({ from_day: -4, to_day: -4 })), b = ops.filter(filter({ from_day: 0, to_day: 0 }));
  assert.equal(value(ops.align({ input_id: a.id, events_id: b.id, mode: 'interval', window_days: 10, take: 1, ties: 'reject' })), '4/1');
});
test('mutating input snapshots or returned results cannot rewrite registry values or provenance', () => {
  const data = dataset(), ops = engine(data); data.records[0].value = scalar(999);
  const selected = ops.filter(filter()); selected.recordIds.length = 0; selected.provenance.version.dataset = 'forged';
  const read = ops.get(selected.id); assert.equal(read.recordIds.length, 4);
  assert.equal(value(aggregate(ops, read, 'mean')), '130/1'); assert.equal(read.provenance.version.dataset, 'LOCAL-DATASET-VERSION-1');
});
