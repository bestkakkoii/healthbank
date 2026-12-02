// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { parseStrictJSON } from './strict-json.ts';
import { AdvisorFault } from './advisor-operators.ts';
import type { ToolName, ValidCall } from './advisor-domain.ts';

export interface ToolSchema {
  type?: 'object' | 'array' | 'string' | 'integer' | 'null';
  enum?: readonly (string | number | null)[];
  anyOf?: readonly ToolSchema[];
  properties?: Readonly<Record<string, ToolSchema>>;
  required?: readonly string[];
  additionalProperties?: false;
  items?: ToolSchema;
  minItems?: number; maxItems?: number; uniqueItems?: boolean;
  minLength?: number; maxLength?: number; pattern?: string;
  minimum?: number; maximum?: number;
}
const object = (properties: Record<string, ToolSchema>): ToolSchema => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const choice = (...values: string[]): ToolSchema => ({ type: 'string', enum: values });
const nullable = (schema: ToolSchema): ToolSchema => ({ anyOf: [schema, { type: 'null' }] });
const id: ToolSchema = { type: 'string', pattern: '^R[1-9][0-9]?$', maxLength: 3 };
const number: ToolSchema = { type: 'integer', minimum: -150_000, maximum: 150_000 };
const period: ToolSchema = { type: 'integer', minimum: 1, maximum: 3660 };
const concept: ToolSchema = { type: 'string', pattern: '^[A-Za-z][A-Za-z0-9_-]{0,47}$', maxLength: 48 };
const unit: ToolSchema = { type: 'string', minLength: 1, maxLength: 40, pattern: '^[A-Za-z0-9%µμ/^.²³ -]+$' };
const decimal: ToolSchema = { type: 'string', maxLength: 96, pattern: '^[+-]?[0-9]+([.][0-9]+)?([eE][+-]?[0-9]{1,2})?$' };
const op = choice('count', 'mean', 'median', 'min', 'max', 'first', 'last', 'delta', 'percent_change', 'rate', 'slope');
const filter = object({ category: choice('lab', 'prescription', 'dispensing', 'use', 'visit', 'procedure', 'condition'), concept: nullable(concept),
  date_role: choice('collection', 'examination', 'reported', 'visit', 'admission', 'discharge', 'prescribed', 'dispensed', 'recorded_use', 'procedure'),
  from_day: nullable(number), to_day: nullable(number), institution: nullable({ type: 'string', pattern: '^院所[A-Z]{1,2}$', maxLength: 4 }),
  drug_class: nullable({ type: 'string', pattern: '^[A-Z][0-9]{2}([A-Z]{1,2}[0-9]{0,2})?$', maxLength: 7 }),
  predicate: nullable(object({ op: choice('lt', 'lte', 'eq', 'gte', 'gt'), value: decimal, unit })) });
