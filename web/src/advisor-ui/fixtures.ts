// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// SYNTHETIC preview data only. No real person, institution, report, credential
// or model output. Used by the review harness; never imported by the app.
import type { AdvisorReport, CallArgs, DatasetVersion, FilterArgs, LocalResult, LocalSource, Status, Sufficiency, ToolName } from '../advisor-domain.ts';
import { STATUS_LABELS } from '../advisor-domain.ts';
import type { PayloadPreview } from '../advisor-outbound.ts';
import type { AdvisorRunView } from './report.tsx';

export const SYNTHETIC_ANCHOR = '2026-11-30';
export const SYNTHETIC_LABELS: Readonly<Record<string, string>> = {
  LDL: 'LDL 膽固醇', HBA1C: '糖化血色素', CREA: '肌酸酐', STATIN: '降血脂藥（Statin）',
};
const version: DatasetVersion = { dataset: 'SYNTHETIC-DATASET-0001', cache: 'SYNTHETIC-CACHE-0001', epoch: 3 };
const HOSPITAL = '合成醫院甲（示範）', CLINIC = '合成診所乙（示範）';

const scalar = (value: string) => ({ low: { value, inclusive: true }, high: { value, inclusive: true } });
function lab(id: string, concept: string, date: string, value: string, unit: string, high: string | null, institution = HOSPITAL, low: string | null = null): LocalSource {
  return { recordId: id, concept, label: SYNTHETIC_LABELS[concept] ?? concept, date, dateRole: 'collection', institution, measurement: scalar(value), unit,
    reference: { low: low ? { value: low, inclusive: true } : null, high: high ? { value: high, inclusive: true } : null, unit } };
}
const LDL: readonly LocalSource[] = [
  lab('S-LDL-1', 'LDL', '2025-12-08', '162', 'mg/dL', '130'), lab('S-LDL-2', 'LDL', '2026-01-20', '148', 'mg/dL', '130'),
  lab('S-LDL-3', 'LDL', '2026-03-02', '151', 'mg/dL', '130', CLINIC), lab('S-LDL-4', 'LDL', '2026-04-27', '131', 'mg/dL', '130'),
  lab('S-LDL-5', 'LDL', '2026-06-15', '118', 'mg/dL', '130'), lab('S-LDL-6', 'LDL', '2026-08-24', '112', 'mg/dL', '130'),
  lab('S-LDL-7', 'LDL', '2026-11-02', '104', 'mg/dL', '130'),
];
const STATIN: LocalSource = { recordId: 'S-RX-1', concept: 'STATIN', label: SYNTHETIC_LABELS['STATIN'] ?? 'STATIN', date: '2026-03-02', dateRole: 'prescribed',
  institution: CLINIC, measurement: null, unit: null, reference: null };
const CREA: readonly LocalSource[] = ['2024-12-20', '2025-03-11', '2025-07-02', '2025-10-30', '2026-02-14', '2026-06-01', '2026-09-18']
  .map((date, index) => lab(`S-CREA-${index + 1}`, 'CREA', date, ['0.92', '0.95', '0.9', '0.98', '1.01', '0.97', '1.03'][index] ?? '1', 'mg/dL', '1.27', HOSPITAL, '0.7'));
const HBA1C = [lab('S-A1C-1', 'HBA1C', '2026-10-05', '6.1', '%', '5.6', HOSPITAL, '4')];

const ids = (sources: readonly LocalSource[]) => sources.map(source => source.recordId);
function sufficiency(n: number, extra: Partial<Sufficiency> = {}): Sufficiency {
  return { n, validN: n, missingDates: 0, missingValues: 0, duplicateDays: 0, gaps: [], coverage: 'complete', ...extra };
}
function result(id: string, kind: LocalResult['kind'], op: string, recordIds: string[], extra: Partial<LocalResult> = {}): LocalResult {
  return { id, kind, op, operatorVersion: 'synthetic-1', status: 'ok', reason: null, provenance: { recordIds, version }, unit: null,
    sufficiency: sufficiency(recordIds.length), value: null, exposureDays: null, recordIds, groups: [], pairs: [], referenceRows: [], ...extra };
}
const filter = (overrides: Partial<FilterArgs>): FilterArgs => ({ category: 'lab', concept: 'LDL', date_role: 'collection', from_day: -364, to_day: 0,
  institution: null, drug_class: null, predicate: null, ...overrides });
