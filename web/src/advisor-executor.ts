// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { AdvisorFault, AdvisorOperators } from './advisor-operators.ts';
import { AdvisorOutbound, isApprovedPayload } from './advisor-outbound.ts';
import { readToolArguments, TOOL_LABELS } from './advisor-tools.ts';
import { STATUS_LABELS } from './advisor-domain.ts';
import type { AdvisorDataset, AdvisorReport, FinishArgs, LocalResult, Status, ValidCall } from './advisor-domain.ts';
import type { ApprovedPayload, Exchange, NativeCall, PayloadPreview, StrictPrivacyPolicy } from './advisor-outbound.ts';
import type { Scenario } from './advisor-tools.ts';
import type { WikiProgram } from './advisor-persistence.ts';

export interface MockAdvisorModel {
  kind: 'scripted-mock' | 'unavailable' | 'openrouter';
  next(payload: ApprovedPayload, signal: AbortSignal): Promise<unknown>;
}
export interface AdvisorQuestion {
  dataset: AdvisorDataset; anchorDate: string; question: string; scenario: Scenario;
  policy: StrictPrivacyPolicy; privateStrings?: readonly string[];
  signal: AbortSignal;
  /** The owning workspace checks profile/session/dataset/cache epochs. */
  isCurrent: () => boolean;
  preview?: (preview: PayloadPreview, signal: AbortSignal) => Promise<void>;
  onStep?: (report: AdvisorReport) => void;
  wiki?: readonly WikiProgram[];
}
export interface AdvisorExecution { report: AdvisorReport; previews: PayloadPreview[] }
function object(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function readTurn(value: unknown, scenario: Scenario): { native: NativeCall; call: ValidCall }[] {
  if (!object(value) || Object.keys(value).length !== 1 || !Array.isArray(value['tool_calls']) || value['tool_calls'].length < 1 || value['tool_calls'].length > 4) throw new AdvisorFault('invalid_call');
  const ids = new Set<string>();
  return value['tool_calls'].map((entry: unknown) => {
    if (!object(entry) || Object.keys(entry).sort().join(',') !== 'arguments,id,name' || typeof entry['id'] !== 'string' || typeof entry['name'] !== 'string' || typeof entry['arguments'] !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(entry['id']) || ids.has(entry['id'])) throw new AdvisorFault('invalid_call');
    ids.add(entry['id']);
    const native: NativeCall = { id: entry['id'], name: entry['name'], arguments: entry['arguments'] };
    return { native, call: readToolArguments(native.name, native.arguments, scenario) };
  });
}
async function bounded(pending: Promise<unknown>, signal: AbortSignal): Promise<unknown> {
  signal.throwIfAborted();
  let listener: () => void = () => undefined;
  const aborted = new Promise<never>((_, reject) => { listener = () => { reject(new AdvisorFault(signal.reason === 'deadline' ? 'budget_exceeded' : 'cancelled')); }; signal.addEventListener('abort', listener, { once: true }); });
  try { return await Promise.race([pending, aborted]); }
  finally { signal.removeEventListener('abort', listener); }
}
function references(call: ValidCall): string[] {
  switch (call.name) {
    case 'group': case 'aggregate': return [call.args.input_id];
    case 'align': return [call.args.input_id, call.args.events_id];
    case 'compare': return [call.args.left_id, ...(call.args.right_id ? [call.args.right_id] : [])];
    case 'finish': return call.args.result_ids;
    case 'filter': case 'summary': case 'before_after': case 'wiki_read': return [];
  }
}
/** A stalled transport keeps the execution slot until it settles. */
export function createAdvisorExecutor(model: MockAdvisorModel, options: { rounds?: 3 | 4; budgetMs?: number; now?: () => number } = {}) {
  if (model.kind !== 'scripted-mock' && model.kind !== 'openrouter') throw new AdvisorFault('unsupported');
  const budget = options.budgetMs ?? 5000, maxRounds = options.rounds ?? 4, now = options.now ?? (() => performance.now());
  if (!Number.isFinite(budget) || budget < 1 || budget > 5000 || ![3, 4].includes(maxRounds)) throw new AdvisorFault('invalid_call');
  let busy = false;
  return async (input: AdvisorQuestion): Promise<AdvisorExecution> => {
    if (busy) throw new AdvisorFault('unavailable');
    busy = true;
    const report: AdvisorReport = { schema: 'healthbank.advisor-report.v1', version: { ...input.dataset.version },
      interpretation: { conceptIds: [], categories: [], dateRoles: [], fromDay: null, toDay: null },
      steps: [], results: [], sufficiency: [], refusal: null, sources: [], layout: 'summary', complete: false, rounds: 0 };
    const previews: PayloadPreview[] = [], exchanges: Exchange[] = [], allResults: LocalResult[] = [], usedCallIds = new Set<string>();
    const started = now(), deadline = new AbortController(), signal = deadline.signal;
    // Also works on supported phones predating AbortSignal.any.
    const inputAborted = (): void => { if (!signal.aborted) deadline.abort('cancelled'); };
    input.signal.addEventListener('abort', inputAborted, { once: true });
    if (input.signal.aborted) inputAborted();
    const timer = setTimeout(() => { deadline.abort('deadline'); }, budget);
    let pendingModel: Promise<unknown> | null = null;
    let operators: AdvisorOperators | null = null;
    const check = (): void => {
      if (signal.aborted) throw new AdvisorFault(signal.reason === 'deadline' ? 'budget_exceeded' : 'cancelled');
      if (now() - started >= budget) throw new AdvisorFault('budget_exceeded');
      if (!input.isCurrent()) throw new AdvisorFault('stale');
    };
    try {
      check();
      operators = new AdvisorOperators(input.dataset, input.anchorDate, check);
      for (const page of (input.wiki ?? []).slice(0, 3)) {
        if (page.anchorDate !== input.anchorDate || page.version.dataset !== input.dataset.version.dataset || page.version.cache !== input.dataset.version.cache || page.version.epoch !== input.dataset.version.epoch) continue;
        const source = new AdvisorOperators(input.dataset, input.anchorDate, check);
        for (const call of page.calls) { readToolArguments(call.name, JSON.stringify(call.args), 'comparisons'); source.execute(call); }
        const resultId = page.resultIds[0]; if (resultId) operators.copyPageFrom(page.id, source, resultId, page.calls);
      }
      const outbound = new AdvisorOutbound(operators, input.dataset, input.question, input.scenario, input.policy, input.privateStrings);
      for (let round = 0; round < maxRounds; round++) {
        check();
        const payload = outbound.build(exchanges);
        check();
        if (!isApprovedPayload(payload)) throw new AdvisorFault('unsafe_payload');
        previews.push(payload.preview);
        if (input.preview) { await bounded(input.preview(payload.preview, signal), signal); check(); }
        report.rounds = round + 1;
        pendingModel = Promise.resolve().then(() => model.next(payload, signal));
        const response = await bounded(pendingModel, signal); pendingModel = null;
        check();
        const calls = readTurn(response, input.scenario);
        if (usedCallIds.size + calls.length > 12) throw new AdvisorFault('budget_exceeded');
        // All dependency/schema/literal checks precede any call in a parallel round.
        for (const { native, call } of calls) {
          if (usedCallIds.has(native.id)) throw new AdvisorFault('invalid_call');
          usedCallIds.add(native.id);
          outbound.validateLiterals(call);
          for (const id of references(call)) operators.get(id);
        }
        const finish = calls.find(item => item.call.name === 'finish');
        if (finish) {
          if (calls.length !== 1 || finish.call.name !== 'finish') throw new AdvisorFault('invalid_call');
          const args: FinishArgs = finish.call.args;
          const results = args.result_ids.map(id => { if (!operators) throw new AdvisorFault('stale'); return operators.get(id); });
          if (args.status === 'ok' && (!results.length || results.some(result => result.status !== 'ok' || result.kind === 'set' || result.kind === 'groups'))) throw new AdvisorFault('invalid_call');
          report.layout = args.layout_enum;
          report.results = results;
          report.sufficiency = results.map(result => result.sufficiency);
          const failed = results.find(result => result.status !== 'ok');
          if (args.status !== 'ok') {
            const status = failed?.status ?? (args.status === 'unsupported' ? 'unsupported' : 'insufficient');
            report.refusal = { status, label: STATUS_LABELS[status] };
          } else report.complete = true;
          report.steps.push({ callId: finish.native.id, tool: 'finish', label: TOOL_LABELS.finish, arguments: args, resultIds: args.result_ids, status: report.refusal?.status ?? 'ok', output: null });
          check(); break;
        }
        const currentOperators = operators;
        const results = await Promise.all(calls.map(({ call }) => {
          check();
          if (call.name === 'finish') throw new AdvisorFault('invalid_call');
          const result = currentOperators.execute(call);
          check(); return Promise.resolve(result);
        }));
        check();
        calls.forEach(({ native, call }, index) => {
          const result = results[index]; if (!result) throw new AdvisorFault('invalid_call');
          allResults.push(result);
          report.steps.push({ callId: native.id, tool: call.name, label: TOOL_LABELS[call.name], arguments: call.args, resultIds: [result.id], status: result.status, output: result });
          const filters = call.name === 'filter' ? [call.args] : call.name === 'summary' ? [call.args.filter] : call.name === 'before_after' ? [call.args.series, call.args.event] : [];
          for (const filter of filters) {
            report.interpretation.categories.push(filter.category); report.interpretation.dateRoles.push(filter.date_role);
            if (filter.concept) report.interpretation.conceptIds.push(filter.concept);
            if (filter.from_day !== null) report.interpretation.fromDay = Math.min(report.interpretation.fromDay ?? filter.from_day, filter.from_day);
            if (filter.to_day !== null) report.interpretation.toDay = Math.max(report.interpretation.toDay ?? filter.to_day, filter.to_day);
          }
        });
        exchanges.push({ calls: calls.map(item => item.native), results });
        input.onStep?.(structuredClone(report)); check();
      }
      if (!report.complete && !report.refusal) throw new AdvisorFault('budget_exceeded');
      check();
    } catch (error) {
      const status: Status = error instanceof AdvisorFault ? error.status : 'invalid_call';
      report.refusal = { status, label: STATUS_LABELS[status] }; report.complete = false;
      report.steps = report.steps.filter(step => step.tool !== 'finish');
      // Never expose previous-subject results after cancellation or a version change.
      report.results = status === 'stale' || status === 'cancelled' ? [] : allResults.filter(result => result.status === 'ok' && result.kind !== 'set' && result.kind !== 'groups');
      report.sufficiency = report.results.map(result => result.sufficiency);
      if (status === 'stale' || status === 'cancelled') { report.steps = []; report.interpretation = { conceptIds: [], categories: [], dateRoles: [], fromDay: null, toDay: null }; previews.length = 0; }
    } finally {
      clearTimeout(timer);
      input.signal.removeEventListener('abort', inputAborted);
      if (pendingModel) void pendingModel.then(() => { busy = false; }, () => { busy = false; });
      else busy = false;
    }
    report.interpretation.conceptIds = [...new Set(report.interpretation.conceptIds)];
    report.interpretation.categories = [...new Set(report.interpretation.categories)];
    report.interpretation.dateRoles = [...new Set(report.interpretation.dateRoles)];
    report.sources = operators?.sources([...report.results, ...report.steps.flatMap(step => step.output ? [step.output] : [])].flatMap(result => result.provenance.recordIds)) ?? [];
    return { report, previews };
  };
}
