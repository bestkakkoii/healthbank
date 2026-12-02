// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { importDataset, MAX_DATASET_BYTES, type DatasetProducer } from './health-dataset.ts';
import { hashArchiveBlob } from './archive-integrity.ts';
import { isObject } from './model.ts';

export interface ResearchSource {
  readonly kind: 'laboratory' | 'list' | 'detail' | 'attachment';
  readonly category: string;
  readonly path: string;
  readonly occurrences: number;
}
export interface ResearchManifest {
  readonly schema: 'healthbank.research-snapshot.v1';
  readonly dataset_sha256: string;
  readonly dataset_bytes: number;
  readonly exported_at: string;
  readonly producer: Readonly<DatasetProducer> | null;
  readonly sources: readonly Readonly<ResearchSource>[];
}
export interface ResearchSearchResult {
  dataset_sha256: string; query: string; scanned: number; matches: number;
  hits: { citation: string; category: string; kind: ResearchSource['kind']; excerpt: string }[];
}
function matchingText(value: unknown, query: string): string | null {
  if (typeof value === 'string') {
    const position = value.indexOf(query);
    if (position < 0) return null;
    const start = Math.max(0, position - 40);
    return `${start ? '…' : ''}${value.slice(start, start + 240)}${value.length > start + 240 ? '…' : ''}`;
  }
  if (Array.isArray(value)) {
    for (const item of value) { const found = matchingText(item, query); if (found !== null) return found; }
  } else if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      if (key === 'data_base64') continue;
      const found = matchingText(item, query); if (found !== null) return found;
    }
  }
  return null;
}
export interface ResearchSnapshot {
  readonly manifest: Readonly<ResearchManifest>;
  citation(source: number, occurrence: number): string;
  resolve(citation: string): unknown;
  validateCitation(citation: string): void;
  locate(citation: string): { source: number; occurrence: number };
  fingerprints(source: number, signal: AbortSignal): Promise<readonly string[]>;
  search(query: string, signal: AbortSignal, limit?: number): Promise<ResearchSearchResult>;
}
function rejected(message: string): never { throw new Error(`研究引用無法使用：${message}`); }

/** Export-local archive references are rewritten on every dataset export, so
 * they cannot identify one source occurrence across two snapshots. Attachment
 * bytes are represented by their SHA-256; everything else is compared exactly.
 */
