// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyResearchNotebook, putResearchNote, deleteResearchNote, readResearchNotebook, writeResearchNotebook } from '../src/research-notebook.ts';
import { createHash } from 'node:crypto';
import { exportDataset, MAX_DATASET_BYTES } from '../src/health-dataset.ts';
import { openResearchSnapshot } from '../src/research-snapshot.ts';
import { buildResearchEvidence, MAX_RESEARCH_EVIDENCE_BYTES } from '../src/research-evidence.ts';
import { createResearchAnswerTask, MAX_RESEARCH_ANSWER_BYTES } from '../src/research-answer.ts';
import { createResearchModelRunner, readResearchModelResponse, researchModelRequest, RESEARCH_DEADLINE_MS, RESEARCH_SYSTEM_PROMPT } from '../src/research-model.ts';
import { readFile } from 'node:fs/promises';
import { createOwnedLlamaAdapter } from '../src/research-llama.ts';
import { readLocalResearchResult, MAX_LOCAL_RESEARCH_RESULT_BYTES } from '../src/research-result.ts';
import { createLocalResearchClient } from '../src/research-http.ts';

function mockResearchLocation(t, href) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { configurable: true, writable: true, value: new URL(href) });
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'location', previous); else delete globalThis.location; });
}
function syntheticHTTPResearch(body) {
  const input = JSON.parse(body), properties = input.response_format.json_schema.schema.properties;
  return { schema: 'healthbank.local-research.v1', status: 'unverified', model: 'healthbank-local',
    binary_sha256: 'a'.repeat(64), model_sha256: 'b'.repeat(64), threads: 2, runtime_id: 'c'.repeat(64),
    request_sha256: createHash('sha256').update(body).digest('hex'), prompt_tokens: 511, context_tokens: 2048, output_tokens: 1024,
    response: { model: 'healthbank-local', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant',
      content: JSON.stringify({ task_id: properties.task_id.const, claims: [{ text: '合成待查核主張', citations: [properties.claims.items.properties.citations.items.enum[0]] }], unknowns: [] }) } }] } };
}

test('direct research rejects remote origins and unavailable capabilities before transmitting evidence', async t => {
  mockResearchLocation(t, 'https://healthbank.example/');
  const snapshot = await openResearchSnapshot(new Blob([await fixture()]), new AbortController().signal);
  const citation = snapshot.citation(snapshot.manifest.sources.findIndex(value => value.kind === 'list'), 0);
  const makeTask = () => createResearchAnswerTask(snapshot, '合成問題', [citation]);
  const session = { token: 'a'.repeat(64), signal: new AbortController().signal, isCurrent: () => true };
  const client = createLocalResearchClient(), calls = [];
  let enabled = false, oversized = false;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    assert.equal(options.redirect, 'error'); assert.equal(options.cache, 'no-store');
    assert.equal(options.credentials, 'same-origin'); assert.equal(new Headers(options.headers).get('X-CSRF-Token'), session.token);
    if (options.method === 'DELETE') return Response.json({ cancellation_requested: true });
    if (options.method === 'POST') return oversized ? new Response(new Uint8Array(MAX_LOCAL_RESEARCH_RESULT_BYTES + 1)) : Response.json(syntheticHTTPResearch(options.body));
    assert.equal(options.body, undefined);
    return Response.json({ available: enabled, model: 'healthbank-local', schema: 'healthbank.local-research.v1' });
  });
  await assert.rejects(client(makeTask(), session, new AbortController().signal), /不是本機來源/);
  assert.equal(calls.length, 0);
  globalThis.location = new URL('http://127.0.0.1:8787/');
  await assert.rejects(client(makeTask(), session, new AbortController().signal), /未傳送研究原文/);
  assert.equal(calls.length, 1); assert.equal(calls[0].options.method, undefined);
  enabled = true;
  const task = makeTask(), result = await client(task, session, new AbortController().signal);
  assert.equal(result.answer.status, 'unverified'); assert.deepEqual(result.answer.originals[0].original, snapshot.resolve(citation));
  await assert.rejects(client(task, session, new AbortController().signal), /任務已使用/);
  oversized = true;
  await assert.rejects(client(makeTask(), session, new AbortController().signal), /超過容量/);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.filter(call => call.options.method === 'POST').length, 2);
  assert.equal(calls.filter(call => call.options.method === 'DELETE').length, 1);
});

