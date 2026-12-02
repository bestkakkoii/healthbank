// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Local compiled-frontend acceptance only; all APIs below are synthetic.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { chooseAntdOption } from './antd_select.mjs';
import { importDataset } from '../../src/health-dataset.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const executablePath = process.argv[2], evidence = process.argv[3];
const localRuntimeConfig = process.argv[4]; // Optional reviewed local synthetic-only CLI config.
if (!executablePath || !evidence) throw new Error('Usage: node workspace-refresh-acceptance.mjs BROWSER_EXECUTABLE EVIDENCE_DIRECTORY');
await mkdir(evidence, { recursive: true });
const token = '1'.repeat(64);
const session = { authenticated: true, mode: 'official', csrf_token: token, profile_key: '2'.repeat(64),
  settings: { revision: 0, theme: 'system', font_scale: 1, favorites: [], overrides: {} }, version: 'synthetic-refresh', report_revision: 0 };
let mode = 'success', held, anonymous = false, catalogFailure = false;
const emptyLaboratory = () => ({ records: [], fetched_at: '', complete: false, warnings: [], session_token: token });
let activeLaboratory = emptyLaboratory(), stagedLaboratory, sequence = 0, commits = 0, loseCommitResponse = false, rejectCommit = false;
let cacheRestores = 0;
const labRecord = result => ({ id: 'synthetic-lab', item_id: 'synthetic_lab', configuration_key: 'synthetic_lab', item_name: '合成檢驗',
  display_name: '合成檢驗', category: '合成', exam_date: '2026-10-29', visit_date: '', raw_check_date: '115/10/29', order_code: '', order_name: '',
  result, unit: '合成單位', reference_low: null, reference_high: null, reference_text: '', institution: '合成院所', source: 'SYNTHETIC',
  level: null, reference_status: 'unknown', interpretation: '合成未知', numeric_value: null, value_kind: 'number', rule_source: '' });
