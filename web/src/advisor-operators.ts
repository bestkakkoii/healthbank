// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { canonicalUnit } from './unit-normalization.ts';
import { add, civilDay, decimal, divide, exact, fraction, multiply, order, readExact, subtract } from './advisor-exact.ts';
import type { Fraction } from './advisor-exact.ts';
import type { AdvisorDataset, AggregateArgs, AlignArgs, Bound, Category, ClinicalRecord, CompareArgs, DatasetVersion, FilterArgs, GroupArgs, LocalResult, LocalSource, Measurement, Status, Sufficiency, ValidCall } from './advisor-domain.ts';

const MAX_RECORDS = 10_000;
const UNITS = new Set(['mg/dL', 'mg/L', 'g/dL', 'g/L', 'mmol/L', 'umol/L', 'nmol/L', 'ng/L', 'ng/mL', 'pg/mL', 'U/L',
  'mL/min/1.73m2', 'mL/min', 'x10^3/uL', 'x10^6/uL', 'fL', 'pg', '%', 'mg', 'g', 'ug', 'mL', 'L', 'IU', 'count', 'day', 'mmHg', 'kg', 'cm', 'bpm']);
export function advisorUnit(value: string | null): string | null {
  if (value === null) return null;
  const unit = canonicalUnit(value);
  if (UNITS.has(unit) || (unit.endsWith('/day') && UNITS.has(unit.slice(0, -4))) || /^count\/[1-9][0-9]{0,3}day$/.test(unit)) return unit;
  throw new AdvisorFault('unit_mismatch');
}
function sameVersion(a: DatasetVersion, b: DatasetVersion): boolean { return a.dataset === b.dataset && a.cache === b.cache && a.epoch === b.epoch; }
export class AdvisorFault extends Error {
  readonly status: Status;
  readonly sourceRecordIds: readonly string[];
  constructor(status: Status, sourceRecordIds: readonly string[] = []) {
    super(status); this.name = 'AdvisorFault'; this.status = status; this.sourceRecordIds = [...sourceRecordIds];
  }
}
function point(value: Measurement | null): Fraction | null {
  if (!value?.low || !value.high || !value.low.inclusive || !value.high.inclusive) return null;
  const low = decimal(value.low.value), high = decimal(value.high.value);
  return order(low, high) === 0 ? low : null;
}
function bound(value: Bound | null): void { if (value) { if (typeof value.inclusive !== 'boolean') throw new AdvisorFault('invalid_call'); decimal(value.value); } }
function validateMeasurement(value: Measurement | null): void {
  if (!value) return;
  bound(value.low); bound(value.high);
  if (value.low && value.high) {
    const relation = order(decimal(value.low.value), decimal(value.high.value));
    if (relation > 0 || (relation === 0 && (!value.low.inclusive || !value.high.inclusive))) throw new AdvisorFault('invalid_call');
  }
}
function span(rows: readonly ClinicalRecord[]): number[] {
  return rows.flatMap(row => { const day = civilDay(row.date); return day === null ? [] : [day]; }).sort((a, b) => a - b);
}
function code(index: number): string {
  return `院所${index < 26 ? String.fromCharCode(65 + index) : `A${String.fromCharCode(65 + index - 26)}`}`;
}
/** Isolated question registry. Only explicit projections leave this module. */
export class AdvisorOperators {
  readonly #data: AdvisorDataset;
  readonly #rows: Map<string, ClinicalRecord>;
  readonly #results = new Map<string, LocalResult>();
  readonly #pages = new Map<string, LocalResult>();
  readonly #institutions = new Map<string, string>();
  readonly #anchor: number;
  readonly #check: () => void;
  constructor(dataset: AdvisorDataset, anchorDate: string, check: () => void = () => undefined) {
    this.#check = check;
    if (dataset.records.length > MAX_RECORDS || !dataset.version.dataset || !dataset.version.cache || !Number.isSafeInteger(dataset.version.epoch)) throw new AdvisorFault('invalid_call');
    const anchor = civilDay(anchorDate);
    if (anchor === null) throw new AdvisorFault('invalid_call');
    this.#anchor = anchor;
    const catalog = dataset.catalog.map(item => ({ id: item.id, label: item.label, category: item.category }));
    if (catalog.length > 512 || new Set(catalog.map(item => item.id)).size !== catalog.length) throw new AdvisorFault('invalid_call');
    const records = dataset.records.map(row => {
      this.#check();
      if (!row.id || row.id.length > 200 || row.institution.length > 200 || !catalog.some(item => item.id === row.concept && item.category === row.category)) throw new AdvisorFault('invalid_call');
      civilDay(row.date); validateMeasurement(row.value);
      if (row.unit !== null && (typeof row.unit !== 'string' || row.unit.length > 40)) throw new AdvisorFault('invalid_call');
      const roles: Record<Category, readonly string[]> = { lab: ['collection', 'examination', 'reported'], prescription: ['prescribed'], dispensing: ['dispensed'], use: ['recorded_use'], visit: ['visit', 'admission', 'discharge'], procedure: ['procedure'], condition: ['reported', 'visit'] };
      if (!Object.hasOwn(roles, row.category) || !roles[row.category].includes(row.dateRole)) throw new AdvisorFault('invalid_call');
      if (row.reference) validateMeasurement(row.reference);
      if (row.drugClass !== undefined && !/^[A-Z][0-9]{2}([A-Z]{1,2}[0-9]{0,2})?$/.test(row.drugClass)) throw new AdvisorFault('invalid_call');
      if (row.dose) { decimal(row.dose.value); if (row.dose.unit.length > 40) throw new AdvisorFault('invalid_call'); }
      if (row.frequency !== undefined && !['daily', 'twice_daily', 'three_times_daily', 'weekly', 'as_needed', 'unknown'].includes(row.frequency)) throw new AdvisorFault('invalid_call');
      if (row.daysSupplied !== undefined && (!Number.isSafeInteger(row.daysSupplied) || row.daysSupplied < 1 || row.daysSupplied > 3660)) throw new AdvisorFault('invalid_call');
      if (!this.#institutions.has(row.institution)) {
        if (this.#institutions.size >= 52) throw new AdvisorFault('budget_exceeded');
        this.#institutions.set(row.institution, code(this.#institutions.size));
      }
      // Deliberately omit privateFields and every unrecognised source field.
      const copy: ClinicalRecord = { id: row.id, category: row.category, concept: row.concept, institution: row.institution,
        date: row.date, dateRole: row.dateRole, value: structuredClone(row.value), unit: row.unit, reference: structuredClone(row.reference) };
      if (row.drugClass !== undefined) copy.drugClass = row.drugClass;
      if (row.dose !== undefined) copy.dose = structuredClone(row.dose);
      if (row.frequency !== undefined) copy.frequency = row.frequency;
      if (row.daysSupplied !== undefined) copy.daysSupplied = row.daysSupplied;
      return copy;
    });
    if (new Set(records.map(row => row.id)).size !== records.length) throw new AdvisorFault('ambiguous');
    this.#data = { version: { ...dataset.version }, catalog, records, coverage: { ...dataset.coverage } };
    this.#rows = new Map(records.map(row => [row.id, row]));
  }
  version(): DatasetVersion { return { ...this.#data.version }; }
  catalog(): AdvisorDataset['catalog'] { return structuredClone(this.#data.catalog); }
  institutionCode(name: string): string | null { return this.#institutions.get(name) ?? null; }
  offset(date: string | null): number | null { const day = civilDay(date); return day === null ? null : day - this.#anchor; }
  get(id: string): LocalResult {
    this.#check();
    const result = this.#results.get(id);
    if (!result) throw new AdvisorFault('invalid_call');
    return structuredClone(result);
  }
  sources(ids: readonly string[]): LocalSource[] {
    return [...new Set(ids)].map(id => {
      const row = this.#rows.get(id);
      if (!row) throw new AdvisorFault('invalid_call');
      return { recordId: id, concept: row.concept, label: this.#data.catalog.find(item => item.id === row.concept)?.label ?? '',
        date: row.date, dateRole: row.dateRole, institution: row.institution, measurement: structuredClone(row.value), unit: row.unit, reference: structuredClone(row.reference) };
    });
  }
  rows(ids: readonly string[]): ClinicalRecord[] {
    return ids.map(id => { this.#check(); const row = this.#rows.get(id); if (!row) throw new AdvisorFault('invalid_call'); return structuredClone(row); });
  }
  #sufficiency(rows: readonly ClinicalRecord[], coverage?: Sufficiency['coverage']): Sufficiency {
    const days = span(rows), unique = [...new Set(days)], gaps: Sufficiency['gaps'] = [];
    for (let i = 1; i < unique.length; i++) {
      const before = unique[i - 1], after = unique[i];
      if (before !== undefined && after !== undefined && after - before > 1) gaps.push({ from: new Date(before * 86_400_000).toISOString().slice(0, 10), to: new Date(after * 86_400_000).toISOString().slice(0, 10), days: after - before - 1 });
    }
    return { n: rows.length, validN: rows.filter(row => point(row.value) !== null).length,
      missingDates: rows.length - days.length, missingValues: rows.filter(row => point(row.value) === null).length,
      duplicateDays: days.length - unique.length, gaps: gaps.slice(0, 32),
      coverage: coverage ?? (rows.every(row => this.#data.coverage[row.category] === 'complete') ? 'complete' : 'partial') };
  }
  #save(rows: ClinicalRecord[], kind: LocalResult['kind'], op: string, status: Status = 'ok', related: readonly string[] = []): LocalResult {
    if (this.#results.size >= 24) throw new AdvisorFault('budget_exceeded');
    this.#check();
    const result: LocalResult = { id: `R${this.#results.size + 1}`, kind, operatorVersion: 'healthbank.advisor-operators.v1', status, reason: status === 'ok' ? null : status,
      provenance: { recordIds: [...new Set([...rows.map(row => row.id), ...related])], version: this.version() }, unit: null,
      sufficiency: this.#sufficiency(rows), value: null, exposureDays: null, recordIds: rows.map(row => row.id), groups: [], pairs: [], referenceRows: [], op };
    this.#results.set(result.id, result);
    return result;
  }
  #input(id: string): { result: LocalResult; rows: ClinicalRecord[] } {
    const result = this.get(id);
    if (result.status !== 'ok') throw new AdvisorFault(result.status);
    return { result, rows: this.rows(result.recordIds) };
  }
  #recordSet(result: LocalResult, groups = false): void {
    if (result.kind !== 'set' && !(groups && result.kind === 'groups') && !(result.kind === 'alignment' && result.value === null)) throw new AdvisorFault('invalid_call');
  }
  filter(args: FilterArgs): LocalResult {
    const coverage = this.#data.coverage[args.category] ?? 'not_acquired';
    if (coverage === 'not_acquired') {
      const result = this.#save([], 'set', 'filter', 'not_acquired'); result.sufficiency.coverage = coverage; return structuredClone(result);
    }
    if (args.concept !== null && !this.#data.catalog.some(item => item.id === args.concept && item.category === args.category)) throw new AdvisorFault('invalid_call');
    if (args.from_day !== null && args.to_day !== null && args.from_day > args.to_day) throw new AdvisorFault('invalid_call');
    if (args.institution !== null && ![...this.#institutions.values()].includes(args.institution)) throw new AdvisorFault('invalid_call');
    const uncertain: string[] = [];
    const rows = this.#data.records.filter(row => {
      this.#check();
      if (row.category !== args.category || (args.concept !== null && row.concept !== args.concept) || row.dateRole !== args.date_role ||
        (args.institution !== null && this.institutionCode(row.institution) !== args.institution) || (args.drug_class !== null && row.drugClass !== args.drug_class)) return false;
      const day = this.offset(row.date);
      if ((args.from_day !== null || args.to_day !== null) && day === null) { uncertain.push(row.id); return false; }
      if (day !== null && ((args.from_day !== null && day < args.from_day) || (args.to_day !== null && day > args.to_day))) return false;
      if (!args.predicate) return true;
      if (row.unit === null || canonicalUnit(row.unit) !== canonicalUnit(args.predicate.unit)) throw new AdvisorFault('unit_mismatch', [row.id]);
      const value = point(row.value);
      if (!value) { uncertain.push(row.id); return false; }
      const comparison = order(value, decimal(args.predicate.value));
      return ({ lt: comparison < 0, lte: comparison <= 0, eq: comparison === 0, gte: comparison >= 0, gt: comparison > 0 })[args.predicate.op];
    });
    const result = this.#save(rows, 'set', 'filter', uncertain.length ? 'ambiguous' : 'ok', uncertain);
    if (args.from_day !== null && args.to_day !== null) result.exposureDays = args.to_day - args.from_day + 1;
    result.sufficiency.coverage = coverage;
    return structuredClone(result);
  }
  group(args: GroupArgs): LocalResult {
    const { rows, result: input } = this.#input(args.input_id);
    this.#recordSet(input);
    const result = this.#save(rows, 'groups', `group:${args.by}`), groups = new Map<string, string[]>();
    result.sufficiency.coverage = input.sufficiency.coverage;
    for (const row of rows) {
      this.#check();
      const label = args.by === 'institution' ? row.institution : args.by === 'drug' ? row.drugClass ?? '未知' : args.by === 'concept' ? row.concept : row.date?.slice(0, args.by === 'month' ? 7 : 4) ?? '日期未知';
      const members = groups.get(label) ?? []; members.push(row.id); groups.set(label, members);
    }
    if (groups.size > 32) throw new AdvisorFault('budget_exceeded');
    result.groups = [...groups].map(([label, recordIds], index) => ({ id: `G${index + 1}`, label, recordIds }));
    return structuredClone(result);
  }
  aggregate(args: AggregateArgs): LocalResult {
    const { result: input, rows: inputRows } = this.#input(args.input_id);
    this.#recordSet(input, true);
    const group = args.group_id === null ? null : input.groups.find(item => item.id === args.group_id);
    if ((args.group_id !== null && !group) || (input.kind === 'groups' && !group)) throw new AdvisorFault('invalid_call');
    const rows = group ? this.rows(group.recordIds) : inputRows;
    const related = input.provenance.recordIds.filter(id => !input.recordIds.includes(id));
    const result = this.#save(rows, 'statistic', args.op, 'ok', related);
    result.sufficiency.coverage = input.sufficiency.coverage;
    result.exposureDays = group ? null : input.exposureDays;
    const refuse = (status: Status, reason: string = status): LocalResult => { result.status = status; result.reason = reason; return structuredClone(result); };
    if (args.op === 'count') { result.value = exact(fraction(BigInt(rows.length))); result.unit = 'count'; return structuredClone(result); }
    if (!rows.length) return refuse('insufficient', 'empty_set');
    if (args.op === 'rate') {
      if (!args.period_days || result.exposureDays === null) return refuse('insufficient', 'missing_exposure_window');
      result.value = exact(fraction(BigInt(rows.length * args.period_days), BigInt(result.exposureDays))); result.unit = `count/${args.period_days}day`;
      return structuredClone(result);
    }
    if (new Set(rows.map(row => row.concept)).size !== 1) return refuse('concept_mismatch');
    const units = new Set(rows.map(row => row.unit === null ? null : canonicalUnit(row.unit)));
    if (units.size !== 1 || units.has(null) || units.has('')) return refuse('unit_mismatch');
    try { advisorUnit(rows[0]?.unit ?? null); } catch { return refuse('unit_mismatch', 'unknown_unit'); }
    const points = rows.map(row => ({ row, value: point(row.value), day: civilDay(row.date) }));
    if (points.some(item => item.value === null)) return refuse('insufficient', 'imprecise_or_missing_values');
    const values = points.map(item => { if (!item.value) throw new AdvisorFault('insufficient'); return item.value; });
    result.unit = rows[0]?.unit === null ? null : canonicalUnit(rows[0]?.unit ?? '');
    let value: Fraction;
    const sum = values.reduce(add, fraction(0n));
    if (args.op === 'mean') value = divide(sum, fraction(BigInt(values.length)));
    else if (args.op === 'median' || args.op === 'min' || args.op === 'max') {
      const sorted = [...values].sort(order), middle = Math.floor(sorted.length / 2);
      const selected = args.op === 'min' ? sorted[0] : args.op === 'max' ? sorted.at(-1) : sorted[middle];
      if (!selected) return refuse('insufficient');
      value = selected;
      if (args.op === 'median' && sorted.length % 2 === 0) { const previous = sorted[middle - 1]; if (!previous) return refuse('insufficient'); value = divide(add(previous, value), fraction(2n)); }
    } else {
      if (points.some(item => item.day === null)) return refuse('insufficient', 'missing_dates');
      const sorted = [...points].sort((a, b) => (a.day ?? 0) - (b.day ?? 0)), first = sorted[0], last = sorted.at(-1);
      if (!first?.value || !last?.value || first.day === null || last.day === null) return refuse('insufficient');
      if (['first', 'last', 'delta', 'percent_change'].includes(args.op)) {
        if ((args.op !== 'last' && sorted.filter(item => item.day === first.day).length > 1) ||
          (args.op !== 'first' && sorted.filter(item => item.day === last.day).length > 1)) return refuse('ambiguous');
        value = args.op === 'first' ? first.value : last.value;
        if (args.op === 'delta' || args.op === 'percent_change') {
          if (first.day === last.day) return refuse('insufficient');
          value = subtract(last.value, first.value);
          if (args.op === 'percent_change') {
            if (first.value.n === 0n) return refuse('insufficient', 'zero_baseline');
            value = multiply(divide(value, first.value), fraction(100n)); result.unit = '%';
          }
        }
      } else {
        const n = fraction(BigInt(points.length)); let sx = fraction(0n), sy = fraction(0n), sxx = fraction(0n), sxy = fraction(0n);
        for (const item of points) {
          this.#check();
          if (item.day === null || item.value === null) return refuse('insufficient');
          const x = fraction(BigInt(item.day - first.day)); sx = add(sx, x); sy = add(sy, item.value); sxx = add(sxx, multiply(x, x)); sxy = add(sxy, multiply(x, item.value));
        }
        const denominator = subtract(multiply(n, sxx), multiply(sx, sx));
        if (denominator.n === 0n) return refuse('insufficient');
        value = divide(subtract(multiply(n, sxy), multiply(sx, sy)), denominator); result.unit = `${result.unit ?? ''}/day`;
      }
    }
    result.value = exact(value); return structuredClone(result);
  }
  compare(args: CompareArgs): LocalResult {
    const { result: left, rows } = this.#input(args.left_id);
    if (args.mode === 'reference' || args.mode === 'crossings') {
      this.#recordSet(left);
      const result = this.#save(rows, 'comparison', args.mode);
      result.sufficiency.coverage = left.sufficiency.coverage;
      result.referenceRows = rows.map(row => {
        const value = row.value, reference = row.reference;
        let status: LocalResult['referenceRows'][number]['status'] = 'unknown';
        if (value && reference && (reference.low || reference.high) && row.unit !== null && canonicalUnit(row.unit) === canonicalUnit(reference.unit)) {
          const low = value.low ? decimal(value.low.value) : null, high = value.high ? decimal(value.high.value) : null;
          const lower = reference.low ? decimal(reference.low.value) : null, upper = reference.high ? decimal(reference.high.value) : null;
          if (high && lower && (order(high, lower) < 0 || (order(high, lower) === 0 && (!value.high?.inclusive || !reference.low?.inclusive)))) status = 'low';
          else if (low && upper && (order(low, upper) > 0 || (order(low, upper) === 0 && (!value.low?.inclusive || !reference.high?.inclusive)))) status = 'high';
          else if ((!lower || (low && (order(low, lower) > 0 || (order(low, lower) === 0 && (!value.low?.inclusive || reference.low?.inclusive))))) &&
            (!upper || (high && (order(high, upper) < 0 || (order(high, upper) === 0 && (!value.high?.inclusive || reference.high?.inclusive)))))) status = 'within';
          else status = 'uncertain';
        }
        return { recordId: row.id, status };
      });
      if (!rows.length || result.referenceRows.every(row => row.status === 'unknown')) { result.status = 'insufficient'; result.reason = 'missing_original_reference'; }
      if (rows.some(row => row.reference && (row.unit === null || canonicalUnit(row.unit) !== canonicalUnit(row.reference.unit) || !UNITS.has(canonicalUnit(row.reference.unit))))) { result.status = 'unit_mismatch'; result.reason = result.status; }
      if (args.mode === 'crossings' && result.status === 'ok') {
        if (rows.length < 2 || rows.some(row => row.date === null) || result.referenceRows.some(row => row.status === 'unknown' || row.status === 'uncertain')) { result.status = 'insufficient'; result.reason = result.status; }
        else if (rows.some(row => !row.institution)) { result.status = 'ambiguous'; result.reason = result.status; }
        else if (new Set(rows.map(row => `${row.institution}\0${JSON.stringify(row.reference)}\0${row.concept}`)).size !== 1) { result.status = 'ambiguous'; result.reason = result.status; }
        else if (new Set(rows.map(row => row.date)).size !== rows.length) { result.status = 'ambiguous'; result.reason = result.status; }
        else {
          const sorted = [...rows].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
          const states = sorted.map(row => result.referenceRows.find(item => item.recordId === row.id)?.status);
          result.value = exact(fraction(BigInt(states.slice(1).filter((state, index) => state !== states[index]).length))); result.unit = 'count';
        }
      }
      return structuredClone(result);
    }
    if (!args.right_id) throw new AdvisorFault('invalid_call');
    const right = this.#input(args.right_id).result, allRows = this.rows([...new Set([...left.provenance.recordIds, ...right.provenance.recordIds])]);
    const result = this.#save(allRows, 'comparison', args.mode);
    result.sufficiency.coverage = left.sufficiency.coverage === 'complete' && right.sufficiency.coverage === 'complete' ? 'complete' : 'partial';
    if (left.unit !== right.unit) { result.status = 'unit_mismatch'; result.reason = result.status; return structuredClone(result); }
    if (!left.value || !right.value) { result.status = 'insufficient'; result.reason = result.status; return structuredClone(result); }
    const a = readExact(left.value), b = readExact(right.value); let value = subtract(b, a); result.unit = left.unit;
    if (args.mode === 'percent_change') {
      if (a.n === 0n) { result.status = 'insufficient'; result.reason = result.status; return structuredClone(result); }
      value = multiply(divide(value, a), fraction(100n)); result.unit = '%';
    }
    result.value = exact(value); return structuredClone(result);
  }
  align(args: AlignArgs): LocalResult {
    const { rows, result: input } = this.#input(args.input_id), { rows: events, result: eventInput } = this.#input(args.events_id);
    this.#recordSet(input); this.#recordSet(eventInput);
    const result = this.#save([], 'alignment', args.mode, 'ok', [...input.provenance.recordIds, ...eventInput.provenance.recordIds]);
    result.sufficiency = this.#sufficiency([...rows, ...events], input.sufficiency.coverage === 'complete' && eventInput.sufficiency.coverage === 'complete' ? 'complete' : 'partial');
    if (!rows.length || !events.length || [...rows, ...events].some(row => row.date === null)) { result.status = 'insufficient'; result.reason = result.status; return structuredClone(result); }
    if (args.mode === 'interval') {
      if (rows.length !== 1 || events.length !== 1) { result.status = 'ambiguous'; result.reason = result.status; return structuredClone(result); }
      const a = rows[0], b = events[0];
      if (!a || !b) throw new AdvisorFault('insufficient');
      result.value = exact(fraction(BigInt((civilDay(b.date) ?? 0) - (civilDay(a.date) ?? 0)))); result.unit = 'day';
      if (Math.abs((civilDay(b.date) ?? 0) - (civilDay(a.date) ?? 0)) > args.window_days) { result.status = 'insufficient'; result.reason = 'outside_window'; result.value = null; }
    } else {
      for (const event of events) {
        this.#check();
        const eventDay = civilDay(event.date) ?? 0;
        const candidates = rows.map(row => ({ row, days: (civilDay(row.date) ?? 0) - eventDay }))
          .filter(item => Math.abs(item.days) <= args.window_days && (args.mode === 'before' ? item.days < 0 : args.mode === 'after' ? item.days > 0 : true))
          .sort((a, b) => Math.abs(a.days) - Math.abs(b.days));
        const selected = candidates.slice(0, args.take), boundary = selected.at(-1);
        if (boundary && candidates.filter(item => Math.abs(item.days) === Math.abs(boundary.days)).length > selected.filter(item => Math.abs(item.days) === Math.abs(boundary.days)).length) {
          if (args.ties === 'reject') { result.status = 'ambiguous'; result.reason = result.status; return structuredClone(result); }
          selected.push(...candidates.slice(args.take).filter(item => Math.abs(item.days) === Math.abs(boundary.days)));
        }
        if (!selected.length) { result.status = 'insufficient'; result.reason = result.status; return structuredClone(result); }
        for (const item of selected) result.pairs.push({ recordId: item.row.id, eventId: event.id, days: item.days });
        if (result.pairs.length > 64) throw new AdvisorFault('budget_exceeded');
      }
      // Pair multiplicity is separate from original occurrence multiplicity.
      result.recordIds = [...new Set(result.pairs.map(pair => pair.recordId))];
      result.provenance.recordIds = [...new Set([...result.recordIds, ...events.map(event => event.id)])];
    }
    return structuredClone(result);
  }
  /** In-memory cache hook only; persistent Wiki storage is deliberately not part of phase A. */
  cachePage(pageId: string, resultId: string, version: DatasetVersion): void {
    if (!/^W[1-9][0-9]?$/.test(pageId) || this.#pages.size >= 24) throw new AdvisorFault('invalid_call');
    if (!sameVersion(version, this.version())) throw new AdvisorFault('stale');
    const result = this.get(resultId);
    if (result.status !== 'ok' || result.kind === 'set' || result.kind === 'groups') throw new AdvisorFault('invalid_call');
    this.#pages.set(pageId, result);
  }
  pageIds(): string[] { return [...this.#pages.keys()]; }
  copyPageFrom(pageId: string, source: AdvisorOperators, resultId: string, program: Exclude<ValidCall, { name: 'finish' }>[]): void {
    if (!/^W[1-3]$/u.test(pageId) || !sameVersion(this.version(), source.version()) || JSON.stringify(this.#data) !== JSON.stringify(source.#data)) throw new AdvisorFault('stale');
    const result = source.get(resultId);
    if (result.status !== 'ok' || result.kind === 'set' || result.kind === 'groups') throw new AdvisorFault('invalid_call');
    this.#pages.set(pageId, { ...result, program: structuredClone(program) });
  }
  execute(call: Exclude<ValidCall, { name: 'finish' }>): LocalResult {
    const before = new Set(this.#results.keys());
    try { return this.#execute(call); }
    catch (error) {
      if (!(error instanceof AdvisorFault) || !['not_acquired', 'insufficient', 'unit_mismatch', 'concept_mismatch', 'ambiguous', 'unsupported'].includes(error.status)) throw error;
      const args = call.args as unknown as Record<string, unknown>;
      const dependencies = ['input_id', 'events_id', 'left_id', 'right_id'].flatMap(key => {
        const id = args[key]; return typeof id === 'string' ? this.#results.get(id)?.provenance.recordIds ?? [] : [];
      });
      const created = [...this.#results].filter(([id]) => !before.has(id)).flatMap(([, result]) => result.provenance.recordIds);
      const result = this.#save([], 'statistic', call.name, error.status, [...dependencies, ...created, ...error.sourceRecordIds]);
      result.sufficiency.coverage = error.status === 'not_acquired' ? 'not_acquired' : 'partial';
      return structuredClone(result);
    }
  }
  #execute(call: Exclude<ValidCall, { name: 'finish' }>): LocalResult {
    switch (call.name) {
      case 'wiki_read': {
        const cached = this.#pages.get(call.args.page_id);
        if (!cached) throw new AdvisorFault('not_acquired');
        if (!sameVersion(cached.provenance.version, this.version()) || cached.operatorVersion !== 'healthbank.advisor-operators.v1') throw new AdvisorFault('stale');
        const result = this.#save(this.rows(cached.recordIds), cached.kind, 'wiki_read', 'ok', cached.provenance.recordIds);
        const id = result.id; Object.assign(result, structuredClone(cached), { id, op: 'wiki_read' }); return structuredClone(result);
      }
      case 'filter': return this.filter(call.args);
      case 'group': return this.group(call.args);
      case 'aggregate': return this.aggregate(call.args);
      case 'compare': return this.compare(call.args);
      case 'align': return this.align(call.args);
      case 'summary': {
        const selected = this.filter(call.args.filter);
        if (selected.status !== 'ok') return selected;
        return this.aggregate({ input_id: selected.id, group_id: null, op: call.args.op, period_days: call.args.period_days });
      }
      case 'before_after': {
        const series = this.filter(call.args.series), event = this.filter(call.args.event);
        if (series.status !== 'ok') return series;
        if (event.status !== 'ok') return event;
        if (event.recordIds.length !== 1) throw new AdvisorFault(event.recordIds.length ? 'ambiguous' : 'insufficient');
        const settings = { input_id: series.id, events_id: event.id, take: call.args.take, window_days: call.args.window_days, ties: 'reject' as const };
        const before = this.align({ ...settings, mode: 'before' }), after = this.align({ ...settings, mode: 'after' });
        if (before.status !== 'ok') return before;
        if (after.status !== 'ok') return after;
        if (before.recordIds.length < call.args.take || after.recordIds.length < call.args.take) throw new AdvisorFault('insufficient');
        const a = this.aggregate({ input_id: before.id, group_id: null, op: 'mean', period_days: null });
        const b = this.aggregate({ input_id: after.id, group_id: null, op: 'mean', period_days: null });
        if (a.status !== 'ok') return a;
        if (b.status !== 'ok') return b;
        return this.compare({ left_id: a.id, right_id: b.id, mode: 'difference' });
      }
    }
  }
}
