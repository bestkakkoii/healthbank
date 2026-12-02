// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { AdvisorFault } from './advisor-operators.ts';

export const DEFAULT_ADVISOR_MODEL = 'anthropic/claude-haiku-5.5';
export interface AdvisorRouting {
  readonly model: string; readonly tags: readonly string[]; readonly expiresAt: number;
  readonly priority: boolean; readonly reasoning: boolean;
}
const verified = new WeakSet<object>();
export function object(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === 'object' && !Array.isArray(value); }
export function isAdvisorRouting(value: unknown): value is AdvisorRouting { return object(value) && verified.has(value); }
/** Only exact endpoint variants from the official ZDR catalog, never base-slug prefix matches. */
export function verifyAdvisorRouting(catalog: unknown, model: string, now = Date.now()): AdvisorRouting {
  if (!object(catalog) || !Array.isArray(catalog['data']) || catalog['data'].length > 50_000 || !/^[a-z0-9._-]+\/[a-z0-9._-]+$/u.test(model)) throw new AdvisorFault('zdr_unavailable');
  const endpoints = catalog['data'].filter((entry: unknown) => {
    if (!object(entry)) return false;
    const parameters = entry['supported_parameters'];
    return entry['model_id'] === model && entry['safety_retention'] === false && typeof entry['tag'] === 'string' && /^[a-z0-9-]+\/[a-z0-9._-]+$/u.test(entry['tag']) && entry['status'] === 0 &&
      Array.isArray(parameters) && ['tools', 'tool_choice', 'max_tokens', 'structured_outputs'].every(parameter => parameters.includes(parameter));
  });
  if (!endpoints.length) throw new AdvisorFault('zdr_unavailable');
  const priority = endpoints.some(entry => object(entry) && entry['service_tier'] === 'priority');
  const chosen = endpoints.filter(entry => object(entry) && (priority ? entry['service_tier'] === 'priority' : entry['service_tier'] === null));
  if (!chosen.length) throw new AdvisorFault('zdr_unavailable');
  const tags = chosen.slice(0, 4).map(entry => { if (!object(entry) || typeof entry['tag'] !== 'string') throw new AdvisorFault('zdr_unavailable'); return entry['tag']; });
  const routing = Object.freeze({ model, tags: Object.freeze(tags), expiresAt: now + 60_000, priority,
    reasoning: chosen.every(entry => object(entry) && Array.isArray(entry['supported_parameters']) && entry['supported_parameters'].includes('reasoning')) });
  verified.add(routing); return routing;
}
