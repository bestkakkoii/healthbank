// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import type { CatalogItem as LabCatalog, ReportResponse, SupplementReport } from './api';
import type { HealthDataSnapshot } from './health-data.ts';
import type { AdvisorDataset, Category, ClinicalRecord, DatasetVersion, Measurement } from './advisor-domain.ts';
import { AdvisorFault } from './advisor-operators.ts';
import { decimal, order } from './advisor-exact.ts';
import { sourceEventDate, prescribedDays } from './medicine-timeline.ts';
import { canonicalUnit } from './unit-normalization.ts';

export interface AdvisorSnapshot {
  dataset: AdvisorDataset; missingSources: string[]; omitted: number;
  /** Local-only names/source locators. Never pass these maps to a provider. */
  aliases: Readonly<Record<string, string>>; labels: Readonly<Record<string, string>>;
  sourceLocators: Readonly<Record<string, { kind: 'laboratory'; index: number } | { kind: 'source'; category: string; detail: string | null; index: number }>>;
  cacheProvenance: boolean;
}
export function measurement(raw: string): Measurement | null {
  const text = raw.trim().replaceAll('＜', '<').replaceAll('＞', '>').replaceAll('≦', '≤').replaceAll('≧', '≥');
  const number = '[+-]?[0-9]+(?:[.][0-9]+)?(?:[eE][+-]?[0-9]{1,2})?';
  const single = new RegExp(`^(<=|>=|<|>|≤|≥)?\\s*(${number})$`, 'u').exec(text);
  try {
    if (single?.[2]) {
      const value = single[2]; decimal(value); const op = single[1];
      if (!op) return { low: { value, inclusive: true }, high: { value, inclusive: true } };
      return op.startsWith('<') || op === '≤' ? { low: null, high: { value, inclusive: op !== '<' } } : { low: { value, inclusive: op !== '>' }, high: null };
    }
    const interval = new RegExp(`^(${number})\\s*(?:-|~|～|至|–)\\s*(${number})$`, 'u').exec(text);
    if (interval?.[1] && interval[2] && order(decimal(interval[1]), decimal(interval[2])) <= 0) return { low: { value: interval[1], inclusive: true }, high: { value: interval[2], inclusive: true } };
  } catch { /* Original unparseable result remains available in its local source. */ }
  return null;
}
const SOURCES: Readonly<Record<string, { category: Category; concept: string; label: string }>> = {
  medicine: { category: 'prescription', concept: 'prescription', label: '處方紀錄' }, chronic: { category: 'prescription', concept: 'prescription', label: '處方紀錄' },
  e_prescriptions: { category: 'prescription', concept: 'prescription', label: '處方紀錄' }, self_paid_medicine: { category: 'prescription', concept: 'prescription', label: '處方紀錄' },
  western: { category: 'visit', concept: 'visit', label: '就醫' }, chinese: { category: 'visit', concept: 'visit', label: '就醫' }, dental: { category: 'visit', concept: 'visit', label: '就醫' },
  hospital: { category: 'visit', concept: 'visit', label: '就醫' }, procedure: { category: 'procedure', concept: 'procedure', label: '處置' },
};
/** Normalize acquired places only. No network, bulk read, inferred dose or encounter deduplication. */
export function adaptAdvisorSnapshot(laboratory: ReportResponse | null, snapshot: HealthDataSnapshot, labCatalog: readonly LabCatalog[], version: DatasetVersion): AdvisorSnapshot {
  const records: ClinicalRecord[] = [], catalog: AdvisorDataset['catalog'][number][] = [], aliases: Record<string, string> = {}, labels: Record<string, string> = {};
  const sourceLocators: AdvisorSnapshot['sourceLocators'] extends Readonly<infer T> ? T : never = {};
  const coverage: AdvisorDataset['coverage'] = {}, missingSources: string[] = []; let omitted = 0, cached = !!laboratory?.cache_provenance;
  const addCatalog = (id: string, label: string, category: Category): void => { if (!catalog.some(item => item.id === id)) catalog.push({ id, label, category }); };
  for (const [index, row] of (laboratory?.records ?? []).entries()) {
    const item = labCatalog.find(entry => entry.builtin && entry.id === row.item_id && entry.configuration_key === row.configuration_key &&
      canonicalUnit(entry.unit) === canonicalUnit(row.unit) && [entry.display_name, ...entry.aliases].includes(row.item_name));
    if (!item) { omitted++; continue; }
    const concept = `L${labCatalog.indexOf(item) + 1}`, id = `lab:${index}:${row.id}`;
    addCatalog(concept, item.display_name, 'lab'); aliases[item.display_name] = concept; aliases[row.item_name] = concept; labels[concept] = row.item_name;
    // reference_low/high are parsed original institutional fields, never catalog/personal overrides.
    const originalReference = measurement(row.reference_text);
    records.push({ id, category: 'lab', concept, institution: row.institution, date: sourceEventDate(row.exam_date) || null, dateRole: 'examination',
      value: measurement(row.result), unit: row.unit || null, reference: originalReference ? { ...originalReference, unit: row.unit } : null,
      privateFields: { sourceId: row.id, interpretation: row.interpretation, unknown: Object.fromEntries(Object.entries(row).filter(([key]) => !['id', 'item_id', 'configuration_key', 'item_name', 'display_name', 'category', 'exam_date', 'visit_date', 'raw_check_date', 'raw_visit_date', 'upload_date', 'raw_upload_date', 'source_name', 'order_code', 'order_name', 'result', 'unit', 'reference_low', 'reference_high', 'reference_text', 'institution', 'source', 'level', 'reference_status', 'interpretation', 'numeric_value', 'value_kind', 'rule_source', 'official_flag', 'grading_contexts'].includes(key))) } }); sourceLocators[id] = { kind: 'laboratory', index };
  }
  coverage.lab = laboratory ? laboratory.complete && !laboratory.cache_provenance && !omitted ? 'complete' : 'partial' : 'not_acquired';
  if (!laboratory) missingSources.push('laboratory');
  const medicineIds = new Map<string, string>();
  for (const [source, spec] of Object.entries(SOURCES)) {
    const state = snapshot.states[source], list = snapshot.reports[source];
    if (!list || state?.status !== 'ready') { missingSources.push(source); coverage[spec.category] ??= 'not_acquired'; continue; }
    addCatalog(spec.concept, spec.label, spec.category);
    // An incomplete sibling source prevents a category-wide completeness claim.
    coverage[spec.category] = 'partial';
    const reports: { report: SupplementReport; detail: string | null }[] = [{ report: list, detail: null }, ...Object.entries(snapshot.details[source] ?? {}).map(([detail, report]) => ({ report, detail }))];
    for (const { report, detail } of reports) {
      cached ||= !!report.cache_provenance;
      for (const [index, entry] of report.entries.entries()) {
        const role = entry.date_role;
        if (spec.category === 'prescription' && role !== 'prescription' || spec.category === 'visit' && !['encounter', 'admission', 'discharge'].includes(role ?? '') || spec.category === 'procedure' && !['examination', 'encounter'].includes(role ?? '')) { omitted++; continue; }
        let concept = spec.concept;
        if (spec.category === 'prescription' && entry.medicine?.code) {
          // Namespace and original drug name stay local; no name-only merging across sources.
          const identity = JSON.stringify([source, entry.medicine.code, entry.medicine.name]);
          concept = medicineIds.get(identity) ?? `D${medicineIds.size + 1}`; medicineIds.set(identity, concept);
          addCatalog(concept, `藥物${concept}`, 'prescription'); labels[concept] = entry.medicine.name;
          if (entry.medicine.name) aliases[entry.medicine.name] = concept;
        }
        const id = `source:${source}:${detail ?? 'list'}:${index}`;
        const days = entry.medicine ? prescribedDays(entry.medicine.days) : null;
        records.push({ id, category: spec.category, concept, institution: entry.institution, date: sourceEventDate(entry.date) || null,
          dateRole: spec.category === 'prescription' ? 'prescribed' : spec.category === 'procedure' ? 'procedure' : role === 'admission' || role === 'discharge' ? role : 'visit',
          value: null, unit: null, reference: null, ...(days ? { daysSupplied: days } : {}), privateFields: { sourceKey: entry.key ?? '', notes: entry.fields.filter(field => !field.role).map(field => field.value), unknown: Object.fromEntries(Object.entries(entry).filter(([key]) => !['date', 'institution', 'title', 'source', 'fields', 'date_role', 'end_date_role', 'origin', 'contract_id', 'detail_id', 'key', 'kind', 'end_date', 'medicine', 'attachments', 'document_actions'].includes(key))) } });
        sourceLocators[id] = { kind: 'source', category: source, detail, index };
      }
    }
  }
  if (records.length > 10_000 || catalog.length > 512) throw new AdvisorFault('budget_exceeded');
  return { dataset: { records, catalog, coverage, version: { ...version } }, missingSources, omitted, aliases, labels, sourceLocators, cacheProvenance: cached };
}
