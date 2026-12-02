// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Synthetic test credentials, endpoints and streams; never contact a provider.
import { DEFAULT_ADVISOR_MODEL } from '../../src/advisor-routing.ts';
export const syntheticKey = 'sk-or-v1-SYNTHETIC-DO-NOT-USE-0000000000000000';
export async function accountAttestation(key = syntheticKey) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return { kind: 'user-confirmed', keyHash: Array.from(hash, value => value.toString(16).padStart(2, '0')).join(''), confirmedAt: new Date().toISOString(),
    checks: { inputOutputLoggingOff: true, inputsOutputsUseOff: true, broadcastOff: true } };
}
export const catalog = () => ({ data: [{ model_id: DEFAULT_ADVISOR_MODEL, tag: 'synthetic/strict', status: 0, service_tier: null, safety_retention: false,
  supported_parameters: ['tools', 'tool_choice', 'structured_outputs', 'max_tokens', 'reasoning'] }] });
export const json = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
export function stream(calls, options = {}) {
  const chunks = calls.map((call, index) => ({ choices: [{ index: 0, delta: { tool_calls: [{ index, id: call.id, type: 'function', function: { name: call.name, arguments: call.arguments } }] }, finish_reason: null }] }));
  if (options.content) chunks.push({ choices: [{ index: 0, delta: { content: options.content }, finish_reason: null }] });
  chunks.push({ choices: [{ index: 0, delta: {}, finish_reason: options.finish ?? 'tool_calls' }] });
  return new Response(chunks.map(chunk => `data: ${JSON.stringify(chunk)}\r\n\r\n`).join('') + (options.partial ? '' : 'data: [DONE]\r\n\r\n'), { headers: { 'content-type': 'text/event-stream' } });
}
export function routerFetch(turns = [], requests = [], overrides = {}) {
  return async (url, init = {}) => {
    requests.push({ url, ...init });
    if (url.endsWith('auth/keys')) return json({ key: syntheticKey });
    if (url.endsWith('/key')) return json({ data: { is_management_key: false, is_provisioning_key: false, limit: 0.01, limit_remaining: 0.01, limit_reset: null, expires_at: new Date(Date.now() + 3_500_000).toISOString(), ...overrides } });
    if (url.endsWith('/endpoints/zdr')) return json(catalog());
    if (url.endsWith('chat/completions')) return turns.shift() ?? stream([], { partial: true });
    throw new Error('unexpected network target');
  };
}
export async function connect(connection) {
  const url = new URL(await connection.begin('https://healthbank.invalid/'));
  await connection.accept('SYNTHETIC_CODE', url.searchParams.get('state'), 'https://healthbank.invalid', new AbortController().signal);
  return url;
}