test('direct research cancellation pins old credentials and retains admission until an uncooperative fetch settles', async t => {
  mockResearchLocation(t, 'http://localhost:8787/');
  const snapshot = await openResearchSnapshot(new Blob([await fixture()]), new AbortController().signal);
  const citation = snapshot.citation(snapshot.manifest.sources.findIndex(value => value.kind === 'list'), 0);
  const makeTask = () => createResearchAnswerTask(snapshot, '合成問題', [citation]);
  const identity = new AbortController(), client = createLocalResearchClient();
  const session = { token: 'a'.repeat(64), signal: identity.signal, isCurrent: () => !identity.signal.aborted };
  let release, entered, first = true;
  const started = new Promise(resolve => { entered = resolve; }), cancelledTokens = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    if (options.method === 'DELETE') { cancelledTokens.push(new Headers(options.headers).get('X-CSRF-Token')); return Response.json({ cancellation_requested: true }); }
    if (options.method !== 'POST') return Response.json({ available: true, model: 'healthbank-local', schema: 'healthbank.local-research.v1' });
    if (first) { first = false; entered(); return new Promise(resolve => { release = () => resolve(Response.json(syntheticHTTPResearch(options.body))); }); }
    return Response.json(syntheticHTTPResearch(options.body));
  });
  const task = makeTask(), pending = client(task, session, new AbortController().signal);
  await started;
  const rejected = assert.rejects(pending, { name: 'AbortError' });
  identity.abort(); session.token = 'b'.repeat(64);
  await rejected;
  const next = { token: 'b'.repeat(64), signal: new AbortController().signal, isCurrent: () => true };
  await assert.rejects(client(makeTask(), next, new AbortController().signal), /尚未結束/);
  assert.deepEqual(cancelledTokens, ['a'.repeat(64)]);
  release(); await new Promise(resolve => setImmediate(resolve));
  assert.equal((await client(makeTask(), next, new AbortController().signal)).answer.status, 'unverified');
});

test('local research receipts bind exact requests and preserve original evidence without trusting imported provenance', async () => {
  const snapshot = await openResearchSnapshot(new Blob([await fixture()]), new AbortController().signal);
  const reference = snapshot.citation(snapshot.manifest.sources.findIndex(value => value.kind === 'list'), 0);
  const task = createResearchAnswerTask(snapshot, '合成問題', [reference]);
  const original = snapshot.resolve(reference);
  const value = { schema: 'healthbank.local-research.v1', status: 'unverified', model: 'healthbank-local',
    binary_sha256: 'a'.repeat(64), model_sha256: 'b'.repeat(64), threads: 2, runtime_id: 'c'.repeat(64),
    request_sha256: createHash('sha256').update(researchModelRequest(task, 'healthbank-local')).digest('hex'),
    prompt_tokens: 511, context_tokens: 2048, output_tokens: 1024,
    response: { model: 'healthbank-local', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant',
      content: JSON.stringify({ task_id: task.task_id, claims: [{ text: '合成錯誤解釋，不是原文', citations: ['E1'] }], unknowns: [] }) } }] } };
  const bytes = value => new TextEncoder().encode(JSON.stringify(value));
  const result = await readLocalResearchResult(task, bytes(value));
  assert.equal(result.answer.status, 'unverified');
  assert.deepEqual(result.answer.originals[0].original, original);
  assert.equal(result.execution.model_sha256, value.model_sha256);
  for (const changed of [{ status: 'verified' }, { schema: 'unknown' }, { runtime_id: '' }, { binary_sha256: 'invalid' },
    { model_sha256: 'B'.repeat(64) }, { request_sha256: '0'.repeat(64) }, { threads: 9 }, { prompt_tokens: 1024 },
    { output_tokens: 512 }, { context_tokens: 32769 }, { extra: true }]) {
    await assert.rejects(readLocalResearchResult(task, bytes({ ...value, ...changed })));
  }
  await assert.rejects(readLocalResearchResult(createResearchAnswerTask(snapshot, '另一個問題', [reference]), bytes(value)));
  await assert.rejects(readLocalResearchResult(task, new Uint8Array(MAX_LOCAL_RESEARCH_RESULT_BYTES + 1)));
  await assert.rejects(readLocalResearchResult(task, new Uint8Array([0xff])));
  await assert.rejects(readLocalResearchResult(task, new TextEncoder().encode(JSON.stringify(value).replace('"schema":', '"schema":"duplicate","schema":'))));
  const pending = readLocalResearchResult(task, bytes(value));
  task.cancel(); await assert.rejects(pending);
});