export interface ToolDefinition { name: ToolName; description: string; whenToUse: string; parameters: ToolSchema; label: string }
const definitions: readonly ToolDefinition[] = [
  { name: 'wiki_read', label: '讀取已驗證知識頁', description: 'Read a cached program result bound to the current dataset/cache/operator version.', whenToUse: 'Only an existing page alias; a cache miss is not absence. Never reuse stale prose.', parameters: object({ page_id: { type: 'string', pattern: '^W[1-9][0-9]?$', maxLength: 3 } }) },
  { name: 'filter', label: '篩選紀錄', description: 'Select a local record set. Preserve occurrences; no fetching or inference.',
    whenToUse: 'Choose category, catalog concept, explicit date role and relative-day window. Institution codes are per question. Never treat prescriptions as ingestion.', parameters: filter },
  { name: 'group', label: '紀錄分組', description: 'Partition an existing set without merging duplicates.', whenToUse: 'Group by calendar month/year, institution, recorded drug class or concept; unknown dates remain an explicit group.',
    parameters: object({ input_id: id, by: choice('month', 'year', 'institution', 'drug', 'concept') }) },
  { name: 'aggregate', label: '統計計算', description: 'Compute one exact statistic. Mixed units, ambiguous endpoints and interval-only observations refuse.', whenToUse: 'Use an existing set or one group id; rate needs an explicit period. Slope includes n and gaps; no diagnosis.',
    parameters: object({ input_id: id, group_id: nullable({ type: 'string', pattern: '^G[1-9][0-9]?$', maxLength: 3 }), op, period_days: nullable(period) }) },
  { name: 'compare', label: '結果比較', description: 'Compare program results or each observation against its own original reference.', whenToUse: 'difference/percent_change is right minus left; reference uses no generic normal range. Crossings require the same known reference and unambiguous order.',
    parameters: object({ left_id: id, right_id: nullable(id), mode: choice('difference', 'percent_change', 'reference', 'crossings') }) },
  { name: 'align', label: '時間對齊', description: 'Find records before/after/nearest events, or compute an interval between two singleton event sets.', whenToUse: 'Use explicit windows and tie handling. Pair matches remain separate; the selected set counts each original occurrence once. Before/after excludes same-day unknown ordering; nearest does not establish one specimen or cause.',
    parameters: object({ input_id: id, events_id: id, mode: choice('before', 'after', 'nearest', 'interval'), window_days: period,
      take: { type: 'integer', minimum: 1, maximum: 32 }, ties: choice('all', 'reject') }) },
  { name: 'summary', label: '篩選與統計', description: 'Macro: filter then aggregate with the same provenance and arithmetic as primitives.', whenToUse: 'Save a round for a one-series statistic; not a separate hard-coded answer.', parameters: object({ filter, op, period_days: nullable(period) }) },
  { name: 'before_after', label: '事件前後比較', description: 'Macro: compare means of exactly n nearest observations strictly before and after one recorded event.', whenToUse: 'One explicit event; refuse insufficient n or date ties. A prescription event is not proof of use or treatment effect.',
    parameters: object({ series: filter, event: filter, take: { type: 'integer', minimum: 1, maximum: 32 }, window_days: period }) },
  { name: 'finish', label: '完成報表', description: 'Finish with existing computed result ids and fixed layout only. No prose, numbers, titles or raw record sets.', whenToUse: 'Use ok only for computed usable results; unsupported/insufficient never claim absence.',
    parameters: object({ result_ids: { type: 'array', items: id, maxItems: 24, uniqueItems: true }, layout_enum: choice('summary', 'table', 'series', 'comparison', 'timeline'), status: choice('ok', 'unsupported', 'insufficient') }) },
];
export const TOOL_LABELS: Readonly<Record<ToolName, string>> = Object.fromEntries(definitions.map(tool => [tool.name, tool.label])) as Record<ToolName, string>;
export type Scenario = 'labs' | 'medications' | 'events' | 'comparisons' | 'wiki';
const scenarios: Readonly<Record<Scenario, readonly ToolName[]>> = {
  labs: ['filter', 'group', 'aggregate', 'compare', 'summary', 'finish'],
  medications: ['filter', 'group', 'aggregate', 'align', 'compare', 'before_after', 'finish'],
  events: ['filter', 'group', 'aggregate', 'align', 'finish'],
  comparisons: ['wiki_read', 'filter', 'group', 'aggregate', 'compare', 'align', 'summary', 'before_after', 'finish'],
  wiki: ['wiki_read', 'filter', 'summary', 'finish'],
};
export const SCENARIO_PLAYBOOKS: Readonly<Record<Scenario, readonly string[]>> = {
  labs: ['summary(filter LDL/collection, mean) → finish', 'Preserve duplicate observations; unknown range is not normal.'],
  medications: ['Select recorded prescription event → before_after with explicit n → finish', 'Never divide quantity by days to invent actual dose.'],
  events: ['Parallel filter visit and procedure → align(interval) → finish', 'Same-day records do not prove a single encounter.'],
  comparisons: ['Parallel summary two periods → compare → finish', 'Incompatible units and zero denominators refuse.'],
  wiki: ['Only current-version program results may be reused; a cache miss does not prove absence.'],
};
export function toolDefinitions(scenario: Scenario): ToolDefinition[] {
  return structuredClone(definitions.filter(tool => scenarios[scenario].includes(tool.name)));
}
export function openAITools(scenario: Scenario) {
  return toolDefinitions(scenario).map(tool => ({ type: 'function' as const, function: { name: tool.name,
    description: `${tool.description} When to use: ${tool.whenToUse}`, strict: true, parameters: tool.parameters } }));
}
/** Exact, bounded subset shared by our schemas and the native converter. */
export function matchesSchema(value: unknown, schema: ToolSchema, depth = 0): boolean {
  if (depth > 12) return false;
  if (schema.anyOf) return schema.anyOf.some(option => matchesSchema(value, option, depth + 1));
  if (schema.enum && !schema.enum.some(item => item === value)) return false;
  switch (schema.type) {
    case 'null': return value === null;
    case 'string': return typeof value === 'string' && value.length >= (schema.minLength ?? 0) && value.length <= (schema.maxLength ?? 256) && (!schema.pattern || new RegExp(schema.pattern, 'u').test(value));
    case 'integer': return typeof value === 'number' && Number.isSafeInteger(value) && value >= (schema.minimum ?? Number.MIN_SAFE_INTEGER) && value <= (schema.maximum ?? Number.MAX_SAFE_INTEGER);
    case 'array': return Array.isArray(value) && value.length >= (schema.minItems ?? 0) && value.length <= (schema.maxItems ?? 32) &&
      (!schema.uniqueItems || new Set(value.map(item => JSON.stringify(item))).size === value.length) && value.every(item => schema.items !== undefined && matchesSchema(item, schema.items, depth + 1));
    case 'object': {
      if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value) as object | null)) return false;
      const record = value as Record<string, unknown>, properties = schema.properties ?? {};
      return Object.keys(record).every(key => Object.hasOwn(properties, key)) && (schema.required ?? []).every(key => Object.hasOwn(record, key)) &&
        Object.entries(record).every(([key, item]) => { const child = properties[key]; return child !== undefined && matchesSchema(item, child, depth + 1); });
    }
    case undefined: return false;
  }
  return false;
}
export function validateToolCall(name: string, args: unknown, scenario: Scenario): ValidCall {
  const definition = toolDefinitions(scenario).find(tool => tool.name === name);
  if (!definition || !matchesSchema(args, definition.parameters)) throw new AdvisorFault('invalid_call');
  // The union assertion follows validation against the very same discriminant/schema registry.
  return { name: definition.name, args } as ValidCall;
}
export function readToolArguments(name: string, text: string, scenario: Scenario): ValidCall {
  if (new TextEncoder().encode(text).length > 8192) throw new AdvisorFault('budget_exceeded');
  let value: unknown;
  try { value = parseStrictJSON(text); } catch { throw new AdvisorFault('invalid_call'); }
  return validateToolCall(name, value, scenario);
}
