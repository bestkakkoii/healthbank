// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { AdvisorFault } from './advisor-operators.ts';
import { approvedRouting, approvedAttestation, isApprovedPayload } from './advisor-outbound.ts';
import { DEFAULT_ADVISOR_MODEL, object, verifyAdvisorRouting } from './advisor-routing.ts';
import { parseStrictJSON } from './strict-json.ts';
import type { AdvisorRouting } from './advisor-routing.ts';
import type { ApprovedPayload, NativeCall } from './advisor-outbound.ts';

const ORIGIN = 'https://openrouter.ai';
const encoder = new TextEncoder();
export const KEY_LIMIT_USD = 0.01;
export const KEY_EXPIRATION = '1-hour';
export const REVOKE_TEXT = '本機移除不會撤銷 OpenRouter key。請在官方金鑰頁檢查 Healthbank 項目並撤銷；移除通行密鑰請使用裝置的密碼／通行密鑰設定。';
export const RETENTION_DISCLOSURE = '問題、工具規格與去識別的精簡健康資料會由瀏覽器直接送至 OpenRouter 與限定零資料保存的上游，費用由自己的額度支付。上游不例行保存內容或訓練；OpenRouter 帳戶的內容記錄、資料使用與 Broadcast 必須由您確認關閉，本站無法查核。依法與 CSAM 安全處理及計費 metadata 仍有例外。健康數值不是匿名資料。';
export type ConnectionState = 'disconnected' | 'authorizing' | 'exchanging' | 'verifying' | 'connected' | 'reconnect' | 'error';
export interface HeldCredential { key: string; expiresAt: number; revokeURL: string }
export const b64 = (bytes: Uint8Array): string => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
export function unb64(text: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]{1,4096}$/u.test(text)) throw new AdvisorFault('invalid_call');
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
}
export const random = (): Uint8Array<ArrayBuffer> => crypto.getRandomValues(new Uint8Array(32));
export async function keyURL(key: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(key)));
  return `${ORIGIN}/keys/${Array.from(hash, value => value.toString(16).padStart(2, '0')).join('')}`;
}
export function statusError(status: number): AdvisorFault {
  return new AdvisorFault(status === 401 ? 'auth_required' : status === 402 ? 'quota' : status === 429 ? 'rate_limited' : status === 403 ? 'provider_refusal' : status === 404 || status === 503 ? 'zdr_unavailable' : 'network');
}
export async function limitedText(response: Response, signal: AbortSignal, max = 2 * 1024 * 1024): Promise<string> {
  if (!response.body) throw new AdvisorFault('network');
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, text = '';
  const cancel = (): void => { void reader.cancel().catch(() => undefined); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    for (;;) {
      signal.throwIfAborted(); const chunk = await reader.read(); signal.throwIfAborted();
      if (chunk.done) break;
      bytes += chunk.value.byteLength; if (bytes > max) throw new AdvisorFault('budget_exceeded');
      text += decoder.decode(chunk.value, { stream: true });
    }
    return text + decoder.decode();
  } finally { signal.removeEventListener('abort', cancel); await reader.cancel().catch(() => undefined); reader.releaseLock(); }
}
export class OpenRouterConnection {
  #held: HeldCredential | null = null;
  #pending: { state: string; verifier: string; created: number; callback: string } | null = null;
  #epoch = 0;
  #busy = false;
  #revokeURL = `${ORIGIN}/keys`;
  state: ConnectionState = 'disconnected';
  readonly fetcher: typeof fetch;
  readonly now: () => number;
  constructor(fetcher: typeof fetch = fetch, now: () => number = Date.now) { this.fetcher = fetcher; this.now = now; }
  hasKey(): boolean {
    if (this.#held && this.#held.expiresAt <= this.now()) this.disconnect();
    if (!this.#held && this.state === 'connected') this.state = 'reconnect';
    return this.#held !== null;
  }
  isBusy(): boolean { return this.#busy; }
  revokeURL(): string { return this.#held?.revokeURL ?? this.#revokeURL; }
  disconnect(): string {
    const url = this.revokeURL(); this.#revokeURL = url;
    this.#epoch++; this.#held = null; this.#pending = null; this.state = 'reconnect'; return url;
  }
  cancel(): void { this.#epoch++; this.#pending = null; this.state = this.#held ? 'connected' : 'reconnect'; }
  async begin(callback: string): Promise<string> {
    const url = new URL(callback);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)) || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new AdvisorFault('invalid_call');
    const epoch = ++this.#epoch, verifier = b64(random()), state = b64(random());
    const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(verifier))));
    if (epoch !== this.#epoch) throw new AdvisorFault('cancelled');
    this.#pending = { state, verifier, created: this.now(), callback: url.href }; this.state = 'authorizing';
    const auth = new URL('/auth', ORIGIN);
    Object.entries({ callback_url: `${url.href}?advisor_oauth=1`, code_challenge: challenge, code_challenge_method: 'S256', state,
      key_label: 'Healthbank short session', limit: '0.01', expiration: KEY_EXPIRATION }).forEach(([key, value]) => auth.searchParams.set(key, value));
    return auth.href;
  }
  async #json(path: string, signal: AbortSignal, init: RequestInit = {}, key?: string): Promise<unknown> {
    signal.throwIfAborted(); const controller = new AbortController(), abort = (): void => { controller.abort(); };
    signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, 10_000);
    try {
    let response: Response;
    try { response = await this.fetcher(`${ORIGIN}/api/v1/${path}`, { ...init, credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller.signal,
      headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(key ? { Authorization: `Bearer ${key}` } : {}) } }); }
    catch { signal.throwIfAborted(); throw new AdvisorFault(controller.signal.aborted ? 'budget_exceeded' : 'network'); }
    if (!response.ok) { void response.body?.cancel().catch(() => undefined); throw statusError(response.status); }
    return parseStrictJSON(await limitedText(response, controller.signal, path === 'endpoints/zdr' ? 16 * 1024 * 1024 : 64 * 1024));
    } finally { clearTimeout(timer); signal.removeEventListener('abort', abort); }
  }
  async #verify(key: string, signal: AbortSignal): Promise<HeldCredential> {
    if (!/^sk-or-v1-[A-Za-z0-9_-]{16,256}$/u.test(key)) throw new AdvisorFault('auth_required');
    const response = await this.#json('key', signal, {}, key), data = object(response) ? response['data'] : null;
    const expires = object(data) && typeof data['expires_at'] === 'string' ? Date.parse(data['expires_at']) : NaN;
    if (!object(data) || data['is_management_key'] !== false || data['is_provisioning_key'] !== false || typeof data['limit'] !== 'number' || data['limit'] <= 0 || data['limit'] > KEY_LIMIT_USD || data['limit_reset'] !== null ||
      typeof data['limit_remaining'] !== 'number' || data['limit_remaining'] <= 0 || !Number.isFinite(expires) || expires <= this.now() || expires > this.now() + 3_660_000) throw new AdvisorFault('auth_required');
    return { key, expiresAt: expires, revokeURL: await keyURL(key) };
  }
  async accept(code: string, state: string, callbackOrigin: string, signal: AbortSignal): Promise<void> {
    const pending = this.#pending; this.#pending = null; // Single-use even on network failure.
    if (!pending || pending.state !== state || new URL(pending.callback).origin !== callbackOrigin || this.now() - pending.created > 600_000 || !/^[A-Za-z0-9_-]{1,2048}$/u.test(code)) throw new AdvisorFault('auth_required');
    const epoch = this.#epoch; this.state = 'exchanging';
    try {
      const result = await this.#json('auth/keys', signal, { method: 'POST', body: JSON.stringify({ code, code_verifier: pending.verifier, code_challenge_method: 'S256' }) });
      if (!object(result) || typeof result['key'] !== 'string') throw new AdvisorFault('auth_required');
      this.#revokeURL = await keyURL(result['key']);
      this.state = 'verifying'; const held = await this.#verify(result['key'], signal);
      signal.throwIfAborted(); if (epoch !== this.#epoch) throw new AdvisorFault('cancelled');
      this.#held = held; this.state = 'connected';
    } catch (error) { if (epoch === this.#epoch) this.state = this.#held ? 'connected' : 'reconnect'; throw error; }
  }
  async restore(held: HeldCredential, signal: AbortSignal): Promise<void> {
    const epoch = ++this.#epoch, verified = await this.#verify(held.key, signal); signal.throwIfAborted();
    if (epoch !== this.#epoch) throw new AdvisorFault('cancelled'); this.#held = verified; this.state = 'connected';
  }
  /** For user-verified local vault encryption only; never exposed by the facade. */
  forVault(): HeldCredential { if (!this.hasKey() || !this.#held) throw new AdvisorFault('auth_required'); return { ...this.#held }; }
  async routing(model = DEFAULT_ADVISOR_MODEL, signal: AbortSignal): Promise<AdvisorRouting> {
    if (!this.hasKey()) throw new AdvisorFault('auth_required');
    return verifyAdvisorRouting(await this.#json('endpoints/zdr', signal), model, this.now());
  }
  model(routing: AdvisorRouting) {
    const epoch = this.#epoch;
    return { kind: 'openrouter' as const, next: async (payload: ApprovedPayload, signal: AbortSignal): Promise<unknown> => {
      signal.throwIfAborted();
      if (!this.hasKey() || !this.#held || epoch !== this.#epoch) throw new AdvisorFault('auth_required');
      if (!isApprovedPayload(payload) || approvedRouting(payload) !== routing || routing.expiresAt <= this.now()) throw new AdvisorFault('zdr_unavailable');
      if (approvedAttestation(payload)?.keyHash !== this.#held.revokeURL.split('/').at(-1)) throw new AdvisorFault('privacy_attestation_required');
      if (this.#busy) throw new AdvisorFault('unavailable');
      this.#busy = true;
      try {
      const key = this.#held.key;
      let response: Response;
      try { response = await this.fetcher(`${ORIGIN}/api/v1/chat/completions`, { method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: payload.body }); }
      catch { signal.throwIfAborted(); throw new AdvisorFault('network'); }
      if (!response.ok) { void response.body?.cancel(); throw statusError(response.status); }
      if (!response.headers.get('content-type')?.includes('text/event-stream')) { void response.body?.cancel(); throw new AdvisorFault('invalid_call'); }
      const answer = await readToolStream(response, signal);
      if (epoch !== this.#epoch || !this.hasKey()) throw new AdvisorFault('auth_required'); return answer;
      } finally { this.#busy = false; }
    } };
  }
}

/** Bounded SSE assembly. No partial call is executable; content/reasoning/refusal never reaches UI. */
export async function readToolStream(response: Response, signal: AbortSignal): Promise<{ tool_calls: NativeCall[] }> {
  if (!response.body) throw new AdvisorFault('network');
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  const calls = new Map<number, NativeCall>(), flags = new Set<'done' | 'finished'>(); let buffer = '', bytes = 0;
  const cancel = (): void => { void reader.cancel().catch(() => undefined); }; signal.addEventListener('abort', cancel, { once: true });
  const event = (block: string): void => {
    const data = block.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
    if (!data) return;
    if (data === '[DONE]') { flags.add('done'); return; }
    if (flags.has('done')) throw new AdvisorFault('invalid_call');
    const value = parseStrictJSON(data); if (!object(value) || value['error']) throw new AdvisorFault('provider_refusal');
    if (!Array.isArray(value['choices'])) throw new AdvisorFault('invalid_call');
    if (!value['choices'].length) return; // Usage-only frame.
    if (value['choices'].length !== 1) throw new AdvisorFault('invalid_call');
    const choice: unknown = value['choices'][0]; if (!object(choice) || choice['index'] !== 0 || !object(choice['delta'])) throw new AdvisorFault('invalid_call');
    const delta = choice['delta'];
    if (Object.keys(delta).some(key => !['role', 'tool_calls', 'content', 'refusal', 'reasoning', 'reasoning_content', 'reasoning_details'].includes(key)) || delta['role'] !== undefined && delta['role'] !== 'assistant') throw new AdvisorFault('invalid_call');
    if (['content', 'refusal', 'reasoning', 'reasoning_content', 'reasoning_details'].some(key => delta[key] !== undefined && delta[key] !== null && delta[key] !== '' && !(Array.isArray(delta[key]) && delta[key].length === 0))) throw new AdvisorFault('provider_refusal');
    if (choice['finish_reason'] !== null && choice['finish_reason'] !== undefined) { if (choice['finish_reason'] !== 'tool_calls') throw new AdvisorFault('invalid_call'); flags.add('finished'); }
    if (delta['tool_calls'] !== undefined) {
      if (!Array.isArray(delta['tool_calls']) || delta['tool_calls'].length > 4) throw new AdvisorFault('invalid_call');
      for (const item of delta['tool_calls'] as unknown[]) {
        if (!object(item) || !Number.isInteger(item['index']) || typeof item['index'] !== 'number' || item['index'] < 0 || item['index'] > 3 || item['type'] !== undefined && item['type'] !== 'function') throw new AdvisorFault('invalid_call');
        const call = calls.get(item['index']) ?? { id: '', name: '', arguments: '' }, fn = item['function'];
        if (item['id'] !== undefined) { if (typeof item['id'] !== 'string' || call.id) throw new AdvisorFault('invalid_call'); call.id = item['id']; }
        if (fn !== undefined) {
          if (!object(fn) || Object.keys(fn).some(key => !['name', 'arguments'].includes(key))) throw new AdvisorFault('invalid_call');
          for (const key of ['name', 'arguments'] as const) if (fn[key] !== undefined) { if (typeof fn[key] !== 'string') throw new AdvisorFault('invalid_call'); call[key] += fn[key]; }
        }
        if (call.arguments.length > 8192 || call.name.length > 40 || call.id.length > 64) throw new AdvisorFault('budget_exceeded');
        calls.set(item['index'], call);
      }
    }
  };
  try {
    for (;;) {
      signal.throwIfAborted(); const chunk = await reader.read(); signal.throwIfAborted(); if (chunk.done) break;
      bytes += chunk.value.byteLength; if (bytes > 256 * 1024) throw new AdvisorFault('budget_exceeded');
      buffer = (buffer + decoder.decode(chunk.value, { stream: true })).replaceAll('\r\n', '\n');
      let boundary = buffer.indexOf('\n\n');
      while (boundary >= 0) { event(buffer.slice(0, boundary)); buffer = buffer.slice(boundary + 2); boundary = buffer.indexOf('\n\n'); }
    }
    buffer += decoder.decode(); if (buffer.trim()) event(buffer);
    if (!flags.has('done') || !flags.has('finished') || !calls.size || [...calls.keys()].some((value, index) => value !== index) || [...calls.values()].some(call => !call.id || !call.name || !call.arguments)) throw new AdvisorFault('invalid_call');
    return { tool_calls: [...calls.values()] };
  } finally { signal.removeEventListener('abort', cancel); await reader.cancel().catch(() => undefined); reader.releaseLock(); }
}

/** Callback SPA entrypoint: remove URL secrets before React/API boot; return only the code to its exact opener. */
export function handleAdvisorCallback(target: Window = window): boolean {
  const url = new URL(target.location.href); if (url.searchParams.get('advisor_oauth') !== '1') return false;
  const code = url.searchParams.getAll('code'), state = url.searchParams.getAll('state');
  target.history.replaceState(null, '', url.pathname);
  const opener = target.opener as Window | null;
  if (opener && code.length === 1 && state.length === 1 && code[0] && state[0])
    opener.postMessage({ type: 'healthbank.openrouter.callback', code: code[0], state: state[0] }, url.origin);
  else if (opener) opener.postMessage({ type: 'healthbank.openrouter.callback', error: 'denied' }, url.origin);
  const root = target.document.getElementById('root'); if (root) root.textContent = '授權已返回原分頁；若沒有返回，請回到 Healthbank 重新連線。';
  target.close(); return true;
}