test('owned llama adapter counts formatted prompts and rejects changed process or context before inference', async () => {
  const signal = new AbortController().signal;
  const input = JSON.stringify({ model: 'synthetic', max_tokens: 1024, messages: [{ role: 'user', content: '合成資料' }] });
  let live = true, capacity = 2048, inference = 0;
  const paths = [];
  const adapter = createOwnedLlamaAdapter('synthetic', 'runtime-one', () => { if (!live) throw new Error('retired'); }, async (path, body) => {
    paths.push(path);
    if (path === '/slots') return JSON.stringify([{ n_ctx: capacity, is_processing: false }]);
    if (path === '/apply-template') { assert.equal(body, input); return JSON.stringify({ prompt: 'FORMATTED SYNTHETIC PROMPT' }); }
    if (path === '/tokenize') {
      assert.deepEqual(JSON.parse(body), { content: 'FORMATTED SYNTHETIC PROMPT', add_special: true, parse_special: true });
      return JSON.stringify({ tokens: [1, 2, 3] });
    }
    inference++; return 'synthetic-response';
  });
  const context = await adapter.inspectContext(input, signal);
  assert.equal(context.prompt_tokens, 3);
  assert.equal(context.request_sha256, createHash('sha256').update(input).digest('hex'));
  assert.deepEqual(paths, ['/slots', '/apply-template', '/tokenize']);
  assert.equal(await adapter.transport(input, signal, context), 'synthetic-response');
  capacity = 1024;
  await assert.rejects(adapter.transport(input, signal, context), /容量已變更/);
  capacity = 2048;
  await assert.rejects(adapter.transport(input + ' ', signal, context), /輸入已變更/);
  live = false;
  await assert.rejects(adapter.transport(input, signal, context), /retired/);
  assert.equal(inference, 1);
});

function syntheticContext(request) {
  return Promise.resolve({ model: JSON.parse(request).model, request_sha256: createHash('sha256').update(request).digest('hex'),
    runtime_id: 'synthetic-runtime', prompt_tokens: 100, context_tokens: 2048, output_tokens: 1024 });
}

test('model deadline cancels transport and rejects late completion', async context => {
  const snapshot = await openResearchSnapshot(new Blob([await fixture()]), new AbortController().signal);
  const source = snapshot.manifest.sources.findIndex(value => value.kind === 'list');
  const task = createResearchAnswerTask(snapshot, '合成問題', [snapshot.citation(source, 0)]);
  let release, transportSignal, started;
  const entered = new Promise(resolve => { started = resolve; });
  const run = createResearchModelRunner((_request, signal) => { transportSignal = signal; started(); return new Promise(resolve => { release = resolve; }); }, syntheticContext);
  context.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const pending = run(task, 'synthetic', new AbortController().signal);
    await entered;
    const rejected = assert.rejects(pending, { name: 'TimeoutError' });
    context.mock.timers.tick(RESEARCH_DEADLINE_MS - 1);
    assert.equal(transportSignal.aborted, false, 'A run within the device deadline is not cut short.');
    context.mock.timers.tick(1);
    await rejected;
    assert.equal(transportSignal.aborted, true);
    assert.equal(task.signal.aborted, true);
    release('{}');
    await Promise.resolve();
  } finally { context.mock.timers.reset(); }
});

