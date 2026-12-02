// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import type { createResearchAnswerTask } from './research-answer.ts';
import { researchModelRequest, RESEARCH_DEADLINE_MS } from './research-model.ts';
import { readLocalResearchResult, MAX_LOCAL_RESEARCH_RESULT_BYTES } from './research-result.ts';
import { parseStrictJSON } from './strict-json.ts';
import { isObject } from './model.ts';

type Task = ReturnType<typeof createResearchAnswerTask>;
interface Generation { readonly token: string; readonly signal: AbortSignal; isCurrent(): boolean }

async function bounded(response: Response, maximum: number, signal: AbortSignal): Promise<Uint8Array> {
  if (!response.body) throw new Error('本機研究服務沒有回傳內容。');
  const reader = response.body.getReader(), buffer = new Uint8Array(maximum);
  let length = 0;
  try {
    for (;;) {
      signal.throwIfAborted();
      const part = await reader.read();
      signal.throwIfAborted();
      if (part.done) return buffer.slice(0, length);
      if (part.value.byteLength > maximum - length) throw new Error('本機研究回應超過容量，未採用回答。');
      buffer.set(part.value, length); length += part.value.byteLength;
    }
  } finally { buffer.fill(0); await reader.cancel().catch(() => undefined); reader.releaseLock(); }
}

/** The device model could not fit this exact input; nothing was inferred or
 * truncated. Callers may build a smaller task and run it as a new task. */
export class ResearchContextError extends Error {
  constructor() { super('選取的資料超過本機模型可處理的長度；請減少選取資料。'); this.name = 'ResearchContextError'; }
}

/** The device deadline (ResearchDeadline) ended the run; nothing was adopted. */
export class ResearchTimeoutError extends Error {
  constructor() { super('本機研究已逾時，未採用回答。'); this.name = 'ResearchTimeoutError'; }
}

