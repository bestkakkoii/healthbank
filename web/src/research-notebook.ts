// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import type { ResearchSnapshot } from './research-snapshot.ts';
import { parseStrictJSON } from './strict-json.ts';
import { isObject } from './model.ts';

export const MAX_RESEARCH_NOTES = 200;
export const MAX_RESEARCH_NOTE_BYTES = 4 * 1024 * 1024;
export type ResearchNoteKind = 'question' | 'hypothesis' | 'personal_note';
export interface ResearchNote { id: string; kind: ResearchNoteKind; text: string; citation: string }
export interface ResearchNotebook { schema: 'healthbank.research-notes.v1'; dataset_sha256: string; notes: ResearchNote[] }
function invalid(): never { throw new Error('研究筆記格式、引用版本或容量不符；原有筆記未被取代。'); }
function object(value: unknown, keys: string[]): Record<string, unknown> {
  if (!isObject(value) || Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) return invalid();
  return value;
}
export function emptyResearchNotebook(snapshot: ResearchSnapshot): ResearchNotebook {
  return { schema: 'healthbank.research-notes.v1', dataset_sha256: snapshot.manifest.dataset_sha256, notes: [] };
}
export function validateResearchNotebook(value: unknown, snapshot: ResearchSnapshot): ResearchNotebook {
  const book = object(value, ['schema', 'dataset_sha256', 'notes']);
  if (book['schema'] !== 'healthbank.research-notes.v1' || book['dataset_sha256'] !== snapshot.manifest.dataset_sha256 ||
    !Array.isArray(book['notes']) || book['notes'].length > MAX_RESEARCH_NOTES) return invalid();
  const ids = new Set<string>(), notes: ResearchNote[] = [];
  for (const raw of book['notes']) {
    const note = object(raw, ['id', 'kind', 'text', 'citation']);
    const id = note['id'], kind = note['kind'], text = note['text'], citation = note['citation'];
    if (typeof id !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id) || ids.has(id) ||
      typeof text !== 'string' || !text.trim() || text.length > 4096 || /[\uD800-\uDFFF]/u.test(text) ||
      typeof citation !== 'string' || citation.length > 512) return invalid();
    if (kind !== 'question' && kind !== 'hypothesis' && kind !== 'personal_note') return invalid();
    snapshot.validateCitation(citation); ids.add(id); notes.push({ id, kind, text, citation });
  }
  const result: ResearchNotebook = { schema: 'healthbank.research-notes.v1', dataset_sha256: snapshot.manifest.dataset_sha256, notes };
  if (new TextEncoder().encode(`${JSON.stringify(result, null, 2)}\n`).length > MAX_RESEARCH_NOTE_BYTES) return invalid();
  return result;
}
export function readResearchNotebook(bytes: Uint8Array, snapshot: ResearchSnapshot): ResearchNotebook {
  if (!bytes.length || bytes.length > MAX_RESEARCH_NOTE_BYTES) return invalid();
  return validateResearchNotebook(parseStrictJSON(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), snapshot);
}
export function writeResearchNotebook(book: ResearchNotebook, snapshot: ResearchSnapshot): string {
  const content = `${JSON.stringify(validateResearchNotebook(book, snapshot), null, 2)}\n`;
  if (new TextEncoder().encode(content).length > MAX_RESEARCH_NOTE_BYTES) return invalid();
  return content;
}
export function putResearchNote(book: ResearchNotebook, note: ResearchNote, snapshot: ResearchSnapshot): ResearchNotebook {
  const found = book.notes.some(value => value.id === note.id);
  return validateResearchNotebook({ ...book, notes: found ? book.notes.map(value => value.id === note.id ? note : value) : [...book.notes, note] }, snapshot);
}
export function deleteResearchNote(book: ResearchNotebook, id: string, snapshot: ResearchSnapshot): ResearchNotebook {
  const current = validateResearchNotebook(book, snapshot);
  if (!current.notes.some(note => note.id === id)) throw new Error('找不到指定研究筆記；未刪除其他筆記。');
  return { ...current, notes: current.notes.filter(note => note.id !== id) };
}