test('model execution rejects partial/tool output and keeps its slot until cancelled transport actually settles', async () => {
  const snapshot = await openResearchSnapshot(new Blob([await fixture()]), new AbortController().signal);
  const source = snapshot.manifest.sources.findIndex(value => value.kind === 'list'), reference = snapshot.citation(source, 0);
  const makeTask = () => createResearchAnswerTask(snapshot, '合成問題', [reference]);
  const task = makeTask(), signal = new AbortController().signal;
  const content = JSON.stringify({ task_id: task.task_id, claims: [{ text: '待查核解釋', citations: ['E1'] }], unknowns: [] });
  const response = { model: 'synthetic', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }] };
  assert.equal(readResearchModelResponse(task, 'synthetic', JSON.stringify(response)).status, 'unverified');
  for (const finish_reason of ['length', 'tool_calls', 'content_filter', null]) {
    assert.throws(() => readResearchModelResponse(task, 'synthetic', JSON.stringify({ ...response, choices: [{ ...response.choices[0], finish_reason }] })));
  }
  assert.throws(() => readResearchModelResponse(task, 'other', JSON.stringify(response)));
  assert.throws(() => readResearchModelResponse(task, 'synthetic', JSON.stringify({ ...response, choices: [{ ...response.choices[0], message: { ...response.choices[0].message, tool_calls: [] } }] })));
  const request = JSON.parse(researchModelRequest(task, 'synthetic'));
  assert.equal(request.stream, false);
  assert.equal(request.response_format.json_schema.schema.properties.task_id.const, task.task_id);
  assert.equal(request.response_format.json_schema.schema.properties.claims.items.properties.citations.maxItems, 1);
  let release, receivedSignal, calls = 0, started;
  const entered = new Promise(resolve => { started = resolve; });
  const run = createResearchModelRunner((_request, abortSignal) => { calls++; receivedSignal = abortSignal; started(); return new Promise(resolve => { release = resolve; }); }, syntheticContext);
  const pending = run(task, 'synthetic', signal);
  await entered;
  await assert.rejects(run(makeTask(), 'synthetic', signal), /尚未結束/);
  task.cancel();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(receivedSignal.aborted, true);
  await assert.rejects(run(makeTask(), 'synthetic', signal), /尚未結束/);
  release(JSON.stringify(response));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(calls, 1);
  const successTask = makeTask();
  const successRun = createResearchModelRunner(async () => JSON.stringify({ ...response, choices: [{ ...response.choices[0], message: {
    role: 'assistant', content: JSON.stringify({ task_id: successTask.task_id, claims: [], unknowns: ['資料不足'] }),
  } }] }), syntheticContext);
  assert.equal((await successRun(successTask, 'synthetic', signal)).status, 'unverified');
  await assert.rejects(successRun(successTask, 'synthetic', signal), /已執行/);
});

test('the quality-harness request carries the shipped research system prompt', async () => {
  // Quality evidence is only valid for the prompt users actually run.
  const fixture = JSON.parse(await readFile(new URL('../../internal/localai/testdata/synthetic-request.json', import.meta.url), 'utf8'));
  assert.equal(fixture.messages[0].role, 'system');
  assert.equal(fixture.messages[0].content, RESEARCH_SYSTEM_PROMPT);
});

