// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Synthetic API keys and mocked WebAuthn only. No live completions or credentials.
import assert from 'node:assert/strict';
import test from 'node:test';
import { OpenRouterConnection, readToolStream, b64, handleAdvisorCallback } from '../src/advisor-provider.ts';
import { verifyAdvisorRouting, DEFAULT_ADVISOR_MODEL } from '../src/advisor-routing.ts';
import { AdvisorPasskeyVault } from '../src/advisor-vault.ts';
import { AdvisorOperators } from '../src/advisor-operators.ts';
import { AdvisorOutbound } from '../src/advisor-outbound.ts';
import { createAdvisorExecutor } from '../src/advisor-executor.ts';
import { dataset, filter, native, question } from './fixtures/advisor.mjs';
import { syntheticKey, catalog, stream, routerFetch, connect, accountAttestation } from './fixtures/advisor-provider.mjs';

const signal = () => new AbortController().signal;

test('PKCE uses fresh S256/state, smallest positive cent limit and shortest expiry, no verifier in URL', async () => {
  const requests = [], connection = new OpenRouterConnection(routerFetch([], requests)), url = await connect(connection);
  assert.equal(url.searchParams.get('expiration'), '1-hour'); assert.equal(url.searchParams.get('limit'), '0.01');
  const exchange = JSON.parse(requests[0].body);
  assert.ok(!url.href.includes(exchange.code_verifier));
  assert.equal(b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(exchange.code_verifier)))), url.searchParams.get('code_challenge'));
  assert.equal(connection.hasKey(), true); assert.equal(connection.state, 'connected');
  await assert.rejects(() => connection.accept('SYNTHETIC_CODE', url.searchParams.get('state'), 'https://healthbank.invalid', signal()), /auth_required/);
  const next = new URL(await connection.begin('https://healthbank.invalid/')); assert.notEqual(next.searchParams.get('state'), url.searchParams.get('state'));
  assert.ok(connection.disconnect().startsWith('https://openrouter.ai/keys/')); assert.equal(connection.hasKey(), false);
});
for (const [label, override] of [['unlimited', { limit: null }], ['larger budget', { limit: 1 }], ['no expiry', { expires_at: null }], ['long expiry', { expires_at: '2200-01-01T00:00:00Z' }], ['resetting budget', { limit_reset: 'daily' }], ['management key', { is_management_key: true }], ['empty credits', { limit_remaining: 0 }]]) {
  test(`PKCE rejects user-edited ${label} instead of trusting prefills`, async () => {
    const connection = new OpenRouterConnection(routerFetch([], [], override)); await assert.rejects(() => connect(connection), /auth_required/); assert.equal(connection.hasKey(), false);
  });
}
test('PKCE wrong state, origin, expired flow, cancel and late key cannot overwrite connection', async () => {
  let clock = 0; const connection = new OpenRouterConnection(routerFetch(), () => clock);
  let url = new URL(await connection.begin('https://healthbank.invalid/'));
  await assert.rejects(() => connection.accept('CODE', 'wrong', 'https://healthbank.invalid', signal()), /auth_required/);
  url = new URL(await connection.begin('https://healthbank.invalid/')); clock = 600001;
  await assert.rejects(() => connection.accept('CODE', url.searchParams.get('state'), 'https://healthbank.invalid', signal()), /auth_required/);
  url = new URL(await connection.begin('https://healthbank.invalid/')); connection.cancel();
  await assert.rejects(() => connection.accept('CODE', url.searchParams.get('state'), 'https://healthbank.invalid', signal()), /auth_required/);
  url = new URL(await connection.begin('https://healthbank.invalid/'));
  await assert.rejects(() => connection.accept('CODE', url.searchParams.get('state'), 'https://evil.invalid', signal()), /auth_required/);
  for (const bad of ['http://healthbank.invalid/', 'https://healthbank.invalid/?key=x', 'https://u:p@healthbank.invalid/']) await assert.rejects(() => connection.begin(bad), /invalid_call/);
});
test('callback URL is scrubbed before posting code and does not boot normal app', () => {
  const actions = [], target = { location: { href: 'https://healthbank.invalid/?advisor_oauth=1&code=CODE&state=STATE' },
    document: { getElementById: () => null },
    history: { replaceState: (...args) => actions.push(['clean', ...args]) }, opener: { postMessage: (...args) => actions.push(['post', ...args]) }, close: () => actions.push(['close']) };
  assert.equal(handleAdvisorCallback(target), true); assert.equal(actions[0][0], 'clean'); assert.equal(actions[0][3], '/');
  assert.deepEqual(actions[1][1], { type: 'healthbank.openrouter.callback', code: 'CODE', state: 'STATE' }); assert.equal(actions[1][2], 'https://healthbank.invalid');
});
test('strict ZDR refuses missing/true safety retention, unknown policy, base provider slugs and missing schema support', () => {
  assert.deepEqual(verifyAdvisorRouting(catalog(), DEFAULT_ADVISOR_MODEL).tags, ['synthetic/strict']);
  for (const changes of [{ safety_retention: true }, { safety_retention: undefined }, { tag: 'synthetic' }, { supported_parameters: ['tools'] }, { status: 1 }]) {
    const value = catalog(); Object.assign(value.data[0], changes); assert.throws(() => verifyAdvisorRouting(value, DEFAULT_ADVISOR_MODEL), /zdr_unavailable/);
  }
  const value = catalog(); value.data.push({ ...value.data[0], tag: 'synthetic/fast', service_tier: 'priority' });
  assert.deepEqual(verifyAdvisorRouting(value, DEFAULT_ADVISOR_MODEL).tags, ['synthetic/fast']);
});
test('native stream assembles parallel fragmented calls and rejects prose, reasoning, truncation and malformed SSE', async () => {
  const call = native('C1', 'summary', { filter: filter(), op: 'mean', period_days: null });
  assert.deepEqual(await readToolStream(stream([call]), signal()), { tool_calls: [call] });
  for (const response of [stream([call], { content: '停藥' }), stream([call], { partial: true }), stream([call], { finish: 'length' }), new Response('data: not-json\n\n')]) await assert.rejects(() => readToolStream(response, signal()));
  const wire = `data: ${JSON.stringify({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: 'C1', function: { name: 'finish', arguments: '{' } }] }, finish_reason: null }] })}\r\n\r\n` +
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: '}' } }] }, finish_reason: 'tool_calls' }] })}\r\n\r\ndata: [DONE]\r\n\r\n`;
  const encoded = new TextEncoder().encode(wire), fragments = new ReadableStream({ start(controller) { for (const byte of encoded) controller.enqueue(Uint8Array.of(byte)); controller.close(); } });
  assert.deepEqual(await readToolStream(new Response(fragments), signal()), { tool_calls: [{ id: 'C1', name: 'finish', arguments: '{}' }] });
});
for (const [status, code] of [[401, 'auth_required'], [402, 'quota'], [429, 'rate_limited'], [403, 'provider_refusal'], [503, 'zdr_unavailable']]) test(`transport maps ${status} without exposing raw body`, async () => {
  const base = routerFetch(), connection = new OpenRouterConnection((url, init) => url.endsWith('chat/completions') ? Promise.resolve(new Response('SYNTHETIC_SECRET', { status })) : base(url, init));
  await connect(connection); const route = await connection.routing(DEFAULT_ADVISOR_MODEL, signal()), data = dataset(), ops = new AdvisorOperators(data, '2024-01-05');
  const policy = { ...question().policy, mode: 'openrouter', accountAttestation: await accountAttestation(), routing: route, upstreams: route.tags.map(id => ({ id, retention: 'zdr' })) };
  const payload = new AdvisorOutbound(ops, data, 'LDL平均', 'comparisons', policy).build();
  await assert.rejects(() => connection.model(route).next(payload, signal()), new RegExp(code));
  await assert.rejects(() => connection.model(route).next({ body: payload.body }, signal()), /zdr_unavailable/);
});
test('provider-native mock loop executes cited facts through the actual outbound gate', async () => {
  const turns = [stream([native('C1', 'summary', { filter: filter(), op: 'mean', period_days: null })]), stream([native('C2', 'finish', { result_ids: ['R2'], layout_enum: 'summary', status: 'ok' })])];
  const requests = [], connection = new OpenRouterConnection(routerFetch(turns, requests)); await connect(connection);
  const route = await connection.routing(DEFAULT_ADVISOR_MODEL, signal());
  const result = await createAdvisorExecutor(connection.model(route))(question({ policy: { ...question().policy, mode: 'openrouter', accountAttestation: await accountAttestation(), routing: route, upstreams: route.tags.map(id => ({ id, retention: 'zdr' })) } }));
  assert.equal(result.report.complete, true); assert.equal(result.report.results[0].value.numerator, '130');
  const body = JSON.parse(requests.find(request => request.url.endsWith('chat/completions')).body);
  assert.deepEqual(body.reasoning, { enabled: false, effort: 'low' }); assert.equal(body.provider.zdr, true); assert.equal(body.provider.allow_fallbacks, false);
  assert.equal(body.provider.data_collection, 'deny'); assert.deepEqual(body.provider.only, ['synthetic/strict']);
  assert.equal(body.tool_choice, 'required');
});

test('approved payload must bind the user attestation to the currently held key', async () => {
  const requests = [], connection = new OpenRouterConnection(routerFetch([], requests)); await connect(connection);
  const route = await connection.routing(DEFAULT_ADVISOR_MODEL, signal()), data = dataset(), ops = new AdvisorOperators(data, '2024-01-05');
  const payload = new AdvisorOutbound(ops, data, 'LDL平均', 'comparisons', { ...question().policy, mode: 'openrouter',
    accountAttestation: await accountAttestation('SYNTHETIC-DIFFERENT-KEY'), routing: route, upstreams: route.tags.map(id => ({ id, retention: 'zdr' })) }).build();
  await assert.rejects(() => connection.model(route).next(payload, signal()), /privacy_attestation_required/);
  assert.equal(requests.some(request => request.url.endsWith('chat/completions')), false);
});

function passkeyMock({ unsupported = false, uv = true } = {}) {
  const id = Uint8Array.of(1, 2, 3), secret = new Uint8Array(32).fill(7); let gets = 0;
  const credential = response => ({ id: b64(id), type: 'public-key', rawId: id.buffer, response,
    getClientExtensionResults: () => ({ prf: unsupported ? { enabled: false } : { enabled: true, results: { first: secret.slice().buffer } } }) });
  return { get gets() { return gets; }, async create() { return credential({}); }, async get(options) {
    gets++; const auth = new Uint8Array(37); auth.set(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('healthbank.invalid')))); auth[32] = uv ? 5 : 1;
    return credential({ authenticatorData: auth.buffer, clientDataJSON: new TextEncoder().encode(JSON.stringify({ type: 'webauthn.get', challenge: b64(options.publicKey.challenge), origin: 'https://healthbank.invalid', crossOrigin: false })).buffer });
  } };
}
test('PRF vault persists ciphertext only; reload requires UV and derives non-persisted key', async () => {
  const previous = globalThis.PublicKeyCredential; globalThis.PublicKeyCredential = class {};
  try {
    const port = passkeyMock(), profile = 'a'.repeat(64), held = { key: syntheticKey, expiresAt: Date.now() + 100000, revokeURL: `https://openrouter.ai/keys/${'b'.repeat(64)}` };
    const first = new AdvisorPasskeyVault('https://healthbank.invalid', profile, port), envelope = await first.seal(held, signal());
    assert.equal(first.state, 'unlocked'); assert.ok(!JSON.stringify(envelope).includes(syntheticKey)); assert.ok(!Object.hasOwn(envelope, 'key')); assert.ok(!Object.hasOwn(envelope, 'prf'));
    const next = new AdvisorPasskeyVault('https://healthbank.invalid', profile, port); assert.equal(next.state, 'locked');
    assert.deepEqual(await next.open(envelope, signal()), held); assert.equal(port.gets, 2);
    const bad = { ...envelope, iv: b64(new Uint8Array(12).fill(42)) }; await assert.rejects(() => next.open(bad, signal()));
    await assert.rejects(() => new AdvisorPasskeyVault('https://healthbank.invalid', 'c'.repeat(64), port).open(envelope, signal()));
    await assert.rejects(() => new AdvisorPasskeyVault('https://healthbank.invalid', profile, passkeyMock({ uv: false })).open(envelope, signal()), /auth_required/);
  } finally { globalThis.PublicKeyCredential = previous; }
});
test('unsupported PRF and cancelled ceremonies never silently persist a weaker vault', async () => {
  const previous = globalThis.PublicKeyCredential; globalThis.PublicKeyCredential = class {};
  try {
    const vault = new AdvisorPasskeyVault('https://healthbank.invalid', 'a'.repeat(64), passkeyMock({ unsupported: true }));
    await assert.rejects(() => vault.seal({ key: syntheticKey, expiresAt: 1, revokeURL: '' }, signal()), /unsupported/); assert.equal(vault.state, 'unsupported');
    const controller = new AbortController(); controller.abort();
    await assert.rejects(() => new AdvisorPasskeyVault('https://healthbank.invalid', 'a'.repeat(64), passkeyMock()).seal({}, controller.signal));
  } finally { globalThis.PublicKeyCredential = previous; }
});
