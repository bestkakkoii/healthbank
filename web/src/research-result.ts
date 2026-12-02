// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import type { createResearchAnswerTask } from './research-answer.ts';
import { readResearchModelResponse, researchModelRequest } from './research-model.ts';
import { parseStrictJSON } from './strict-json.ts';
import { isObject } from './model.ts';

export const MAX_LOCAL_RESEARCH_RESULT_BYTES = 256 * 1024;
export async function readLocalResearchResult(task: ReturnType<typeof createResearchAnswerTask>, bytes: Uint8Array) {
  task.signal.throwIfAborted();
  const invalid = () => new Error('本機研究結果的版本、任務、請求雜湊或容量不符；未採用回答。');
  if (!bytes.length || bytes.length > MAX_LOCAL_RESEARCH_RESULT_BYTES) throw invalid();
  const value = parseStrictJSON(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  const keys = ['schema', 'status', 'model', 'binary_sha256', 'model_sha256', 'threads', 'runtime_id',
    'request_sha256', 'prompt_tokens', 'context_tokens', 'output_tokens', 'response'];
  if (!isObject(value) || Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key)) ||
    value['schema'] !== 'healthbank.local-research.v1' || value['status'] !== 'unverified' || value['model'] !== 'healthbank-local') throw invalid();
  const hash = (item: unknown): item is string => typeof item === 'string' && /^[a-f0-9]{64}$/.test(item);
  if (!hash(value['binary_sha256']) || !hash(value['model_sha256']) || !hash(value['runtime_id']) || !hash(value['request_sha256'])) throw invalid();
  const { threads, prompt_tokens: prompt, context_tokens: context, output_tokens: output } = value;
  if (typeof threads !== 'number' || !Number.isSafeInteger(threads) || threads < 1 || threads > 8 ||
    typeof prompt !== 'number' || !Number.isSafeInteger(prompt) || prompt <= 0 ||
    typeof context !== 'number' || !Number.isSafeInteger(context) || context < 2048 || context > 32768 ||
    output !== 1024 || prompt + output >= context) throw invalid();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(researchModelRequest(task, 'healthbank-local')));
  task.signal.throwIfAborted();
  const expected = Array.from(new Uint8Array(digest), item => item.toString(16).padStart(2, '0')).join('');
  if (value['request_sha256'] !== expected) throw invalid();
  const answer = readResearchModelResponse(task, 'healthbank-local', JSON.stringify(value['response']));
  // Imported metadata is a file's claim, not proof of which executable ran.
  return { answer, execution: { binary_sha256: value['binary_sha256'], model_sha256: value['model_sha256'],
    request_sha256: expected, runtime_id: value['runtime_id'], threads, prompt_tokens: prompt, context_tokens: context, output_tokens: output } };
}