test('model preflight rejects wrong request, unknown capacity and overflow before inference', async () => {
  const snapshot = await openResearchSnapshot(new Blob([await fixture()]), new AbortController().signal);
  const source = snapshot.manifest.sources.findIndex(value => value.kind === 'list');
  for (const override of [{ request_sha256: '0'.repeat(64) }, { model: 'other' }, { runtime_id: '' },
    { prompt_tokens: NaN }, { context_tokens: 0 }, { output_tokens: 1 }, { prompt_tokens: 1024 }, { prompt_tokens: 3000 }]) {
    const task = createResearchAnswerTask(snapshot, '合成問題', [snapshot.citation(source, 0)]);
    let calls = 0;
    const run = createResearchModelRunner(async () => { calls++; return '{}'; }, async request => ({ ...await syntheticContext(request), ...override }));
    await assert.rejects(run(task, 'synthetic', new AbortController().signal), /容量/);
    assert.equal(calls, 0);
    assert.equal(task.signal.aborted, true);
  }
});

test('model claims stay unverified and cannot replace originals or cite outside their immutable task', async () => {
  const snapshot = await openResearchSnapshot(new Blob([await fixture()]), new AbortController().signal);
  const source = snapshot.manifest.sources.findIndex(value => value.kind === 'list');
  const first = snapshot.citation(source, 0), second = snapshot.citation(source, 1);
  const multiple = createResearchAnswerTask(snapshot, '合成多來源問題', [first, second]);
  const format = JSON.parse(researchModelRequest(multiple, 'synthetic')).response_format.json_schema.schema.properties.claims.items.properties.citations;
  assert.equal(format.maxItems, 2);
  assert.equal(format.uniqueItems, true);
  assert.deepEqual(format.items.enum, ['E1', 'E2']);
  const selected = [first], task = createResearchAnswerTask(snapshot, '合成問題', selected);
  selected.push(second);
  const reply = { task_id: task.task_id, claims: [{ text: '合成模型錯誤解釋：數值是 999', citations: ['E1'] }], unknowns: ['病史完整性未知'] };
  const accepted = task.readAnswer(JSON.stringify(reply));
  assert.equal(accepted.status, 'unverified');
  assert.deepEqual(accepted.claims[0].citations, [first], 'Labels map back to the exact selected citation.');
  assert.equal(accepted.originals[0].original.fields[0].value, '0.00000000000000000001');
  accepted.originals[0].original.fields[0].value = 'mutated';
  assert.equal(task.readAnswer(JSON.stringify(reply)).originals[0].original.fields[0].value, '0.00000000000000000001');
  const other = createResearchAnswerTask(snapshot, '不同問題', [first]);
  assert.throws(() => other.readAnswer(JSON.stringify(reply)), /未採用/);
  for (const claims of [
    [{ text: '非本次來源', citations: ['E2'] }], [{ text: '重複引用', citations: ['E1', 'E1'] }],
    [{ text: '無來源', citations: [] }], [{ text: '替換原文', citations: ['E1'], original: { result: '999' } }],
    [{ text: '複製完整引用而非代號', citations: [first] }],
  ]) assert.throws(() => task.readAnswer(JSON.stringify({ ...reply, claims })), /未採用/);
  assert.throws(() => task.readAnswer(JSON.stringify({ ...reply, status: 'verified' })), /未採用/);
  assert.throws(() => task.readAnswer(JSON.stringify(reply).replace('"claims":', '"claims":[],"claims":')));
  assert.throws(() => task.readAnswer('```json\n' + JSON.stringify(reply) + '\n```'));
  assert.throws(() => task.readAnswer(' '.repeat(MAX_RESEARCH_ANSWER_BYTES + 1)));
  assert.throws(() => task.readAnswer(JSON.stringify({ ...reply, unknowns: ['\ud800'] })));
  assert.throws(() => task.readAnswer(JSON.stringify({ ...reply, claims: [], unknowns: [] })));
  const uncertain = task.readAnswer(JSON.stringify({ ...reply, claims: [], unknowns: ['沒有足夠證據'] }));
  assert.deepEqual(uncertain.originals, []);
  assert.deepEqual(uncertain.claims, []);
  task.cancel(); task.cancel();
  assert.throws(() => task.readAnswer(JSON.stringify(reply)), /已取消/);
});

