// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { isObject } from './model.ts';
import { parseStrictJSON } from './strict-json.ts';
import { RESEARCH_OUTPUT_TOKENS, type ResearchContext, type ResearchContextInspector, type ResearchTransport } from './research-model.ts';

type Endpoint = '/apply-template' | '/tokenize' | '/slots' | '/v1/chat/completions';
export type OwnedLlamaRequest = (path: Endpoint, body: string | undefined, signal: AbortSignal) => Promise<string>;
async function digest(request: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(request));
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('');
}

/** For one exclusively owned, fixed-model llama.cpp process with one slot.
 * The owner supplies authenticated loopback I/O and invalidates assertCurrent
 * when that process exits or changes. It must disable context shifting and
 * enforce response limits while reading, rather than after buffering.
 */
export function createOwnedLlamaAdapter(model: string, runtimeID: string, assertCurrent: () => void, request: OwnedLlamaRequest) {
  function current(signal: AbortSignal) { signal.throwIfAborted(); assertCurrent(); }
  async function json(path: Endpoint, body: string | undefined, signal: AbortSignal): Promise<unknown> {
    current(signal);
    const response = await request(path, body, signal);
    current(signal);
    if (response.length > 1024 * 1024 || new TextEncoder().encode(response).length > 1024 * 1024)
      throw new Error('模型預檢回應超過容量。');
    return parseStrictJSON(response);
  }
  async function contextSize(signal: AbortSignal): Promise<number> {
    const slots = await json('/slots', undefined, signal);
    const slot: unknown = Array.isArray(slots) && slots.length === 1 ? slots[0] : null;
    if (!isObject(slot) || slot['is_processing'] !== false || typeof slot['n_ctx'] !== 'number' ||
      !Number.isSafeInteger(slot['n_ctx']) || slot['n_ctx'] <= 0) throw new Error('模型執行個體忙碌或容量無法確認。');
    return slot['n_ctx'];
  }
  const inspectContext: ResearchContextInspector = async (input, signal) => {
    current(signal);
    const body = parseStrictJSON(input);
    if (!isObject(body) || body['model'] !== model || body['max_tokens'] !== RESEARCH_OUTPUT_TOKENS)
      throw new Error('模型預檢請求不符。');
    const context = await contextSize(signal);
    const formatted = await json('/apply-template', input, signal);
    if (!isObject(formatted) || typeof formatted['prompt'] !== 'string' || !formatted['prompt'].length ||
      new TextEncoder().encode(formatted['prompt']).length > 256 * 1024) throw new Error('無法取得完整模型聊天模板。');
    const tokenized = await json('/tokenize', JSON.stringify({ content: formatted['prompt'], add_special: true, parse_special: true }), signal);
    if (!isObject(tokenized) || !Array.isArray(tokenized['tokens']) || !tokenized['tokens'].length ||
      tokenized['tokens'].length > 131072 || !tokenized['tokens'].every(value => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0))
      throw new Error('模型 tokenizer 未回傳有效 token 序列。');
    const hash = await digest(input); current(signal);
    return { model, runtime_id: runtimeID, request_sha256: hash, prompt_tokens: tokenized['tokens'].length,
      context_tokens: context, output_tokens: RESEARCH_OUTPUT_TOKENS };
  };
  const transport: ResearchTransport = async (input, signal, context: Readonly<ResearchContext>) => {
    current(signal);
    if (context.runtime_id !== runtimeID || context.model !== model || context.request_sha256 !== await digest(input))
      throw new Error('模型執行個體或輸入已變更，未送出推論。');
    current(signal);
    if (await contextSize(signal) !== context.context_tokens) throw new Error('模型容量已變更，未送出推論。');
    const response = await request('/v1/chat/completions', input, signal);
    current(signal);
    return response;
  };
  return Object.freeze({ inspectContext, transport });
}
