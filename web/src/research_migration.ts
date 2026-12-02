// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { RESEARCH_FINGERPRINT_EXCLUSIONS, type ResearchSnapshot } from './research-snapshot.ts';
import { validateResearchNotebook, type ResearchNote, type ResearchNotebook } from './research-notebook.ts';

export type ResearchNoteMigrationStatus = 'carried_exact' | 'carried_identical_duplicate' | 'source_changed_or_missing';
export interface ResearchNoteMigrationItem {
  id: string;
  kind: ResearchNote['kind'];
  text: string;
  status: ResearchNoteMigrationStatus;
  previous_citation: string;
  citation: string | null;
  previous_identical_occurrences: number;
  current_identical_occurrences: number;
}
export interface ResearchNotebookMigration {
  schema: 'healthbank.research-notes-migration.v1';
  previous_dataset_sha256: string;
  dataset_sha256: string;
  comparison: 'exact_cited_original_content';
  excluded_reference_fields: typeof RESEARCH_FINGERPRINT_EXCLUSIONS;
  limitations: string[];
  summary: { notes: number; carried_exact: number; carried_identical_duplicate: number; review_required: number };
  items: ResearchNoteMigrationItem[];
}

const LIMITATIONS = [
  '只比較筆記引用的原文內容，是否在新版本同一來源類型與分類中逐欄完全相同；不判斷其他紀錄是否新增、刪除或更正。',
  '內容完全相同的多筆紀錄依原順序對應，不能證明是同一次官方事件或同一筆來源資料。',
  '來源已變更或找不到的筆記保留原文字與舊引用，須以舊版資料包核對後重新研究；不會自動改指其他紀錄。',
  '轉移不證明任何一個版本為完整病史，也不驗證筆記內容的醫療正確性。',
];

function groupKey(kind: string, category: string): string { return `${kind}\u0000${category}`; }

/** Index identical occurrences by (source kind, category, fingerprint) in
 * source order. Only the groups named in `wanted` are hashed.
 */
async function indexGroups(snapshot: ResearchSnapshot, wanted: ReadonlySet<string>, signal: AbortSignal) {
  const index = new Map<string, { source: number; occurrence: number }[]>();
  const fingerprintsBySource = new Map<number, readonly string[]>();
  for (let source = 0; source < snapshot.manifest.sources.length; source++) {
    const selected = snapshot.manifest.sources[source];
    if (!selected || !wanted.has(groupKey(selected.kind, selected.category))) continue;
    const prints = await snapshot.fingerprints(source, signal);
    fingerprintsBySource.set(source, prints);
    prints.forEach((print, occurrence) => {
      const key = `${groupKey(selected.kind, selected.category)}\u0000${print}`;
      const list = index.get(key);
      if (list) list.push({ source, occurrence }); else index.set(key, [{ source, occurrence }]);
    });
  }
  return { index, fingerprintsBySource };
}

/** Carries notes from a previous immutable snapshot to the current one only
 * where the cited original is identical; everything else stays in the report
 * for review. The previous notebook and both snapshots are never modified.
 */
export async function migrateResearchNotebook(previousBook: unknown, previous: ResearchSnapshot, current: ResearchSnapshot, signal: AbortSignal):
Promise<{ notebook: ResearchNotebook; report: ResearchNotebookMigration }> {
  signal.throwIfAborted();
  if (previous.manifest.dataset_sha256 === current.manifest.dataset_sha256)
    throw new Error('兩份資料包是同一版本；請直接還原研究筆記，不需要轉移。');
  const book = validateResearchNotebook(previousBook, previous);
  const located = book.notes.map(note => {
    const position = previous.locate(note.citation), source = previous.manifest.sources[position.source];
    if (!source) throw new Error('研究筆記引用的來源不存在；未轉移任何筆記。');
    return { note, position, group: groupKey(source.kind, source.category) };
  });
  const wanted = new Set(located.map(value => value.group));
  const before = await indexGroups(previous, wanted, signal);
  const after = await indexGroups(current, wanted, signal);
  signal.throwIfAborted();
  const items: ResearchNoteMigrationItem[] = [], carried: ResearchNote[] = [];
  for (const { note, position, group } of located) {
    const print = before.fingerprintsBySource.get(position.source)?.[position.occurrence];
    if (print === undefined) throw new Error('無法建立舊版原文比對值；未轉移任何筆記。');
    const key = `${group}\u0000${print}`, older = before.index.get(key) ?? [], newer = after.index.get(key) ?? [];
    const rank = older.findIndex(value => value.source === position.source && value.occurrence === position.occurrence);
    const target = rank >= 0 ? newer[rank] : undefined;
    const citation = target ? current.citation(target.source, target.occurrence) : null;
    const status: ResearchNoteMigrationStatus = !citation ? 'source_changed_or_missing'
      : older.length === 1 && newer.length === 1 ? 'carried_exact' : 'carried_identical_duplicate';
    items.push({ id: note.id, kind: note.kind, text: note.text, status, previous_citation: note.citation, citation,
      previous_identical_occurrences: older.length, current_identical_occurrences: newer.length });
    if (citation) carried.push({ ...note, citation });
  }
  const notebook = validateResearchNotebook({ schema: 'healthbank.research-notes.v1', dataset_sha256: current.manifest.dataset_sha256, notes: carried }, current);
  const count = (status: ResearchNoteMigrationStatus) => items.filter(item => item.status === status).length;
  const report: ResearchNotebookMigration = {
    schema: 'healthbank.research-notes-migration.v1',
    previous_dataset_sha256: previous.manifest.dataset_sha256,
    dataset_sha256: current.manifest.dataset_sha256,
    comparison: 'exact_cited_original_content',
    excluded_reference_fields: RESEARCH_FINGERPRINT_EXCLUSIONS,
    limitations: [...LIMITATIONS],
    summary: { notes: items.length, carried_exact: count('carried_exact'), carried_identical_duplicate: count('carried_identical_duplicate'),
      review_required: count('source_changed_or_missing') },
    items,
  };
  return { notebook, report };
}

export function writeResearchMigrationReport(report: ResearchNotebookMigration): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}