test('research evidence preserves selected occurrences and rejects unsupported or oversized input without truncation', async () => {
  const snapshot = await openResearchSnapshot(new Blob([await fixture()]), new AbortController().signal);
  const source = snapshot.manifest.sources.findIndex(value => value.kind === 'list');
  const first = snapshot.citation(source, 0), second = snapshot.citation(source, 1);
  const result = JSON.parse(buildResearchEvidence(snapshot, '合成研究問題', [second, first]));
  assert.equal(result.schema, 'healthbank.research-evidence.v2');
  assert.equal(result.dataset_sha256, snapshot.manifest.dataset_sha256);
  assert.deepEqual(result.evidence.map(value => value.citation), [second, first]);
  assert.deepEqual(result.evidence.map(value => value.ref), ['E1', 'E2'], 'Labels follow the selection order.');
  assert.deepEqual(result.evidence[0].original, snapshot.resolve(second));
  assert.equal(result.evidence[0].original.fields[0].value, '0.00000000000000000001');
  assert.throws(() => buildResearchEvidence(snapshot, '問題', [first, first]), /不重複/);
  assert.throws(() => buildResearchEvidence(snapshot, '問題', []));
  assert.throws(() => buildResearchEvidence(snapshot, '\ud800', [first]));
  assert.throws(() => buildResearchEvidence(snapshot, ' ', [first]));
  assert.throws(() => buildResearchEvidence(snapshot, '問題', [first.replace(snapshot.manifest.dataset_sha256, '0'.repeat(64))]));
  const attachment = snapshot.manifest.sources.findIndex(value => value.kind === 'attachment');
  assert.throws(() => buildResearchEvidence(snapshot, '問題', [snapshot.citation(attachment, 0)]), /附件/);
  let reads = 0;
  const oversized = { ...snapshot, resolve() { reads++; return { value: '中'.repeat(MAX_RESEARCH_EVIDENCE_BYTES / 2) }; } };
  assert.throws(() => buildResearchEvidence(oversized, '問題', [first, second]), /64 KiB/);
  assert.equal(reads, 1);
  assert.throws(() => buildResearchEvidence(oversized, '問題', [first, 'invalid']));
  assert.equal(reads, 1, 'all references are validated before reading any source');
});

async function fixture(count = 2) {
  const detail = 'a'.repeat(48), attachment = 'b'.repeat(48);
  const entry = { detail_id: detail, title: '合成原文', date: '', institution: '', source: 'SYNTHETIC',
    fields: [{ name: '原始小數', value: '0.00000000000000000001', unit: 'mg' }] };
  const source = { category: 'medicine', entries: Array.from({ length: count }, () => entry), fetched_at: '2026-10-29T00:00:00Z', complete: false, coverage: '未知' };
  return exportDataset({ records: [], fetched_at: '', complete: false, warnings: [] },
    { reports: { medicine: source }, details: { medicine: { [detail]: { ...source, entries: [{ ...entry, detail_id: undefined, attachments: [{ id: attachment, name: 'synthetic.txt', content_type: 'text/plain' }] }] } } }, states: { medicine: { status: 'ready', detail_errors: {} } }, query: { from: '', to: '' } },
    [{ category: 'medicine', id: attachment, name: 'synthetic.txt', content_type: 'text/plain', bytes: new TextEncoder().encode('SYNTHETIC ORIGINAL') }], [{ id: 'medicine', label: '合成來源', group: '合成', range_mode: 'date_search' }]);
}