export const RESEARCH_FINGERPRINT_EXCLUSIONS = Object.freeze({
  laboratory: Object.freeze([] as string[]),
  list: Object.freeze(['detail_id', 'attachments[].id']),
  detail: Object.freeze(['detail_id', 'attachments[].id']),
  attachment: Object.freeze(['id', 'data_base64']),
});
function without(value: Record<string, unknown>, excluded: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !excluded.includes(key)));
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (isObject(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
function fingerprintProjection(kind: ResearchSource['kind'], value: unknown): unknown {
  if (!isObject(value) || kind === 'laboratory') return value;
  if (kind === 'attachment') return without(value, ['id', 'data_base64']);
  const entry = without(value, ['detail_id']), files = entry['attachments'];
  if (Array.isArray(files)) entry['attachments'] = files.map((file: unknown) => isObject(file) ? without(file, ['id']) : file);
  return entry;
}
const fingerprintEncoder = new TextEncoder();

/** Owns one immutable Blob; no network, storage or official session mutation.
 * Exact original bytes define identity, including BOM/whitespace. Callers own
 * cancellation and release this object on clear, account change or unmount.
 */
export async function openResearchSnapshot(file: Blob, signal: AbortSignal): Promise<ResearchSnapshot> {
  signal.throwIfAborted();
  if (file.size === 0 || file.size > MAX_DATASET_BYTES) return rejected('資料包必須介於 1 byte 與 128 MiB。');
  const original = file.slice();
  const bytes = new Uint8Array(await original.arrayBuffer()); signal.throwIfAborted();
  const dataset = await importDataset(bytes); signal.throwIfAborted();
  const digest = await hashArchiveBlob(original, signal); signal.throwIfAborted();
  // importDataset already checked duplicate keys, schema, strings and attachments.
  const document: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (!isObject(document) || !isObject(document['laboratory']) || !Array.isArray(document['laboratory']['records']))
    return rejected('已驗證的資料包結構不一致。');
  const sources: ResearchSource[] = [{ kind: 'laboratory', category: 'laboratory', path: '/laboratory/records',
    occurrences: document['laboratory']['records'].length }];
  for (const [category, report] of Object.entries(dataset.snapshot.reports))
    sources.push({ kind: 'list', category, path: `/data/reports/${category}/entries`, occurrences: report.entries.length });
  for (const [category, details] of Object.entries(dataset.snapshot.details))
    for (const [id, report] of Object.entries(details))
      sources.push({ kind: 'detail', category, path: `/data/details/${category}/${id}/entries`, occurrences: report.entries.length });
  sources.push({ kind: 'attachment', category: 'attachments', path: '/attachments', occurrences: dataset.attachments.length });
  const manifest: Readonly<ResearchManifest> = Object.freeze({ schema: 'healthbank.research-snapshot.v1',
    dataset_sha256: digest, dataset_bytes: original.size, exported_at: dataset.exportedAt,
    producer: dataset.producer ? Object.freeze({ ...dataset.producer }) : null,
    sources: Object.freeze(sources.map(source => Object.freeze(source))) });
  const prefix = `sha256:${digest}#`;
  function citation(source: number, occurrence: number): string {
    if (!Number.isSafeInteger(source) || !Number.isSafeInteger(occurrence)) return rejected('位置必須為整數。');
    const selected = manifest.sources[source];
    if (!selected || occurrence < 0 || occurrence >= selected.occurrences) return rejected('指定筆次不在這份快照中。');
    return `${prefix}${selected.path}/${occurrence}`;
  }
  function referencePath(reference: string): string {
    if (reference.length > 512 || !reference.startsWith(prefix)) return rejected('檔案版本不符。');
    const path = reference.slice(prefix.length), split = path.lastIndexOf('/'), indexText = path.slice(split + 1);
    if (!/^(0|[1-9][0-9]*)$/.test(indexText)) return rejected('筆次格式不正確。');
    const source = manifest.sources.find(value => value.path === path.slice(0, split)), index = Number(indexText);
    if (!source || !Number.isSafeInteger(index) || index >= source.occurrences) return rejected('來源或筆次不存在。');
    return path;
  }
  function validateCitation(reference: string): void { referencePath(reference); }
  function resolve(reference: string): unknown { return structuredClone(originalAt(referencePath(reference))); }
  function locate(reference: string): { source: number; occurrence: number } {
    const path = referencePath(reference), split = path.lastIndexOf('/');
    const source = manifest.sources.findIndex(value => value.path === path.slice(0, split));
    return { source, occurrence: Number(path.slice(split + 1)) };
  }
  /** SHA-256 of a canonical, key-sorted projection of each occurrence, in
   * source order. Duplicate occurrences keep equal fingerprints; equality
   * means identical cited content, not proof of one official event.
   */
  async function fingerprints(source: number, fingerprintSignal: AbortSignal): Promise<readonly string[]> {
    fingerprintSignal.throwIfAborted();
    const selected = Number.isSafeInteger(source) ? manifest.sources[source] : undefined;
    if (!selected) return rejected('來源不存在。');
    const entries = originalAt(selected.path); if (!Array.isArray(entries)) return rejected('來源陣列不存在。');
    const result: string[] = [];
    for (let index = 0; index < entries.length; index++) {
      const digest = await crypto.subtle.digest('SHA-256', fingerprintEncoder.encode(canonical(fingerprintProjection(selected.kind, entries[index]))));
      fingerprintSignal.throwIfAborted();
      result.push(Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join(''));
      if (index % 256 === 255) { await new Promise<void>(resolve => setTimeout(resolve, 0)); fingerprintSignal.throwIfAborted(); }
    }
    return Object.freeze(result);
  }
  function originalAt(path: string): unknown {
    let value: unknown = document;
    for (const part of path.slice(1).split('/')) {
      if (Array.isArray(value)) value = value[Number(part)];
      else if (isObject(value) && Object.hasOwn(value, part)) value = value[part];
      else return rejected('原文位置不存在。');
    }
    return value;
  }
  async function search(query: string, searchSignal: AbortSignal, limit = 100): Promise<ResearchSearchResult> {
    searchSignal.throwIfAborted();
    if (!query.trim() || query.length > 200 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100)
      return rejected('搜尋文字需為 1 至 200 字元，顯示筆數需為 1 至 100。');
    const result: ResearchSearchResult = { dataset_sha256: digest, query, scanned: 0, matches: 0, hits: [] };
    const yieldWork = async () => { await new Promise<void>(resolve => setTimeout(resolve, 0)); searchSignal.throwIfAborted(); };
    await yieldWork();
    let work = 0;
    for (let sourceIndex = 0; sourceIndex < manifest.sources.length; sourceIndex++) {
      const source = manifest.sources[sourceIndex]; if (!source) continue;
      const entries = originalAt(source.path); if (!Array.isArray(entries)) return rejected('來源陣列不存在。');
      for (let index = 0; index < entries.length; index++) {
        searchSignal.throwIfAborted(); result.scanned++;
        const excerpt = matchingText(entries[index], query);
        if (excerpt !== null) {
          result.matches++;
          if (result.hits.length < limit) result.hits.push({ citation: citation(sourceIndex, index), category: source.category, kind: source.kind, excerpt });
        }
        if (++work % 64 === 0) await yieldWork();
      }
      if (++work % 64 === 0) await yieldWork();
    }
    searchSignal.throwIfAborted(); return result;
  }
  return Object.freeze({ manifest, citation, resolve, validateCitation, locate, fingerprints, search });
}