type Step = AdvisorReport['steps'][number];
function step(callId: string, tool: ToolName, label: string, args: CallArgs[ToolName], output: LocalResult | null, status: Status = output?.status ?? 'ok'): Step {
  return { callId, tool, label, arguments: args, resultIds: output ? [output.id] : [], status, output };
}

/* ------------------------------------------------------- LDL mean (series) */
const ldlSet = result('R1', 'set', 'filter', ids(LDL));
const ldlMean = result('R2', 'statistic', 'mean', ids(LDL), { value: { numerator: '926', denominator: '7' }, unit: 'mg/dL', exposureDays: 365,
  sufficiency: sufficiency(7, { gaps: [{ from: '2026-08-24', to: '2026-11-02', days: 70 }] }) });
const ldlReference = result('R3', 'comparison', 'reference', ids(LDL), {
  referenceRows: LDL.map((source, index) => ({ recordId: source.recordId, status: index < 4 ? 'high' as const : 'within' as const })),
  sufficiency: sufficiency(7, { gaps: [{ from: '2026-08-24', to: '2026-11-02', days: 70 }] }) });
const ldlSteps: Step[] = [
  step('c1', 'filter', '篩選紀錄', filter({}), ldlSet),
  step('c2', 'aggregate', '統計計算', { input_id: 'R1', group_id: null, op: 'mean', period_days: null }, ldlMean),
  step('c3', 'compare', '結果比較', { left_id: 'R1', right_id: null, mode: 'reference' }, ldlReference),
  step('c4', 'finish', '完成報表', { result_ids: ['R2', 'R3'], layout_enum: 'series', status: 'ok' }, null),
];
export const REPORT_SERIES: AdvisorReport = {
  schema: 'healthbank.advisor-report.v1', version,
  interpretation: { conceptIds: ['LDL'], categories: ['lab'], dateRoles: ['collection'], fromDay: -364, toDay: 0 },
  steps: ldlSteps, results: [ldlMean, ldlReference], sufficiency: [ldlMean.sufficiency, ldlReference.sufficiency],
  refusal: null, sources: [...LDL], layout: 'series', complete: true, rounds: 2,
};

/* ------------------------------------------------ kidney exams per year */
const creaSet = result('R1', 'set', 'filter', ids(CREA), { sufficiency: sufficiency(7, { coverage: 'partial' }) });
const creaGroups = result('R2', 'groups', 'group', ids(CREA), { sufficiency: sufficiency(7, { coverage: 'partial' }), groups: [
  { id: 'G1', label: '2024 年', recordIds: ids(CREA).slice(0, 1) }, { id: 'G2', label: '2025 年', recordIds: ids(CREA).slice(1, 4) },
  { id: 'G3', label: '2026 年', recordIds: ids(CREA).slice(4) }] });
export const REPORT_TABLE: AdvisorReport = {
  schema: 'healthbank.advisor-report.v1', version,
  interpretation: { conceptIds: ['CREA'], categories: ['lab'], dateRoles: ['collection'], fromDay: -729, toDay: 0 },
  steps: [step('c1', 'filter', '篩選紀錄', filter({ concept: 'CREA', from_day: -729 }), creaSet),
    step('c2', 'group', '紀錄分組', { input_id: 'R1', by: 'year' }, creaGroups),
    step('c3', 'finish', '完成報表', { result_ids: ['R2'], layout_enum: 'table', status: 'ok' }, null)],
  results: [creaGroups], sufficiency: [creaGroups.sufficiency], refusal: null, sources: [...CREA], layout: 'table', complete: true, rounds: 2,
};

/* ------------------------------------------------- before / after event */
const beforeAfter = result('R1', 'comparison', 'difference', ['S-LDL-1', 'S-LDL-2', 'S-LDL-4', 'S-LDL-5', 'S-RX-1'], {
  value: { numerator: '-61', denominator: '2' }, unit: 'mg/dL', sufficiency: sufficiency(4) });