test('research references bind exact file bytes and preserve duplicate occurrences and original values', async () => {
  const content = await fixture(), signal = new AbortController().signal;
  const snapshot = await openResearchSnapshot(new Blob([content]), signal);
  assert.equal(snapshot.manifest.dataset_sha256, createHash('sha256').update(content).digest('hex'));
  const source = snapshot.manifest.sources.findIndex(value => value.category === 'medicine');
  const first = snapshot.citation(source, 0), second = snapshot.citation(source, 1);
  assert.notEqual(first, second);
  assert.deepEqual(snapshot.resolve(first), snapshot.resolve(second));
  assert.equal(snapshot.resolve(first).fields[0].value, '0.00000000000000000001');
  const detailSource = snapshot.manifest.sources.findIndex(value => value.kind === 'detail');
  const attachmentSource = snapshot.manifest.sources.findIndex(value => value.kind === 'attachment');
  const detail = snapshot.resolve(snapshot.citation(detailSource, 0));
  const attachment = snapshot.resolve(snapshot.citation(attachmentSource, 0));
  assert.equal(detail.attachments[0].id, attachment.id);
  assert.equal(Buffer.from(attachment.data_base64, 'base64').toString(), 'SYNTHETIC ORIGINAL');
  const changed = await openResearchSnapshot(new Blob([content, ' ']), signal);
  assert.throws(() => changed.resolve(first), /檔案版本不符/);
  const bom = await openResearchSnapshot(new Blob(['\ufeff', content]), signal);
  assert.notEqual(bom.manifest.dataset_sha256, snapshot.manifest.dataset_sha256);
  assert.deepEqual(bom.resolve(bom.citation(source, 0)), snapshot.resolve(first));
});

test('research readers cannot mutate their source or resolve invented paths and indices', async () => {
  const snapshot = await openResearchSnapshot(new Blob([await fixture()]), new AbortController().signal);
  const source = snapshot.manifest.sources.findIndex(value => value.category === 'medicine');
  const citation = snapshot.citation(source, 0), row = snapshot.resolve(citation);
  row.fields[0].value = 'changed';
  assert.equal(snapshot.resolve(citation).fields[0].value, '0.00000000000000000001');
  assert.throws(() => { snapshot.manifest.sources[source].occurrences = 100; }, TypeError);
  for (const index of [-1, 2, 0.5, NaN, Infinity]) assert.throws(() => snapshot.citation(source, index));
  for (const path of ['/data/reports/medicine/entries/00', '/data/reports/medicine/entries/2', '/__proto__/0', '/attachments/1'])
    assert.throws(() => snapshot.resolve(`sha256:${snapshot.manifest.dataset_sha256}#${path}`));
});

test('research snapshots reject invalid documents, oversized input and cancelled work', async () => {
  const signal = new AbortController().signal;
  await assert.rejects(openResearchSnapshot(new Blob(['{}']), signal));
  await assert.rejects(openResearchSnapshot(new Blob(), signal));
  class Oversized extends Blob { get size() { return MAX_DATASET_BYTES + 1; } }
  await assert.rejects(openResearchSnapshot(new Oversized(), signal), /128 MiB/);
  const controller = new AbortController(), pending = openResearchSnapshot(new Blob([await fixture()]), controller.signal);
  controller.abort(); await assert.rejects(pending, { name: 'AbortError' });
});

test('research literal search preserves occurrences, caps visible hits and excludes binary attachment content', async () => {
  const snapshot = await openResearchSnapshot(new Blob([await fixture()]), new AbortController().signal);
  const signal = new AbortController().signal;
  const result = await snapshot.search('0.00000000000000000001', signal, 1);
  assert.equal(result.matches, 3); assert.equal(result.hits.length, 1); assert.equal(result.scanned, 4);
  assert.equal(snapshot.resolve(result.hits[0].citation).fields[0].value, result.query);
  const all = await snapshot.search('0.00000000000000000001', signal);
  assert.equal(new Set(all.hits.map(hit => hit.citation)).size, 3);
  assert.equal((await snapshot.search('SYNTHETIC ORIGINAL', signal)).matches, 0);
  const named = await snapshot.search('synthetic.txt', signal);
  assert.equal(named.matches, 2); // The detail's attachment description and the stored attachment are distinct source occurrences.
  assert.deepEqual(named.hits.map(hit => hit.kind), ['detail', 'attachment']);
  assert.equal((await snapshot.search('Synthetic.txt', signal)).matches, 0);
  await assert.rejects(snapshot.search(' ', signal));
  await assert.rejects(snapshot.search('x'.repeat(201), signal));
  await assert.rejects(snapshot.search('x', signal, 101));
  const controller = new AbortController(), pending = snapshot.search('合成', controller.signal);
  controller.abort(); await assert.rejects(pending, { name: 'AbortError' });
});


