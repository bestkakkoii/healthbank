// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from '../node_modules/typescript/lib/typescript.js';

// The API error class uses TypeScript parameter properties, which Node's
// erase-only loader does not support. Compile with the project's pinned TS.
const source = await readFile(new URL('../src/api.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext },
}).outputText;
const { api, ApiError, isSessionInvalidation, setCsrfToken } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
);
const tokenA = 'a'.repeat(64);
const tokenB = 'b'.repeat(64);
const emptyReport = { records: [], fetched_at: '', complete: false, warnings: [] };
const packageID = 'c'.repeat(48);
const packageStatus = () => ({ id: packageID, state: 'ready', total: 1, completed: 0, failed: 0, bytes: 0,
  files: [{ archive_id: 'archive_1', state: 'queued', bytes: 0 }], expires_at: '2026-10-28T00:30:00Z', package_bytes: 0 });

test('stateful reads and downloaded attachment bytes stay bound to the page generation', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    calls.push({ path, token: new Headers(options.headers).get('X-CSRF-Token'), options });
    return Response.json({ ...emptyReport, session_token: tokenA });
  });
  t.after(() => setCsrfToken());
  setCsrfToken(tokenA);
  await api.currentReports();
  await api.catalog();
  await api.supplementary('medicine', '', '', '', new AbortController().signal);
  await api.document('medicine', 'c'.repeat(48), new AbortController().signal);
  await api.session();
  assert.deepEqual(calls.map(call => call.token), [tokenA, tokenA, tokenA, tokenA, null]);
  for (const call of calls) {
    assert.equal(call.options.credentials, 'same-origin');
    assert.equal(call.options.cache, 'no-store');
  }
});

test('all laboratory response paths require an explicit valid generation proof', async t => {
  let responseToken;
  setCsrfToken(tokenB);
  t.after(() => setCsrfToken());
  t.mock.method(globalThis, 'fetch', async path => {
    if (path === '/api/session') return Response.json({csrf_token:tokenB, report_revision:3});
    if (path.startsWith('/api/reports?')) return Response.json({stage:tokenA, session_token:tokenB});
    return Response.json({ ...emptyReport, session_token: responseToken });
  });
  const operations = [
    () => api.reports('', ''),
    () => api.currentReports(),
    () => api.demo(),
    () => api.importReports(new File(['{"records":[]}'], 'synthetic.json')),
  ];
  for (responseToken of [undefined, '', tokenA.slice(1), 'G'.repeat(64), 123]) {
    for (const operation of operations) {
      await assert.rejects(operation(), error => error instanceof ApiError &&
        error.code === 'invalid_report_session' && isSessionInvalidation(error));
    }
  }
  responseToken = tokenB;
  for (const operation of operations) assert.equal((await operation()).session_token, tokenB);
});

test('a changed browser cookie rejects an old page read without treating ordinary conflicts as logout', async t => {
  t.mock.method(globalThis, 'fetch', async (_path, options) => {
    if (new Headers(options.headers).get('X-CSRF-Token') !== tokenB)
      return Response.json({ error: { code: 'session_changed', message: '合成工作階段已更換' } }, { status: 409 });
    return Response.json({ ...emptyReport, session_token: tokenB });
  });
  t.after(() => setCsrfToken());
  setCsrfToken(tokenA);
  await assert.rejects(api.currentReports(), error => error instanceof ApiError && isSessionInvalidation(error));
  setCsrfToken(tokenB);
  assert.equal((await api.currentReports()).session_token, tokenB);
  assert.equal(isSessionInvalidation(new ApiError('合成設定版本衝突', 'settings_conflict', 409)), false);
  assert.equal(isSessionInvalidation(new ApiError('合成來源限制', 'origin_rejected', 403)), false);
});