export const REPORT_COMPARISON: AdvisorReport = {
  schema: 'healthbank.advisor-report.v1', version,
  interpretation: { conceptIds: ['LDL', 'STATIN'], categories: ['lab', 'prescription'], dateRoles: ['collection', 'prescribed'], fromDay: null, toDay: null },
  steps: [step('c1', 'before_after', '事件前後比較', { series: filter({ from_day: null, to_day: null }),
    event: filter({ category: 'prescription', concept: 'STATIN', date_role: 'prescribed', from_day: null, to_day: null }), take: 2, window_days: 180 }, beforeAfter),
  step('c2', 'finish', '完成報表', { result_ids: ['R1'], layout_enum: 'comparison', status: 'ok' }, null)],
  results: [beforeAfter], sufficiency: [beforeAfter.sufficiency], refusal: null,
  sources: [LDL[0], LDL[1], STATIN, LDL[3], LDL[4]].filter((item): item is LocalSource => item !== undefined), layout: 'comparison', complete: true, rounds: 2,
};

/* ------------------------------------------------------------- refusals */
function refused(status: Status, question: Partial<AdvisorReport>): AdvisorReport {
  return { schema: 'healthbank.advisor-report.v1', version, interpretation: { conceptIds: [], categories: [], dateRoles: [], fromDay: null, toDay: null },
    steps: [], results: [], sufficiency: [], refusal: { status, label: STATUS_LABELS[status] }, sources: [], layout: 'summary', complete: false, rounds: 1, ...question };
}
const notAcquired = result('R1', 'set', 'filter', [], { status: 'not_acquired', reason: 'not_acquired', sufficiency: sufficiency(0, { validN: 0, coverage: 'not_acquired' }) });
export const REPORT_NOT_ACQUIRED = refused('not_acquired', {
  interpretation: { conceptIds: ['STATIN'], categories: ['prescription'], dateRoles: ['prescribed'], fromDay: -364, toDay: 0 },
  steps: [step('c1', 'filter', '篩選紀錄', filter({ category: 'prescription', concept: 'STATIN', date_role: 'prescribed' }), notAcquired),
    step('c2', 'finish', '完成報表', { result_ids: [], layout_enum: 'summary', status: 'insufficient' }, null, 'not_acquired')],
});
const a1cSet = result('R1', 'set', 'filter', ids(HBA1C), { sufficiency: sufficiency(1) });
const a1cSlope = result('R2', 'statistic', 'slope', ids(HBA1C), { status: 'insufficient', reason: 'insufficient', unit: '%/day', sufficiency: sufficiency(1, { coverage: 'partial' }) });
export const REPORT_INSUFFICIENT = refused('insufficient', {
  interpretation: { conceptIds: ['HBA1C'], categories: ['lab'], dateRoles: ['collection'], fromDay: -364, toDay: 0 },
  steps: [step('c1', 'filter', '篩選紀錄', filter({ concept: 'HBA1C' }), a1cSet),
    step('c2', 'aggregate', '統計計算', { input_id: 'R1', group_id: null, op: 'slope', period_days: null }, a1cSlope),
    step('c3', 'finish', '完成報表', { result_ids: ['R2'], layout_enum: 'series', status: 'insufficient' }, null, 'insufficient')],
  results: [a1cSlope], sufficiency: [a1cSlope.sufficiency], sources: [...HBA1C], rounds: 2,
});
export const REPORT_UNSUPPORTED = refused('unsupported', {
  steps: [step('c1', 'finish', '完成報表', { result_ids: [], layout_enum: 'summary', status: 'unsupported' }, null, 'unsupported')],
});
export const REPORT_CANCELLED: AdvisorReport = { ...REPORT_SERIES, steps: ldlSteps.slice(0, 1), results: [], sufficiency: [],
  refusal: { status: 'cancelled', label: STATUS_LABELS.cancelled }, complete: false, rounds: 1 };

