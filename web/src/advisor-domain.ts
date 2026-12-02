// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import type { Exact } from './advisor-exact.ts';

export type Category = 'lab' | 'prescription' | 'dispensing' | 'use' | 'visit' | 'procedure' | 'condition';
export type DateRole = 'collection' | 'examination' | 'reported' | 'visit' | 'admission' | 'discharge' | 'prescribed' | 'dispensed' | 'recorded_use' | 'procedure';
export type Status = 'ok' | 'not_acquired' | 'insufficient' | 'unit_mismatch' | 'concept_mismatch' | 'ambiguous' | 'unsupported' | 'stale' | 'cancelled' | 'budget_exceeded' | 'invalid_call' | 'unsafe_payload' | 'unavailable' | 'auth_required' | 'quota' | 'rate_limited' | 'network' | 'zdr_unavailable' | 'provider_refusal' | 'privacy_attestation_required';
export interface CatalogItem { id: string; label: string; category: Category }
export interface Bound { value: string; inclusive: boolean }
export interface Measurement { low: Bound | null; high: Bound | null }
export interface ClinicalRecord {
  /** Unique occurrence id, not a grouping/deduplication key. LOCAL ONLY. */
  id: string;
  category: Category;
  concept: string;
  institution: string;
  date: string | null;
  dateRole: DateRole;
  value: Measurement | null;
  unit: string | null;
  reference: { low: Bound | null; high: Bound | null; unit: string } | null;
  drugClass?: string;
  dose?: { value: string; unit: string };
  frequency?: 'daily' | 'twice_daily' | 'three_times_daily' | 'weekly' | 'as_needed' | 'unknown';
  daysSupplied?: number;
  /** Untrusted original text is retained locally and never projected. */
  privateFields?: Readonly<Record<string, unknown>>;
}
export interface DatasetVersion { dataset: string; cache: string; epoch: number }
export interface AdvisorDataset {
  version: DatasetVersion;
  records: readonly ClinicalRecord[];
  /** Product-owned catalog, never labels inferred from record/free-text fields. */
  catalog: readonly CatalogItem[];
  coverage: Partial<Record<Category, 'complete' | 'partial' | 'not_acquired'>>;
}
export interface Provenance { recordIds: string[]; version: DatasetVersion }
export interface Sufficiency {
  n: number; validN: number; missingDates: number; missingValues: number;
  duplicateDays: number; gaps: { from: string; to: string; days: number }[];
  coverage: 'complete' | 'partial' | 'not_acquired';
}
export type AggregateOp = 'count' | 'mean' | 'median' | 'min' | 'max' | 'first' | 'last' | 'delta' | 'percent_change' | 'rate' | 'slope';
export interface ValuePredicate { op: 'lt' | 'lte' | 'eq' | 'gte' | 'gt'; value: string; unit: string }
export interface FilterArgs {
  category: Category; concept: string | null; date_role: DateRole;
  from_day: number | null; to_day: number | null; institution: string | null;
  drug_class: string | null; predicate: ValuePredicate | null;
}
export interface GroupArgs { input_id: string; by: 'month' | 'year' | 'institution' | 'drug' | 'concept' }
export interface AggregateArgs { input_id: string; group_id: string | null; op: AggregateOp; period_days: number | null }
export interface CompareArgs { left_id: string; right_id: string | null; mode: 'difference' | 'percent_change' | 'reference' | 'crossings' }
export interface AlignArgs {
  input_id: string; events_id: string; mode: 'before' | 'after' | 'nearest' | 'interval';
  window_days: number; take: number; ties: 'all' | 'reject';
}
export interface SummaryArgs { filter: FilterArgs; op: AggregateOp; period_days: number | null }
export interface BeforeAfterArgs { series: FilterArgs; event: FilterArgs; take: number; window_days: number }
export type Layout = 'summary' | 'table' | 'series' | 'comparison' | 'timeline';
export interface FinishArgs { result_ids: string[]; layout_enum: Layout; status: 'ok' | 'unsupported' | 'insufficient' }
export interface CallArgs {
  filter: FilterArgs; group: GroupArgs; aggregate: AggregateArgs; compare: CompareArgs;
  align: AlignArgs; summary: SummaryArgs; before_after: BeforeAfterArgs; finish: FinishArgs;
  wiki_read: { page_id: string };
}
export type ToolName = keyof CallArgs;
export type ValidCall = { [K in ToolName]: { name: K; args: CallArgs[K] } }[ToolName];
export interface LocalResult {
  id: string; kind: 'set' | 'groups' | 'statistic' | 'comparison' | 'alignment';
  operatorVersion: string;
  status: Status; reason: string | null; provenance: Provenance; unit: string | null;
  sufficiency: Sufficiency; value: Exact | null;
  exposureDays: number | null;
  /** Record ids, calendar labels and reference rows in this object are LOCAL ONLY. */
  recordIds: string[];
  groups: { id: string; label: string; recordIds: string[] }[];
  pairs: { recordId: string; eventId: string; days: number }[];
  referenceRows: { recordId: string; status: 'low' | 'within' | 'high' | 'uncertain' | 'unknown' }[];
  op: string;
  program?: Exclude<ValidCall, { name: 'finish' }>[];
}
export interface LocalSource {
  recordId: string; concept: string; label: string; date: string | null; dateRole: DateRole; institution: string;
  measurement: Measurement | null; unit: string | null; reference: ClinicalRecord['reference'];
}
/** Rendering contract: ALL values/labels are program output, never model prose. */
export interface AdvisorReport {
  schema: 'healthbank.advisor-report.v1'; version: DatasetVersion;
  interpretation: { conceptIds: string[]; categories: Category[]; dateRoles: DateRole[]; fromDay: number | null; toDay: number | null };
  steps: { callId: string; tool: ToolName; label: string; arguments: CallArgs[ToolName]; resultIds: string[]; status: Status; output: LocalResult | null }[];
  results: LocalResult[]; sufficiency: Sufficiency[];
  refusal: { status: Status; label: string } | null;
  sources: LocalSource[]; layout: Layout; complete: boolean; rounds: number;
}
export const STATUS_LABELS: Readonly<Record<Status, string>> = {
  ok: '已完成', not_acquired: '尚未取得來源', insufficient: '資料不足', unit_mismatch: '單位不相容',
  concept_mismatch: '項目不相容', ambiguous: '資料有歧義', unsupported: '目前無法計算這類問題',
  stale: '資料版本已變更', cancelled: '已取消', budget_exceeded: '超過執行上限',
  invalid_call: '工具呼叫不符合規格', unsafe_payload: '出站資料未通過檢查', unavailable: '模型未完成',
  auth_required: '請重新連線 OpenRouter', quota: '額度不足', rate_limited: '供應商限流，請稍後再試',
  network: '供應商連線失敗', zdr_unavailable: '沒有符合零資料保存規則的端點', provider_refusal: '供應商拒絕此次請求',
  privacy_attestation_required: '請確認 OpenRouter 帳戶資料設定',
};