test('package creation inserts exact dataset JSON as an object and all control operations retain the page generation', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    calls.push({ path, token: new Headers(options.headers).get('X-CSRF-Token'), options });
    return Response.json(options.method === 'DELETE' ? { status: 'cancelled' } : packageStatus());
  });
  t.after(() => setCsrfToken()); setCsrfToken(tokenA);
  const content = '{"schema":"healthbank.dataset.v2","精確原文":"400.0000000000001"}\n';
  const metadata = { files: [{ category: 'imaging', id: 'd'.repeat(48), archive_id: 'archive_1' }],
    plan: { id: 'e'.repeat(32), index: 1, total: 1, files_total: 1 },
    acquisition: { scope: 'all_available', started_at: '2026-10-28T00:00:00Z', finished_at: '2026-10-28T00:01:00Z', statuses: [] } };
  assert.equal((await api.createAcquisitionPackage({ ...metadata, dataset: content })).id, packageID);
  await api.acquisitionPackageStatus({ id: packageID });
  await api.acquisitionPackageStatus({ plan: metadata.plan.id, part: 1 });
  await api.cancelAcquisitionPackage(packageID);
  const parsed = JSON.parse(calls[0].options.body);
  assert.deepEqual(parsed.dataset, JSON.parse(content));
  assert.equal(JSON.stringify(parsed.dataset) + '\n', content);
  assert.ok(calls.every(call => call.token === tokenA && call.options.credentials === 'same-origin' && call.options.cache === 'no-store'));
  assert.match(calls[2].path, /plan=e{32}&part=1$/);
  assert.equal(calls[3].options.method, 'DELETE');
  const external = { name: 'healthbank.dataset.v2.json', size: 12, sha256: 'f'.repeat(64) };
  await api.createAcquisitionPackage({ ...metadata, external_dataset: external });
  assert.deepEqual(JSON.parse(calls[4].options.body).external_dataset, external);
  assert.ok(!Object.hasOwn(JSON.parse(calls[4].options.body), 'dataset'));
  await assert.rejects(api.createAcquisitionPackage({ ...metadata, dataset: content, external_dataset: external }));
  await assert.rejects(api.createAcquisitionPackage(metadata));
  await assert.rejects(api.createAcquisitionPackage({ ...metadata, dataset: content,
    files: [{ ...metadata.files[0], archive_id: 'archive_2' }] }), error => error.code === 'invalid_response');
});

test('package status cannot turn inconsistent counts or missing file/ZIP digests into successful completion', async t => {
  let value;
  t.mock.method(globalThis, 'fetch', async () => Response.json(value));
  const invalid = [
    item => { item.total = 2; },
    item => { item.completed = 1; },
    item => { item.bytes = -1; },
    item => { item.bytes = 1; },
    item => { item.id = 'd'.repeat(48); },
    item => { item.files[0].bytes = 501 * 1024 * 1024; },
    item => { item.files[0].state = 'completed'; item.completed = 1; },
    item => { item.state = 'completed'; },
    item => { item.package_sha256 = 'a'.repeat(64); },
    item => { item.total = 2; item.files.push({ ...item.files[0] }); },
    item => { item.files[0].archive_id = 'archive_1234567890'; },
  ];
  for (const mutate of invalid) {
    value = packageStatus(); mutate(value);
    await assert.rejects(api.acquisitionPackageStatus({ id: packageID }), error => error instanceof ApiError && error.code === 'invalid_response');
  }
  value = { ...packageStatus(), state: 'completed', completed: 1, bytes: 12, package_bytes: 1024,
    package_sha256: 'f'.repeat(64), files: [{ archive_id: 'archive_1', state: 'completed', bytes: 12, sha256: 'e'.repeat(64) }] };
  assert.equal((await api.acquisitionPackageStatus({ id: packageID })).state, 'completed');
  delete value.package_sha256;
  await assert.rejects(api.acquisitionPackageStatus({ id: packageID }), error => error.code === 'invalid_response');
});

test('preparation refresh metadata only permits exact parent correlation or the explicitly uncorrelated official job list', async t => {
  let value = { status: 'requested', message: '合成產製受理', refresh: { category: 'imaging', detail: 'd'.repeat(48), correlation: 'same_record' } };
  t.mock.method(globalThis, 'fetch', async () => Response.json(value));
  assert.equal((await api.prepareDocument('imaging', 'e'.repeat(48))).refresh.detail, 'd'.repeat(48));
  value = { ...value, refresh: { category: 'official_files', correlation: 'unavailable' } };
  assert.equal((await api.prepareDocument('imaging', 'e'.repeat(48))).refresh.correlation, 'unavailable');
  for (const refresh of [undefined, { category: 'imaging', correlation: 'same_record' },
    { category: 'another_source', detail: 'd'.repeat(48), correlation: 'same_record' },
    { category: 'official_files', detail: 'd'.repeat(48), correlation: 'unavailable' }]) {
    value = { ...value, refresh };
    await assert.rejects(api.prepareDocument('imaging', 'e'.repeat(48)), error => error.code === 'invalid_response');
  }
  assert.equal(isSessionInvalidation(new ApiError('合成下載包已清除', 'package_unavailable', 404)), false);
  assert.equal(isSessionInvalidation(new ApiError('合成下載包衝突', 'package_plan_conflict', 409)), false);
});