const errors = [], requests = [];
let researchMode = 'success', researchHeld, researchCancels = 0, lastResearchRequest;
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const json = (value, status = 200) => { response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); response.end(JSON.stringify(value)); };
  try {
    if (url.pathname.startsWith('/api/')) {
      requests.push(url.pathname);
      if (url.pathname === '/api/research/capabilities') return json({ available: true, model: 'healthbank-local', schema: 'healthbank.local-research.v1' });
      if (url.pathname === '/api/research/run') {
        assert.equal(request.headers['x-csrf-token'], token);
        const chunks = []; for await (const chunk of request) chunks.push(chunk);
        const bytes = Buffer.concat(chunks), input = JSON.parse(bytes.toString());
        if (request.method === 'DELETE') {
          assert.equal(input.task_id, researchHeld.taskID);
          researchCancels++;
          researchHeld.response.end();
          return json({ cancellation_requested: true });
        }
        assert.equal(request.method, 'POST');
        lastResearchRequest = input;
        const schema = input.response_format.json_schema.schema;
        const taskID = schema.properties.task_id.const;
        if (researchMode === 'held') { researchHeld = { response, taskID }; server.emit('research-held'); return; }
        return json({ schema: 'healthbank.local-research.v1', status: 'unverified', model: 'healthbank-local',
          binary_sha256: 'a'.repeat(64), model_sha256: 'b'.repeat(64), threads: 2, runtime_id: 'c'.repeat(64),
          request_sha256: createHash('sha256').update(bytes).digest('hex'), prompt_tokens: 511, context_tokens: 2048, output_tokens: 1024,
          response: { model: 'healthbank-local', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant',
            content: JSON.stringify({ task_id: taskID, claims: [{ text: '合成本機 HTTP 待查核回答',
              citations: schema.properties.claims.items.properties.citations.items.enum }], unknowns: ['合成未知'] }) } }] } });
      }
      if (url.pathname === '/api/session') return json(anonymous ? { ...session, authenticated: false, mode: 'anonymous', profile_key: undefined } : session);
      if (url.pathname === '/api/auth/captcha') return json({ challenge_id: 'synthetic-only', image_url: '/favicon.ico' });
      if (url.pathname === '/api/auth/login') {
        const chunks = []; for await (const chunk of request) chunks.push(chunk);
        const input = JSON.parse(Buffer.concat(chunks).toString());
        assert.equal(input.password, 'SYNTHETIC-ONLY');
        anonymous = false; activeLaboratory = emptyLaboratory(); stagedLaboratory = undefined;
        return json(session);
      }
      if (url.pathname === '/api/catalog') return json({ items: [], sources: [] });
      if (url.pathname === '/api/reports/current') return json(activeLaboratory);
      if (url.pathname === '/api/reports') {
        activeLaboratory = { ...emptyLaboratory(), records: [labRecord('5.00000000000000001')], fetched_at: '2026-10-29T00:00:05Z' };
        server.emit('synthetic-laboratory-received');
        return json(activeLaboratory);
      }
      if (url.pathname === '/api/reports/cache') {
        const chunks = []; for await (const chunk of request) chunks.push(chunk);
        const input = JSON.parse(Buffer.concat(chunks).toString());
        if (request.method === 'POST') {
          cacheRestores++;
          assert.equal(input.expected_profile_key, session.profile_key);
          assert.equal(input.expected_report_revision, session.report_revision);
          activeLaboratory = { ...emptyLaboratory(), records: input.document.records.map(row => labRecord(row.result)),
            fetched_at: input.source_fetched_at, cache_provenance: { kind: 'device_cache', saved_at: input.saved_at,
              restored_at: new Date().toISOString(), source_fetched_at: input.source_fetched_at,
              source_complete: input.source_complete } };
          session.report_revision++;
          return json(activeLaboratory);
        }
        if (input.scope === 'all_reports') activeLaboratory = emptyLaboratory();
        stagedLaboratory = undefined; session.report_revision++;
        return json({ status: 'cleared' });
      }
      if (url.pathname === '/api/reports/stage' && request.method === 'POST') {
        if (mode === 'failure') return json({ error: { code: 'SOURCE_CHANGED', message: '合成檢驗暫不可用' } }, 422);
        sequence++;
        stagedLaboratory = { id: sequence.toString(16).padStart(64, '0'), base_report_revision: session.report_revision,
          expires_at: new Date(Date.now() + 300000).toISOString(), report: { ...emptyLaboratory(),
            records: [labRecord(`${sequence}.00000000000000001`)], fetched_at: `2026-10-29T00:00:${String(sequence).padStart(2, '0')}Z` } };
        return json(stagedLaboratory);
      }
      if (url.pathname === '/api/reports/stage' || url.pathname === '/api/reports/stage/commit') {
        const chunks = []; for await (const chunk of request) chunks.push(chunk);
        const input = JSON.parse(Buffer.concat(chunks).toString());
        if (input.id !== stagedLaboratory?.id) return json({ error: { code: 'report_stage_changed', message: '合成候選已失效' } }, 409);
        if (request.method === 'DELETE') { stagedLaboratory = undefined; return json({ status: 'discarded' }); }
        if (rejectCommit) { rejectCommit = false; stagedLaboratory = undefined; return json({ error: { code: 'report_stage_changed', message: '合成候選已到期' } }, 409); }
        activeLaboratory = stagedLaboratory.report; stagedLaboratory = undefined; session.report_revision++; commits++;
        if (loseCommitResponse) { loseCommitResponse = false; response.destroy(); return; }
        return json(activeLaboratory);
      }
      if (url.pathname === '/api/data/catalog' && catalogFailure) return json({ error: { code: 'synthetic_catalog_failure', message: '合成來源目錄暫不可用' } }, 503);
      if (url.pathname === '/api/data/catalog') return json({ categories: [{ id: 'medicine', label: '合成用藥', group: '合成', range_mode: 'date_search' }] });
      if (url.pathname === '/api/supplementary') {
        server.emit('synthetic-source-received');
        assert.equal(request.headers['x-csrf-token'], token);
        if (mode === 'failure') return json({ error: { code: 'SOURCE_CHANGED', message: '合成來源暫不可用' } }, 422);
        if (mode === 'held') { held = response; return; }
        return json({ category: 'medicine', entries: [{ title: '合成更新成功紀錄', date: '', institution: '', source: 'SYNTHETIC', fields: [] }],
          fetched_at: '2026-10-29T00:00:00Z', complete: false, coverage: '合成來源總數未知' });
      }
      errors.push(`unexpected-api:${url.pathname}`); return json({}, 404);
    }
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (path.basename(name) !== name) { response.writeHead(404); response.end(); return; }
    const bytes = await readFile(path.join(root, 'internal/webui/dist', name));
    response.writeHead(200, { 'content-type': name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css' : name.endsWith('.html') ? 'text/html' : 'application/octet-stream' });
    response.end(bytes);
  } catch (failure) { errors.push(failure.message); response.writeHead(500); response.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    errors.push('external-request'); return route.abort();
  });
  async function fillSyntheticLogin() {
  await page.getByRole('button', { name: '連接健康存摺', exact: true }).first().click();
  await page.locator('#healthbank-username').fill('SYNTHETIC');
  await page.locator('[name="health-card-number"]').fill('00000000');
  await page.locator('#healthbank-password').fill('SYNTHETIC-ONLY');
  await page.locator('#captcha-input').fill('TEST');
  }
  await page.goto(`${origin}/?view=data`);
  const panel = page.getByRole('region', { name: '保留資料更新' });
  const start = panel.getByRole('button', { name: '保留舊資料並更新全部來源' });
  await start.click();
  await panel.getByRole('button', { name: '閱讀本輪資料與缺漏' }).click();
  await page.getByText('合成更新成功紀錄', { exact: true }).first().waitFor();
  assert.equal(activeLaboratory.records.length, 0, 'preview must not adopt the server report');
  await panel.getByRole('button', { name: '採用本輪版本並結束比較' }).click();
  await start.waitFor();
  assert.equal(activeLaboratory.records[0].result, '1.00000000000000001');
  assert.equal(commits, 1);
  mode = 'failure';
  await start.click();
  await panel.getByText('本輪有缺漏', { exact: false }).waitFor();
  const [download] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: '保存更新前資料包' }).click()]);
  const saved = path.join(evidence, 'synthetic-retained.json');
  await download.saveAs(saved);
  const restored = await importDataset(new Uint8Array(await readFile(saved)));
  assert.equal(restored.snapshot.reports.medicine.entries[0].title, '合成更新成功紀錄');
  assert.equal(JSON.parse(restored.laboratoryJSON).records[0].result, '1.00000000000000001');
  await panel.getByText('本輪檢驗未更新：合成檢驗暫不可用').waitFor();
  await panel.getByRole('button', { name: '閱讀本輪資料與缺漏' }).click();
  const failureText = page.getByText('合成來源暫不可用', { exact: false }).first();
  await failureText.waitFor({ state: 'attached' });
  for (const disclosure of await failureText.locator('xpath=ancestor::details').all()) {
    if (!await disclosure.evaluate(element => element.open)) await disclosure.locator(':scope > summary').click();
  }
  await failureText.waitFor();
  await panel.getByRole('button', { name: '閱讀更新前資料' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await panel.screenshot({ path: path.join(evidence, 'synthetic-refresh-mobile.png') });
  assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth + 1));
  await panel.getByRole('button', { name: '保留更新前版本並結束比較' }).click();
  mode = 'success'; loseCommitResponse = true;
  await start.click();
  await panel.getByRole('button', { name: '閱讀本輪資料與缺漏' }).click();
  await panel.getByRole('button', { name: '採用本輪版本並結束比較' }).click();
  await start.waitFor();
  assert.equal(commits, 2, 'lost response must reconcile without replaying commit');
  assert.equal(activeLaboratory.records[0].result, '2.00000000000000001');
  rejectCommit = true;
  await start.click();
  await panel.getByRole('button', { name: '閱讀本輪資料與缺漏' }).click();
  await panel.getByRole('button', { name: '採用本輪版本並結束比較' }).click();
  await panel.getByText('合成候選已到期', { exact: false }).waitFor();
  assert.equal(commits, 2);
  await panel.getByRole('button', { name: '閱讀更新前資料' }).click();
  await panel.getByRole('button', { name: '保留更新前版本並結束比較' }).click();
  await start.waitFor();
  mode = 'held';
  await start.click();
  await panel.getByRole('button', { name: '停止背景取得' }).click();
  await panel.getByText('已停止；舊資料與本輪已取得部分均保留。').waitFor();
  if (held) held.end('{}');
  await panel.getByRole('button', { name: '保留更新前版本並結束比較' }).click();
  held = undefined;
  await Promise.all([once(server, 'synthetic-source-received', { signal: AbortSignal.timeout(15000) }), start.click()]);
  await page.locator('#device-health-cache > summary').click();
  await page.getByRole('button', { name: '清除此使用者快取', exact: true }).click();
  await start.waitFor();
  if (held) held.end('{}');
  assert.equal(await page.getByText('合成更新成功紀錄', { exact: true }).count(), 0);
  // Like the official site, a login opens on the overview and reads only what
  // that place shows (the laboratory results); each source waits until opened.
  // Exercise the normal login form with synthetic credentials and a stub challenge.
  // No official CAPTCHA or authentication service is involved.
  const settle = async () => {
    await page.evaluate(() => new Promise(resolve => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve))));
    await page.waitForTimeout(300);
  };
  const login = () => page.getByRole('button', { name: '登入並取得檢驗資料', exact: true }).click();
  const laboratoryRead = () => once(server, 'synthetic-laboratory-received', { signal: AbortSignal.timeout(15000) });
  const sourceRead = () => once(server, 'synthetic-source-received', { signal: AbortSignal.timeout(15000) });
  const directory = page.getByRole('navigation', { name: '醫療紀錄來源' });
  const directorySource = directory.getByRole('button', { name: /^合成用藥/ });
  anonymous = true; mode = 'success'; held = undefined;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(origin);
  await fillSyntheticLogin();
  const beforeLogin = requests.length;
  await Promise.all([laboratoryRead(), login()]);
  await page.getByRole('button', { name: '重新取得檢驗結果', exact: true }).waitFor();
  assert.equal(new URL(page.url()).searchParams.get('view') ?? 'overview', 'overview');
  await settle();
  const loginRequests = requests.slice(beforeLogin);
  assert.ok(loginRequests.includes('/api/reports/cache') && loginRequests.indexOf('/api/reports/cache') < loginRequests.indexOf('/api/reports'),
    'the overview read starts after the device-cache check');
  assert.equal(loginRequests.filter(value => value === '/api/reports').length, 1);
  assert.equal(loginRequests.filter(value => value === '/api/supplementary' || value === '/api/reports/stage').length, 0,
    'a login must not start reading every source');
  await page.getByRole('button', { name: '醫療紀錄', exact: true }).click();
  await directory.locator('details.directory-group > summary', { hasText: '合成' }).click();
  await Promise.all([sourceRead(), directorySource.click()]);
  await page.getByText('合成更新成功紀錄', { exact: true }).first().waitFor();
  await settle();
  assert.equal(requests.slice(beforeLogin).filter(value => value === '/api/supplementary').length, 1, 'opening a source reads only its list');
  await start.waitFor({ state: 'visible' });
  // Storage refusal must not prevent the overview's laboratory read.
  await page.addInitScript(() => {
    if (globalThis.sessionStorage.getItem('synthetic-storage-mode') === 'unavailable')
      Object.defineProperty(globalThis, 'indexedDB', { value: undefined, configurable: true });
  });
  await page.evaluate(() => globalThis.sessionStorage.setItem('synthetic-storage-mode', 'unavailable'));
  anonymous = true; held = undefined;
  await page.goto(origin);
  await fillSyntheticLogin();
  const beforeUnavailable = requests.length;
  await Promise.all([laboratoryRead(), login()]);
  await page.getByRole('button', { name: '重新取得檢驗結果', exact: true }).waitFor();
  await settle();
  assert.equal(requests.slice(beforeUnavailable).filter(value => value === '/api/reports').length, 1);
  assert.equal(requests.slice(beforeUnavailable).filter(value => value === '/api/supplementary').length, 0);

  // A malformed stored profile is preserved and blocks every official read.
  await page.evaluate(() => globalThis.sessionStorage.removeItem('synthetic-storage-mode'));
  anonymous = true;
  await page.goto(origin);
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.open('healthbank.device-health-cache.v1', 1);
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction('profiles', 'readwrite');
        tx.objectStore('profiles').put({ profile_key: '2'.repeat(64), synthetic_invalid: true });
        tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  });
  await fillSyntheticLogin();
  const beforeCorrupt = requests.length;
  await login();
  await page.getByText('本機快取未能載入。', { exact: false }).first().waitFor({ state: 'attached' });
  await settle();
  assert.equal(requests.slice(beforeCorrupt).filter(value => ['/api/reports', '/api/supplementary', '/api/reports/stage', '/api/reports/cache'].includes(value)).length, 0);
  const preserved = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.open('healthbank.device-health-cache.v1', 1);
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const request = db.transaction('profiles').objectStore('profiles').get('2'.repeat(64));
        request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
  });
  assert.deepEqual(preserved, { profile_key: '2'.repeat(64), synthetic_invalid: true });
  // Seed exact exported synthetic bytes with a valid lease and digest.
  anonymous = true; held = undefined;
  await page.goto(origin);
  const cacheText = await readFile(saved, 'utf8');
  await page.evaluate(async text => {
    const dataset = JSON.parse(text), content = new TextEncoder().encode(text);
    const sha256 = Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', content)),
      value => value.toString(16).padStart(2, '0')).join('');
    const db = await new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.open('healthbank.device-health-cache.v1', 1);
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(['control', 'profiles', 'payloads'], 'readwrite');
        const profile_key = '2'.repeat(64), epoch = 'a'.repeat(32), revision = 'b'.repeat(32), global_epoch = 'c'.repeat(32);
        tx.objectStore('control').put({ epoch: global_epoch }, 'global');
        tx.objectStore('profiles').put({ profile_key, epoch, revision, metadata: {
          size: content.length, sha256, saved_at: '2026-10-29T01:00:00Z', source_fetched_at: dataset.laboratory.fetched_at,
          records: dataset.laboratory.records.length, sources: Object.keys(dataset.data.reports).length, version: dataset.producer.version,
        } });
        tx.objectStore('payloads').put({ profile_key, epoch, revision, global_epoch, content });
        tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }, cacheText);
  await fillSyntheticLogin();
  const beforeCached = requests.length;
  await login();
  await page.getByText('目前顯示這部裝置保存的資料，未經本輪重新查驗。', { exact: false }).waitFor();
  await page.getByRole('button', { name: '取得最新檢驗結果', exact: true }).waitFor();
  await settle();
  assert.equal(activeLaboratory.cache_provenance.kind, 'device_cache');
  assert.equal(activeLaboratory.records[0].result, '1.00000000000000001');
  assert.ok(requests.slice(beforeCached).includes('/api/reports/cache'));
  assert.equal(requests.slice(beforeCached).filter(value => ['/api/reports', '/api/supplementary', '/api/reports/stage'].includes(value)).length, 0,
    'a saved version opens without reading the official site');
  await page.getByRole('button', { name: '醫療紀錄', exact: true }).click();
  mode = 'held';
  await Promise.all([sourceRead(), start.click()]);
  await panel.getByRole('button', { name: '停止背景取得' }).click();
  await panel.getByText('已停止；舊資料與本輪已取得部分均保留。').waitFor();
  if (held) held.end('{}');
  const [cachedDownload] = await Promise.all([page.waitForEvent('download'),
    panel.getByRole('button', { name: '保存更新前資料包' }).click()]);
  const cachedSaved = path.join(evidence, 'synthetic-cached-retained.json');
  await cachedDownload.saveAs(cachedSaved);
  const cachedRoundtrip = await importDataset(new Uint8Array(await readFile(cachedSaved)));
  assert.equal(cachedRoundtrip.snapshot.reports.medicine.entries[0].title, '合成更新成功紀錄');
  assert.equal(JSON.parse(cachedRoundtrip.laboratoryJSON).records[0].result, '1.00000000000000001');
  await panel.getByRole('button', { name: '保留更新前版本並結束比較' }).click();
  await start.waitFor();
  // A saved source opens as saved; its latest list is read only on request.
  mode = 'success'; held = undefined;
  const beforeSavedSource = requests.length;
  await directorySource.click();
  await page.getByText('合成更新成功紀錄', { exact: true }).first().waitFor();
  await settle();
  assert.equal(requests.slice(beforeSavedSource).filter(value => value === '/api/supplementary').length, 0);
  await Promise.all([sourceRead(), page.getByRole('button', { name: '取得最新清單（取代保存版本）', exact: true }).click()]);
  await page.getByText('目前顯示這部裝置保存的資料。', { exact: false }).waitFor({ state: 'detached' });
  assert.equal(requests.slice(beforeSavedSource).filter(value => value === '/api/supplementary').length, 1);
  // A different verified profile must not restore the first user's cache.
  anonymous = true; held = undefined; session.profile_key = '3'.repeat(64);
  await page.goto(origin);
  await fillSyntheticLogin();
  const restoresBefore = cacheRestores, beforeOther = requests.length;
  await Promise.all([laboratoryRead(), login()]);
  await page.getByRole('button', { name: '重新取得檢驗結果', exact: true }).waitFor();
  await settle();
  assert.equal(cacheRestores, restoresBefore);
  assert.equal(activeLaboratory.cache_provenance, undefined);
  assert.equal(await page.getByText('合成更新成功紀錄', { exact: true }).count(), 0);
  assert.equal(requests.slice(beforeOther).filter(value => value === '/api/supplementary').length, 0);
  // A failed source catalog is visible on the overview; neither it nor its
  // recovery starts reading sources.
  anonymous = true; held = undefined; catalogFailure = true;
  await page.goto(origin);
  await page.getByRole('button', { name: '重新取得來源目錄', exact: true }).waitFor({ state: 'visible' });
  await fillSyntheticLogin();
  const beforeCatalogRecovery = requests.length;
  await Promise.all([laboratoryRead(), login()]);
  await page.getByRole('button', { name: '重新取得來源目錄', exact: true }).waitFor({ state: 'visible' });
  catalogFailure = false;
  await page.getByRole('button', { name: '重新取得來源目錄', exact: true }).click();
  await page.getByRole('button', { name: '重新取得來源目錄', exact: true }).waitFor({ state: 'detached' });
  await settle();
  assert.equal(requests.slice(beforeCatalogRecovery).filter(value => value === '/api/supplementary').length, 0);
  // 健康問答 reads only what the question needs, then asks the device-local model.
  const beforeAdvisor = requests.length;
  await page.getByRole('button', { name: '健康問答', exact: true }).click();
  const advisor = page.getByRole('region', { name: '問自己的健康資料' });
  await Promise.all([sourceRead(), advisor.getByRole('button', { name: '我目前有哪些用藥和過敏紀錄？', exact: true }).click()]);
  const advisorAnswer = advisor.getByRole('region', { name: 'AI 整理的重點' });
  await advisorAnswer.getByText('合成本機 HTTP 待查核回答', { exact: true }).waitFor();
  const advisorRequests = requests.slice(beforeAdvisor);
  assert.equal(advisorRequests.filter(value => value === '/api/supplementary').length, 1, 'the question reads only its planned source list');
  assert.equal(advisorRequests.filter(value => value === '/api/reports').length, 0, 'results already read are not read again');
  assert.equal(advisorRequests.filter(value => value === '/api/research/run').length, 1);
  assert.ok(lastResearchRequest.messages[0].content.startsWith('你是健康資料整理助理'), 'the advisor uses its own instructions');
  // The user message is "task_id: <id>" on its first line, then the evidence JSON.
  const advisorInput = JSON.parse(lastResearchRequest.messages[1].content.replace(/^task_id: [^\n]*\n/, ''));
  assert.equal(advisorInput.schema, 'healthbank.advisor-evidence.v1');
  assert.deepEqual(advisorInput.evidence.map(item => item.fields['名稱']), ['合成更新成功紀錄']);
  await advisorAnswer.getByRole('link', { name: '紀錄 1', exact: true }).click();
  assert.equal(new URL(page.url()).hash, '#advisor-evidence-1');
  await advisor.getByRole('region', { name: '相關紀錄（1 筆）' }).getByText('合成更新成功紀錄', { exact: true }).waitFor();
  await advisor.screenshot({ path: path.join(evidence, 'synthetic-advisor-answer.png') });
  await page.goto(`${origin}/?view=data`);
  await start.waitFor();
  await page.locator('#dataset-tools > summary').click();
  await page.getByText('建立固定版本的研究索引', { exact: true }).click();
  await page.getByLabel('選擇研究資料包', { exact: true }).setInputFiles(saved);
  await page.getByText('研究快照已建立：', { exact: false }).waitFor();
  const requestsBeforeResearchDownload = requests.length;
  const [researchDownload] = await Promise.all([page.waitForEvent('download'),
    page.getByRole('button', { name: '下載研究引用索引', exact: true }).click()]);
  const researchSaved = path.join(evidence, 'synthetic-research-index.json');
  await researchDownload.saveAs(researchSaved);
  const manifest = JSON.parse(await readFile(researchSaved, 'utf8'));
  assert.equal(manifest.schema, 'healthbank.research-snapshot.v1');
  assert.equal(manifest.dataset_sha256, createHash('sha256').update(await readFile(saved)).digest('hex'));
  assert.equal(manifest.sources.find(value => value.kind === 'laboratory').occurrences, 1);
  assert.equal(manifest.sources.find(value => value.category === 'medicine').occurrences, 1);
  await page.getByLabel('研究原文搜尋', { exact: true }).fill('1.00000000000000001');
  await page.getByRole('button', { name: '搜尋固定快照', exact: true }).click();
  const searchResults = page.getByRole('region', { name: '研究搜尋結果' });
  await searchResults.getByText('符合 1 筆', { exact: false }).waitFor();
  await searchResults.getByRole('button', { name: '核對此筆原文', exact: false }).click();
  assert.ok((await page.getByRole('region', { name: '研究引用原文' }).innerText()).includes('1.00000000000000001'));
  await page.getByLabel('研究原文搜尋', { exact: true }).fill('合成不存在字串');
  assert.equal(await searchResults.count(), 0);
  await page.getByRole('button', { name: '搜尋固定快照', exact: true }).click();
  await searchResults.getByText('符合 0 筆', { exact: false }).waitFor();
  await page.getByText('選擇來源與筆次', { exact: true }).click();
  await page.getByRole('button', { name: '顯示原文與引用', exact: true }).click();
  const referenceInput = page.getByLabel('研究引用', { exact: true });
  const reference = await referenceInput.inputValue();
  assert.equal(reference, `sha256:${manifest.dataset_sha256}#/laboratory/records/0`);
  assert.ok((await page.getByRole('region', { name: '研究引用原文' }).innerText()).includes('1.00000000000000001'));
  await referenceInput.fill(`sha256:${'0'.repeat(64)}#/laboratory/records/0`);
  await page.getByRole('button', { name: '核對研究引用', exact: true }).click();
  await page.getByText('研究引用無法使用：檔案版本不符。', { exact: true }).waitFor();
  assert.equal(await page.getByRole('region', { name: '研究引用原文' }).count(), 0);
  await referenceInput.fill(reference);
  await page.getByRole('button', { name: '核對研究引用', exact: true }).click();
  await page.getByRole('region', { name: '研究引用原文' }).waitFor();
  await page.getByText('來源連結研究筆記（0）', { exact: true }).click();
  await page.getByLabel('研究筆記內容', { exact: true }).fill('合成待解問題');
  await page.getByRole('button', { name: '使用目前引用', exact: true }).click();
  await page.getByRole('button', { name: '加入研究筆記', exact: true }).click();
  await page.getByText('來源連結研究筆記（1）', { exact: true }).waitFor();
  await page.getByRole('button', { name: '編輯研究筆記', exact: true }).click();
  await chooseAntdOption(page.getByRole('combobox', { name: '研究筆記類型', exact: true }), '待驗證假說');
  await page.getByLabel('研究筆記內容', { exact: true }).fill('合成假說，尚未證實');
  await page.getByRole('button', { name: '更新研究筆記', exact: true }).click();
  const [notesDownload] = await Promise.all([page.waitForEvent('download'),
    page.getByRole('button', { name: '下載研究筆記', exact: true }).click()]);
  const notesSaved = path.join(evidence, 'synthetic-research-notes.json');
  await notesDownload.saveAs(notesSaved);
  const notebook = JSON.parse(await readFile(notesSaved, 'utf8'));
  assert.equal(notebook.dataset_sha256, manifest.dataset_sha256);
  assert.equal(notebook.notes[0].kind, 'hypothesis');
  assert.equal(notebook.notes[0].text, '合成假說，尚未證實');
  assert.equal(notebook.notes[0].citation, reference);
  await page.getByRole('button', { name: '清除全部研究筆記', exact: true }).click();
  await page.getByLabel('選擇研究筆記檔', { exact: true }).setInputFiles(notesSaved);
  await page.getByText('來源連結研究筆記（1）', { exact: true }).waitFor();
  await page.getByRole('button', { name: '核對筆記來源', exact: true }).click();
  assert.ok((await page.getByRole('region', { name: '研究引用原文' }).innerText()).includes('1.00000000000000001'));
  await page.getByRole('button', { name: '刪除研究筆記', exact: true }).click();
  await page.getByText('來源連結研究筆記（0）', { exact: true }).waitFor();
  await page.getByLabel('選擇研究筆記檔', { exact: true }).setInputFiles({ name: 'synthetic-wrong-version.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...notebook, dataset_sha256: '0'.repeat(64) })) });
  await page.getByText('研究筆記格式、引用版本或容量不符；原有筆記未被取代。', { exact: true }).waitFor();
  await page.getByText('準備 AI 研究輸入', { exact: true }).click();
  await page.getByRole('button', { name: '加入目前引用至研究輸入', exact: true }).click();
  await page.getByLabel('研究問題', { exact: true }).fill('合成問題：保留原始數值');
  await page.getByRole('button', { name: '預覽研究輸入', exact: true }).click();
  assert.ok((await page.getByRole('region', { name: '研究輸入預覽' }).innerText()).includes('1.00000000000000001'));
  const evidenceDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載研究輸入', exact: true }).click();
  const evidenceFile = path.join(evidence, 'synthetic-research-evidence.json');
  await (await evidenceDownload).saveAs(evidenceFile);
  const payload = JSON.parse(await readFile(evidenceFile, 'utf8'));
  assert.equal(payload.evidence[0].citation, reference);
  assert.equal(payload.question, '合成問題：保留原始數值');
  const modelDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載本機模型請求', exact: true }).click();
  const requestFile = path.join(evidence, 'synthetic-model-request.json');
  await (await modelDownload).saveAs(requestFile);
  const requestBytes = await readFile(requestFile), modelRequest = JSON.parse(requestBytes);
  const taskID = modelRequest.response_format.json_schema.schema.properties.task_id.const;
  assert.deepEqual(modelRequest.response_format.json_schema.schema.properties.claims.items.properties.citations.items.enum, ['E1']);
  if (localRuntimeConfig) {
    const runtimePath = value => process.platform === 'win32' ? value.replace(/^([A-Za-z]):[\\/]/, (_, drive) => `/mnt/${drive.toLowerCase()}/`).replaceAll('\\', '/') : value;
    const cli = runtimePath(path.join(root, '.tools/build/healthbank-local-research'));
    const actualFile = path.resolve(evidence, 'actual-synthetic-model-result.json');
    const args = ['local-research', localRuntimeConfig, runtimePath(path.resolve(requestFile)), runtimePath(actualFile)];
    const { stdout, stderr } = await promisify(execFile)(process.platform === 'win32' ? 'wsl.exe' : cli,
      process.platform === 'win32' ? ['-d', 'Ubuntu', '--', cli, ...args] : args,
      { timeout: 240_000, maxBuffer: 64 * 1024, windowsHide: true });
    await writeFile(path.join(evidence, 'actual-cli-stdout.txt'), stdout);
    await writeFile(path.join(evidence, 'actual-cli-stderr.txt'), stderr);
    const actual = JSON.parse(await readFile(actualFile, 'utf8'));
    assert.equal(actual.request_sha256, createHash('sha256').update(requestBytes).digest('hex'));
    assert.equal(actual.status, 'unverified');
    await page.getByLabel('選擇本機研究結果檔', { exact: true }).setInputFiles(actualFile);
    await page.getByRole('region', { name: '待查核研究回答', exact: true }).waitFor();
    await page.getByRole('region', { name: '待查核研究回答', exact: true }).screenshot({ path: path.join(evidence, 'actual-synthetic-model-answer.png') });
  }
  const receipt = { schema: 'healthbank.local-research.v1', status: 'unverified', model: 'healthbank-local',
    binary_sha256: 'a'.repeat(64), model_sha256: 'b'.repeat(64), threads: 2, runtime_id: 'c'.repeat(64),
    request_sha256: createHash('sha256').update(requestBytes).digest('hex'), prompt_tokens: 511, context_tokens: 2048, output_tokens: 1024,
    response: { model: 'healthbank-local', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant',
      content: JSON.stringify({ task_id: taskID, claims: [{ text: '合成待查核解釋，不代表原始數值', citations: ['E1'] }], unknowns: ['合成未知事項'] }) } }] } };
  await page.getByLabel('選擇本機研究結果檔', { exact: true }).setInputFiles({ name: 'synthetic-model-result.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(receipt)) });
  const answerRegion = page.getByRole('region', { name: '待查核研究回答', exact: true });
  await answerRegion.waitFor();
  assert.ok((await answerRegion.innerText()).includes('模型回答：尚未驗證'));
  await answerRegion.getByText('固定快照原文與執行紀錄', { exact: true }).click();
  assert.ok((await answerRegion.innerText()).includes('1.00000000000000001'));
  await answerRegion.getByRole('button', { name: `核對回答來源：${reference}`, exact: true }).click();
  assert.ok((await page.getByRole('region', { name: '研究引用原文' }).innerText()).includes('1.00000000000000001'));
  await answerRegion.screenshot({ path: path.join(evidence, 'synthetic-local-research-answer.png') });
  await page.getByLabel('選擇本機研究結果檔', { exact: true }).setInputFiles({ name: 'synthetic-wrong-result.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...receipt, request_sha256: '0'.repeat(64) })) });
  await page.getByText('本機研究結果的版本、任務、請求雜湊或容量不符；未採用回答。', { exact: true }).waitFor();
  assert.equal(await answerRegion.count(), 0);
  await page.evaluate(() => {
    const original = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      const bytes = await original.call(this);
      await new Promise(resolve => { globalThis.__syntheticReleaseResearchRead = resolve; });
      return bytes;
    };
    globalThis.__syntheticRestoreResearchRead = () => { File.prototype.arrayBuffer = original; };
  });
  await page.getByLabel('選擇本機研究結果檔', { exact: true }).setInputFiles({ name: 'synthetic-delayed-result.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(receipt)) });
  await page.waitForFunction(() => typeof globalThis.__syntheticReleaseResearchRead === 'function');
  await page.getByLabel('研究問題', { exact: true }).fill('修改後問題');
  await page.evaluate(async () => {
    globalThis.__syntheticRestoreResearchRead(); globalThis.__syntheticReleaseResearchRead();
    delete globalThis.__syntheticRestoreResearchRead; delete globalThis.__syntheticReleaseResearchRead;
    await new Promise(resolve => globalThis.requestAnimationFrame(resolve));
  });
  assert.equal(await answerRegion.count(), 0, 'late result file must not restore a retired task');
  assert.equal(await page.getByRole('region', { name: '研究輸入預覽' }).count(), 0);
  await page.getByRole('button', { name: '預覽研究輸入', exact: true }).click();
  assert.equal(await page.getByLabel('選擇本機研究結果檔', { exact: true }).isDisabled(), true);
  assert.equal(requests.length, requestsBeforeResearchDownload, 'file research must not call application APIs');
  await page.getByRole('button', { name: '在本機執行研究', exact: true }).click();
  await answerRegion.getByText('合成本機 HTTP 待查核回答', { exact: true }).waitFor();
  await answerRegion.getByText('固定快照原文與執行紀錄', { exact: true }).click();
  assert.ok((await answerRegion.innerText()).includes('1.00000000000000001'));
  await answerRegion.screenshot({ path: path.join(evidence, 'synthetic-http-research-answer.png') });
  researchMode = 'held';
  const heldRun = once(server, 'research-held');
  await page.getByRole('button', { name: '在本機執行研究', exact: true }).click();
  await heldRun;
  const stoppedRun = page.waitForResponse(response => response.request().method() === 'DELETE' && response.url().endsWith('/api/research/run'));
  await page.getByRole('button', { name: '停止本機研究', exact: true }).click();
  await page.getByText('已停止接收研究回答；模型清理可能仍在進行。', { exact: true }).waitFor();
  await stoppedRun;
  assert.equal(researchCancels, 1);
  assert.equal(await answerRegion.count(), 0);
  const heldEdit = once(server, 'research-held');
  await page.getByRole('button', { name: '在本機執行研究', exact: true }).click();
  await heldEdit;
  const editCancel = page.waitForResponse(response => response.request().method() === 'DELETE' && response.url().endsWith('/api/research/run'));
  await page.getByLabel('研究問題', { exact: true }).fill('執行中修改問題');
  await editCancel;
  assert.equal(researchCancels, 2);
  assert.equal(await answerRegion.count(), 0);
  const requestsBeforeClear = requests.length;
  await page.getByRole('button', { name: '移除選取原文', exact: true }).click();
  assert.equal(await page.getByRole('region', { name: '研究輸入預覽' }).count(), 0);
  await page.getByRole('button', { name: '清除研究快照', exact: true }).click();
  await page.getByRole('button', { name: '下載研究引用索引', exact: true }).waitFor({ state: 'detached' });
  assert.equal(requests.length, requestsBeforeClear, 'clear must not call application APIs after research settled');
  assert.deepEqual(errors, []);
  await writeFile(path.join(evidence, 'summary.json'), JSON.stringify({ synthetic_only: true, backend_tested: false,
    actual_local_cli_tested: Boolean(localRuntimeConfig),
    browser: browser.version(), passed: true, checks: ['successful-selection', 'failed-refresh-retains-old', 'retained-download-roundtrip',
      'partial-result-view', 'mobile-width', 'cancellation', 'clear-during-refresh', 'laboratory-preview-before-commit',
      'laboratory-failure-retains-old', 'commit-response-loss-without-replay', 'expired-stage-keeps-current',
      'login-reads-overview-laboratory-after-cache-check', 'login-starts-no-source-reads', 'opening-a-source-reads-only-its-list',
      'storage-unavailable-login-reads-overview', 'corrupt-cache-preserved-without-official-reads',
      'cached-login-opens-saved-version-without-official-reads', 'cached-explicit-refresh-cancel-retains-exportable-originals',
      'cached-source-opens-saved-version-without-fetch', 'latest-list-replaces-saved-version-on-request',
      'other-profile-does-not-restore-first-cache', 'catalog-failure-visible-on-overview', 'catalog-retry-starts-no-source-reads',
      'advisor-reads-only-planned-source', 'advisor-device-local-answer-links-records',
      'research-index-binds-original-file',
      'research-index-download-and-clear-stay-local', 'research-reference-displays-exact-original',
      'research-reference-rejects-other-file-without-stale-preview', 'research-search-links-exact-original',
      'research-search-clears-old-results-and-reports-no-match', 'research-notes-edit-export-restore-delete',
      'research-notes-reject-other-file-version', 'research-evidence-download-and-stale-preview-clearing',
      'local-model-request-download', 'local-result-import-preserves-original-and-unverified-state',
      'local-result-rejects-wrong-request-without-stale-answer', 'research-input-edit-invalidates-model-task',
      'late-result-file-cannot-restore-retired-task', 'direct-local-http-answer-preserves-original',
      'direct-local-http-stop-cancels-task', 'direct-local-http-input-edit-cancels-task'], requests }, null, 2));
  console.log('Synthetic workspace refresh acceptance passed.');
} finally {
  await browser.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
}