/* -------------------------------------------------------------- preview */
const body = JSON.stringify({
  model: 'anthropic/claude-haiku-5.5', stream: true, max_tokens: 192,
  messages: [
    { role: 'system', content: 'Choose read-only tools. Reply only with tool calls and finish. Do not write prose.' },
    { role: 'user', content: JSON.stringify({ question: [{ concept: 'LDL' }, { term: '平均' }, { day_offset: -364 }], catalog: [{ id: 'C1', label: 'LDL', category: 'lab' }],
      institutions: ['院所A', '院所B'], anchor: 'D0' }) },
    { role: 'assistant', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'filter', arguments: '{"category":"lab","concept":"C1","date_role":"collection","from_day":-364,"to_day":0}' } }] },
    { role: 'tool', tool_call_id: 'c1', content: '{"id":"R1","kind":"set","n":7,"coverage":"complete","sample":[{"day":-357,"value":"162","unit":"mg/dL","institution":"院所A","reference":{"high":"130"}}]}' },
  ],
  tools: ['filter', 'group', 'aggregate', 'compare', 'finish'].map(name => ({ type: 'function', function: { name, parameters: { type: 'object' } } })),
  provider: { zdr: true, data_collection: 'deny', allow_fallbacks: false, require_parameters: true, sort: 'latency', only: ['Synthetic ZDR upstream'] },
});
function preview(round: number): PayloadPreview {
  return { schema: 'healthbank.advisor-preview.v1', recipient: 'openrouter', upstreams: ['Synthetic ZDR upstream'], model: 'anthropic/claude-haiku-5.5',
    bytes: new TextEncoder().encode(body).length, round, body, notice: '已移除直接識別欄位；健康數值仍可能再識別；本階段只使用模擬模型' };
}
export const PREVIEW_ROUND_1 = preview(1), PREVIEW_ROUND_2 = preview(2);

/* ----------------------------------------------------------- run states */
const base = { question: '我的 LDL 這一年平均多少？', pendingLabel: null, previews: [], awaiting: null, error: null } as const;
export const RUN_STATES: Readonly<Record<string, AdvisorRunView>> = {
  warming: { ...base, phase: 'warming', report: null, elapsedMs: 300 },
  running: { ...base, phase: 'running', report: { ...REPORT_SERIES, steps: ldlSteps.slice(0, 2), results: [], sufficiency: [], complete: false },
    pendingLabel: '結果比較', elapsedMs: 1400, previews: [PREVIEW_ROUND_1] },
  review: { ...base, phase: 'review', report: { ...REPORT_SERIES, steps: ldlSteps.slice(0, 1), results: [], sufficiency: [], sources: [], complete: false },
    awaiting: PREVIEW_ROUND_2, elapsedMs: 900, previews: [PREVIEW_ROUND_1] },
  done: { ...base, phase: 'done', report: REPORT_SERIES, elapsedMs: 2600, previews: [PREVIEW_ROUND_1, PREVIEW_ROUND_2] },
  table: { ...base, question: '過去兩年每年做了幾次腎功能檢查？', phase: 'done', report: REPORT_TABLE, elapsedMs: 1900, previews: [PREVIEW_ROUND_1] },
  comparison: { ...base, question: '開始吃降血脂藥前後，LDL 差多少？', phase: 'done', report: REPORT_COMPARISON, elapsedMs: 2100, previews: [PREVIEW_ROUND_1] },
  refused: { ...base, question: '我今年吃了幾次降血脂藥？', phase: 'done', report: REPORT_NOT_ACQUIRED, elapsedMs: 1200, previews: [PREVIEW_ROUND_1] },
  insufficient: { ...base, question: '最近三次糖化血色素有上升嗎？', phase: 'done', report: REPORT_INSUFFICIENT, elapsedMs: 1700, previews: [PREVIEW_ROUND_1] },
  unsupported: { ...base, question: '我以後會不會得糖尿病？', phase: 'done', report: REPORT_UNSUPPORTED, elapsedMs: 800, previews: [PREVIEW_ROUND_1] },
  cancelled: { ...base, phase: 'cancelled', report: REPORT_CANCELLED, elapsedMs: 700, previews: [PREVIEW_ROUND_1] },
  error: { ...base, phase: 'error', report: { ...REPORT_SERIES, steps: ldlSteps.slice(0, 2), results: [], sufficiency: [], complete: false },
    error: 'timeout', elapsedMs: 5000, previews: [PREVIEW_ROUND_1] },
  reconnect: { ...base, phase: 'error', report: null, error: 'reconnect', elapsedMs: 100 },
  unavailable: { ...base, phase: 'unavailable', report: null, elapsedMs: 0 },
};