test('automatic lab commit retries only the same stage after a lost acknowledgement', async t => {
  const calls = [];
  setCsrfToken(tokenA);
  t.after(() => setCsrfToken());
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    calls.push([path, options.headers.get('X-Report-Stage')]);
    if (calls.length === 1) return Response.json({stage: tokenB, session_token: tokenA});
    if (calls.length === 2) throw new TypeError('lost response');
    return Response.json({...emptyReport, session_token: tokenA});
  });
  await api.automaticReports(7, new AbortController().signal);
  assert.deepEqual(calls, [
    ['/api/reports?stage=1&revision=7', null],
    ['/api/reports/commit?revision=7', tokenB],
    ['/api/reports/commit?revision=7', tokenB],
  ]);
});

test('a cancelled or foreign stage never sends the commit', async t => {
  const controller = new AbortController();
  let requests = 0;
  setCsrfToken(tokenA);
  t.after(() => setCsrfToken());
  t.mock.method(globalThis, 'fetch', async () => {
    if (++requests === 1) controller.abort();
    return Response.json({stage: tokenB, session_token: tokenB});
  });
  await assert.rejects(api.automaticReports(9, controller.signal));
  await assert.rejects(api.automaticReports(9, new AbortController().signal));
  assert.equal(requests, 2);
});

test('eight overlapping appearance edits preserve both fields while the first save waits', async () => {
  const {appearanceWriter} = await import('../src/auto-sync.ts');
  const write = appearanceWriter();
  const base = {revision:4,theme:'system',font_scale:1};
  const gate = Promise.withResolvers();
  const calls = [];
  const save = async value => {
    calls.push(value);
    await gate.promise;
    return {...value,revision:value.revision+1};
  };
  const edits = [{font_scale:1.1},{theme:'dark'},{font_scale:1.2},{font_scale:1.5},
    {theme:'system'},{font_scale:1},{font_scale:2},{theme:'light'}];
  const jobs = edits.map(patch => write(1,base,patch,()=>true,save));
  await Promise.resolve();
  assert.equal(calls.length,1);
  gate.resolve();
  await Promise.all(jobs);
  assert.deepEqual(calls.map(v=>v.revision),[4,5,6,7,8,9,10,11]);
  assert.deepEqual(calls.at(-1),{revision:11,theme:'light',font_scale:2});
});

test('first tabs and reload queue behind cookie creation before demo and import', async t => {
  const gate = Promise.withResolvers();
  const calls = [];
  t.mock.method(globalThis, 'fetch', async path => {
    calls.push(path);
    if (calls.length === 1) await gate.promise;
    return Response.json({...emptyReport, session_token:tokenA});
  });
  const first = api.session();
  const reload = new AbortController();
  const cancelled = api.session(reload.signal);
  const second = api.session();
  const demo = api.demo();
  const restore = api.importReports(new File(['{}'], 'synthetic.json'));
  await new Promise(resolve => setImmediate(resolve));
  reload.abort();
  await assert.rejects(cancelled, {name:'AbortError'});
  assert.deepEqual(calls,['/api/session']);
  gate.resolve();
  await Promise.all([first,second,demo,restore]);
  assert.deepEqual(calls,['/api/session','/api/session','/api/reports/demo','/api/reports/import']);
});

test('settings restore filters other files, previews original bytes and saves only after confirmation', async t => {
  setCsrfToken(tokenA);
  t.after(()=>setCsrfToken());
  const file = new File([JSON.stringify({revision:88,theme:'dark',font_scale:1.5,favorites:[],overrides:{}})], 'synthetic.json');
  const calls = [];
  t.mock.method(globalThis,'fetch',async (path,init)=>{
    assert.equal(path,'/api/settings');
    calls.push(init.method);
    if(init.method==='POST') assert.equal(init.body,file);
    else assert.equal(JSON.parse(init.body).revision,3);
    return Response.json({revision:3,theme:'dark',font_scale:1.5,favorites:[],overrides:{}});
  });
  for(const body of ['{}','{"records":[]}', 'oops',' '.repeat(262145)])
    assert.equal(await api.previewSettings(new File([body],'wrong.json')),null);
  assert.deepEqual(calls,[]);
  const preview = await api.previewSettings(file);
  assert.deepEqual(calls,['POST']);
  await api.saveSettings(preview);
  assert.deepEqual(calls,['POST','PUT']);
});
