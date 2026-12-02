// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { AdvisorFault } from './advisor-operators.ts';
import { object } from './advisor-routing.ts';
import { validVault } from './advisor-vault.ts';
import { readToolArguments } from './advisor-tools.ts';
import { parseStrictJSON } from './strict-json.ts';
import type { AdvisorReport, DatasetVersion, Layout, ValidCall } from './advisor-domain.ts';
import type { VaultEnvelope } from './advisor-vault.ts';
import { isAccountAttestation } from './advisor-attestation.ts';
import type { AccountPrivacyAttestation } from './advisor-attestation.ts';
export interface WikiProgram { id: string; anchorDate: string; version: DatasetVersion; calls: Exclude<ValidCall, { name: 'finish' }>[]; resultIds: string[]; layout: Layout }
export interface AdvisorStored { schema: 'healthbank.advisor-device.v1'; wikiConsent: boolean; vault: VaultEnvelope | null; pages: WikiProgram[]; accountAttestation: AccountPrivacyAttestation | null }
export const emptyAdvisorStored = (): AdvisorStored => ({ schema: 'healthbank.advisor-device.v1', wikiConsent: false, vault: null, pages: [], accountAttestation: null });
export function readAdvisorStored(text: string): AdvisorStored {
  if (new TextEncoder().encode(text).length > 2 * 1024 * 1024) throw new AdvisorFault('budget_exceeded');
  const value = parseStrictJSON(text);
  if (!object(value) || Object.keys(value).sort().join(',') !== 'accountAttestation,pages,schema,vault,wikiConsent' || value['accountAttestation'] !== null && !isAccountAttestation(value['accountAttestation']) || value['schema'] !== 'healthbank.advisor-device.v1' || typeof value['wikiConsent'] !== 'boolean' ||
    value['vault'] !== null && !validVault(value['vault']) || !Array.isArray(value['pages']) || value['pages'].length > 3 || !value['wikiConsent'] && value['pages'].length) throw new AdvisorFault('invalid_call');
  for (const page of value['pages'] as unknown[]) {
    if (!object(page) || Object.keys(page).sort().join(',') !== 'anchorDate,calls,id,layout,resultIds,version' || typeof page['anchorDate'] !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(page['anchorDate']) || typeof page['id'] !== 'string' || !/^W[1-3]$/u.test(page['id']) ||
      !object(page['version']) || Object.keys(page['version']).sort().join(',') !== 'cache,dataset,epoch' || typeof page['version']['dataset'] !== 'string' || page['version']['dataset'].length > 200 ||
      typeof page['version']['cache'] !== 'string' || page['version']['cache'].length > 200 || !Number.isSafeInteger(page['version']['epoch']) || !Array.isArray(page['calls']) || page['calls'].length > 12 || !page['calls'].length ||
      !Array.isArray(page['resultIds']) || !page['resultIds'].length || page['resultIds'].length > 24 || !['summary', 'table', 'series', 'comparison', 'timeline'].includes(String(page['layout']))) throw new AdvisorFault('invalid_call');
    for (const call of page['calls'] as unknown[]) {
      if (!object(call) || Object.keys(call).sort().join(',') !== 'args,name' || typeof call['name'] !== 'string' || ['wiki_read', 'finish'].includes(call['name'])) throw new AdvisorFault('invalid_call');
      readToolArguments(call['name'], JSON.stringify(call['args']), 'comparisons');
    }
    if (!(page['resultIds'] as unknown[]).every(id => typeof id === 'string' && /^R[1-9][0-9]?$/u.test(id))) throw new AdvisorFault('invalid_call');
  }
  if (new Set(value['pages'].map((page: unknown) => object(page) ? page['id'] : null)).size !== value['pages'].length) throw new AdvisorFault('invalid_call');
  return value as unknown as AdvisorStored;
}
/** Persist executable recipes, never model prose, raw question text, or imported values. */
export function wikiProgram(report: AdvisorReport, id: string, anchorDate: string): WikiProgram {
  if (!report.complete || report.refusal || !report.results.length || report.steps.some(step => step.tool === 'wiki_read')) throw new AdvisorFault('invalid_call');
  const calls = report.steps.filter(step => step.tool !== 'finish').map(step => readToolArguments(step.tool, JSON.stringify(step.arguments), 'comparisons')).filter((call): call is Exclude<ValidCall, { name: 'finish' }> => call.name !== 'finish');
  const page: WikiProgram = { id, anchorDate, version: { ...report.version }, calls, resultIds: [report.results[0]?.id ?? ''], layout: report.layout };
  readAdvisorStored(JSON.stringify({ ...emptyAdvisorStored(), wikiConsent: true, pages: [page] })); return page;
}