test('research search yields during a larger scan and rejects cancellation without publishing partial totals', async () => {
  const snapshot = await openResearchSnapshot(new Blob([await fixture(150)]), new AbortController().signal);
  const controller = new AbortController();
  const pending = snapshot.search('合成', controller.signal);
  await new Promise(resolve => setTimeout(resolve, 0));
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  const completed = await snapshot.search('合成', new AbortController().signal);
  assert.equal(completed.matches, 151);
  assert.equal(completed.hits.length, 100);
  assert.equal(completed.scanned, 152);
});


test('source-linked research notes roundtrip, edit and delete without changing original evidence', async () => {
  const snapshot = await openResearchSnapshot(new Blob([await fixture()]), new AbortController().signal);
  const citation = snapshot.citation(1, 0), original = snapshot.resolve(citation);
  const note = { id: '11111111-1111-4111-8111-111111111111', kind: 'question', text: '合成問題：需要什麼證據？', citation };
  const empty = emptyResearchNotebook(snapshot);
  const added = putResearchNote(empty, note, snapshot);
  assert.equal(empty.notes.length, 0);
  const restored = readResearchNotebook(new TextEncoder().encode(writeResearchNotebook(added, snapshot)), snapshot);
  assert.deepEqual(restored, added);
  const edited = putResearchNote(restored, { ...note, kind: 'hypothesis', text: '待驗證，不是事實。' }, snapshot);
  assert.equal(edited.notes.length, 1); assert.equal(added.notes[0].kind, 'question');
  assert.equal(deleteResearchNote(edited, note.id, snapshot).notes.length, 0);
  assert.throws(() => deleteResearchNote(edited, 'missing', snapshot));
  assert.deepEqual(snapshot.resolve(citation), original);
});

test('research note imports reject another version, duplicate identities and fields, invented citations and oversized text', async () => {
  const content = await fixture(), snapshot = await openResearchSnapshot(new Blob([content]), new AbortController().signal);
  const note = { id: '11111111-1111-4111-8111-111111111111', kind: 'personal_note', text: '合成註記', citation: snapshot.citation(1, 0) };
  const book = putResearchNote(emptyResearchNotebook(snapshot), note, snapshot);
  const bytes = new TextEncoder().encode(writeResearchNotebook(book, snapshot));
  const other = await openResearchSnapshot(new Blob([content, ' ']), new AbortController().signal);
  assert.throws(() => readResearchNotebook(bytes, other));
  const bad = value => assert.throws(() => readResearchNotebook(new TextEncoder().encode(JSON.stringify(value)), snapshot));
  bad({ ...book, notes: [note, note] }); bad({ ...book, unknown: true });
  bad({ ...book, notes: [{ ...note, kind: 'verified_medical_fact' }] });
  bad({ ...book, notes: [{ ...note, citation: note.citation.replace('/0', '/999999') }] });
  bad({ ...book, notes: [{ ...note, text: 'x'.repeat(4097) }] });
  assert.throws(() => readResearchNotebook(new TextEncoder().encode(writeResearchNotebook(book, snapshot).replace('"notes":', '"notes":[],"notes":')), snapshot));
  assert.throws(() => readResearchNotebook(new Uint8Array([0xff]), snapshot));
  const full = { ...book, notes: Array.from({ length: 199 }, (_, index) => ({ ...note, id: `11111111-1111-4111-8111-${String(index).padStart(12, '0')}`, text: '\u0000'.repeat(4096) })) };
  assert.throws(() => putResearchNote(full, note, snapshot), /容量/);
  assert.equal(full.notes.length, 199);
});