function errorCode(bytes: Uint8Array): string {
  try {
    const body = parseStrictJSON(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    return isObject(body) && isObject(body['error']) && typeof body['error']['code'] === 'string' ? body['error']['code'] : '';
  } catch { return ''; }
}

function httpFailure(status: number, code = ''): Error {
  if (status === 413 && code === 'research_context_insufficient') return new ResearchContextError();
  if (status === 504) return new ResearchTimeoutError();
  if (status === 401 || status === 403) return new Error('本機研究連線無法確認，請重新整理頁面後建立新研究。');
  if (status === 409) return new Error('研究仍在清理或連線已更換；請確認目前使用者後建立新研究。');
  if (status === 408 || status === 504) return new Error('本機研究已取消或逾時，未採用回答。');
  return new Error(`本機研究服務未完成要求（HTTP ${status}），未自動重送。`);
}

function devicePage(): URL | null {
  if (typeof location === 'undefined') return null;
  const page = new URL(location.href);
  return ['http:', 'https:'].includes(page.protocol) && ['localhost', '127.0.0.1', '[::1]'].includes(page.hostname) ? page : null;
}

/** True only on a device-local page whose service has the matching model
 * runtime enabled. Sends no research content; any failure means unavailable. */
export async function localResearchAvailable(token: string, signal: AbortSignal): Promise<boolean> {
  const page = devicePage();
  if (!page || !/^[a-f0-9]{64}$/.test(token)) return false;
  const response = await fetch(new URL('/api/research/capabilities', page.origin).href, {
    headers: { Accept: 'application/json', 'X-CSRF-Token': token }, credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal,
  });
  const bytes = await bounded(response, 4096, signal);
  if (!response.ok) return false;
  const available = parseStrictJSON(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  return isObject(available) && Object.keys(available).length === 3 && available['available'] === true &&
    available['model'] === 'healthbank-local' && available['schema'] === 'healthbank.local-research.v1';
}

/** One client per app; no arbitrary URL or remote deployment is accepted.
 * The origin check is a routing boundary, not physical-device attestation.
 * A cancelled fetch that ignores AbortSignal retains the local admission slot.
 */
export function createLocalResearchClient() {
  let active = false;
  const used = new WeakSet<Task>();
  return async (task: Task, session: Generation, signal: AbortSignal) => {
    signal.throwIfAborted(); task.signal.throwIfAborted(); session.signal.throwIfAborted();
    if (typeof location === 'undefined') throw new Error('本機研究需要目前頁面的來源資訊。');
    const page = new URL(location.href);
    if (!['http:', 'https:'].includes(page.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(page.hostname))
      throw new Error('此頁不是本機來源；請在自己的設備啟動本機模式，不會傳送研究原文。');
    if (active) throw new Error('前一項本機研究傳輸尚未結束，請稍後再試。');
    if (used.has(task)) throw new Error('研究任務已使用；重跑需建立新任務。');
    const token = session.token;
    if (!/^[a-f0-9]{64}$/.test(token) || !session.isCurrent()) throw new Error('目前連線無法確認，未傳送研究原文。');
    const deadline = new AbortController(), combined = AbortSignal.any([signal, task.signal, session.signal, deadline.signal]);
    const endpoint = new URL('/api/research/run', page.origin).href;
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': token };
    let posted = false, cancellation: Promise<void> | undefined;
    const sendCancel = async () => {
      const stop = AbortSignal.timeout(5000);
      const response = await fetch(endpoint, { method: 'DELETE', headers, credentials: 'same-origin', cache: 'no-store',
        redirect: 'error', signal: stop, body: JSON.stringify({ task_id: task.task_id }) });
      await bounded(response, 4096, stop);
    };
    let onAbort: () => void = () => undefined;
    const cancelled = new Promise<never>((_, reject) => {
      onAbort = () => {
        if (posted && !cancellation) cancellation = sendCancel().catch(() => undefined);
        task.cancel();
        reject(new DOMException('已停止接收研究回答；模型清理可能仍在進行。', 'AbortError'));
      };
      combined.addEventListener('abort', onAbort, { once: true });
    });
    const current = () => { combined.throwIfAborted(); if (!session.isCurrent()) throw new Error('連線已更換，未採用研究回答。'); };
    active = true; used.add(task);
    // Same bound as the device-local deadline (the server extends its connection
    // deadlines for this response), so a slow-but-valid CPU run is not cut short.
    const timer = setTimeout(() => deadline.abort(), RESEARCH_DEADLINE_MS);
    const pending = Promise.resolve().then(async () => {
      current();
      const capability = await fetch(new URL('/api/research/capabilities', page.origin).href, {
        headers, credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: combined,
      });
      const capabilityBytes = await bounded(capability, 4096, combined);
      current();
      if (!capability.ok) throw httpFailure(capability.status);
      const available = parseStrictJSON(new TextDecoder('utf-8', { fatal: true }).decode(capabilityBytes));
      if (!isObject(available) || Object.keys(available).length !== 3 || available['available'] !== true ||
        available['model'] !== 'healthbank-local' || available['schema'] !== 'healthbank.local-research.v1')
        throw new Error('此本機服務尚未啟用相符的研究功能，未傳送研究原文。');
      current();
      const body = researchModelRequest(task, 'healthbank-local');
      posted = true;
      const response = await fetch(endpoint, { method: 'POST', headers, body, credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: combined });
      const bytes = await bounded(response, response.ok ? MAX_LOCAL_RESEARCH_RESULT_BYTES : 4096, combined);
      posted = false;
      current();
      if (!response.ok) throw httpFailure(response.status, errorCode(bytes));
      const result = await readLocalResearchResult(task, bytes);
      current();
      return result;
    }).catch((failure: unknown) => {
      if (posted && !cancellation) cancellation = sendCancel().catch(() => undefined);
      throw failure;
    }).finally(async () => { await cancellation; active = false; });
    try { return await Promise.race([pending, cancelled]); }
    catch (failure) { task.cancel(); throw failure; }
    finally { clearTimeout(timer); combined.removeEventListener('abort', onAbort); }
  };
}

export const runLocalResearch = createLocalResearchClient();
