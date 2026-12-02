// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { buildResearchEvidence, researchEvidenceRef } from './research-evidence.ts';
import { RESEARCH_SYSTEM_PROMPT } from './research-model.ts';
import type { ResearchSnapshot } from './research-snapshot.ts';
import { parseStrictJSON } from './strict-json.ts';
import { isObject } from './model.ts';

export const MAX_RESEARCH_ANSWER_BYTES = 32 * 1024;
export interface ResearchClaim { text: string; citations: string[] }
export interface ResearchAnswer {
  task_id: string;
  dataset_sha256: string;
  status: 'unverified';
  claims: ResearchClaim[];
  unknowns: string[];
  originals: { citation: string; original: unknown }[];
}
function invalid(): never { throw new Error('模型回答格式、任務、來源範圍或容量不符；未採用回答。'); }
function object(value: unknown, keys: string[]): Record<string, unknown> {
  if (!isObject(value) || Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) return invalid();
  return value;
}
function nonempty(value: unknown, maximum: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > maximum || /[\uD800-\uDFFF]/u.test(value)) return invalid();
  return value;
}

/** One immutable input/answer scope. The owner must discard it on cancellation,
 * input edits or account changes. Validation establishes references, not truth.
 * No model-supplied field can replace the original values read from the snapshot.
 */
export function createResearchAnswerTask(snapshot: ResearchSnapshot, question: string, citations: readonly string[]) {
  return createAnswerTask(snapshot, citations, buildResearchEvidence(snapshot, question, citations), RESEARCH_SYSTEM_PROMPT);
}

/** Shared by explicit research selections and the question-driven advisor
 * (health_advisor.ts). `evidence` labels its citations E1…En in order; the
 * system prompt travels with the task so a result file binds to both. */
export function createAnswerTask(snapshot: ResearchSnapshot, citations: readonly string[], evidence: string, system: string) {
  const selected = new Set(citations), taskID = crypto.randomUUID();
  // The model cites the evidence labels; each maps to exactly one selected citation.
  const references = citations.map((_, index) => researchEvidenceRef(index));
  const citationByReference = new Map(citations.map((citation, index) => [researchEvidenceRef(index), citation] as const));
  const controller = new AbortController();
  function readAnswer(content: string): ResearchAnswer {
    if (controller.signal.aborted) throw new Error('研究任務已取消；未採用晚到的模型回答。');
    if (!content.length || content.length > MAX_RESEARCH_ANSWER_BYTES ||
      new TextEncoder().encode(content).length > MAX_RESEARCH_ANSWER_BYTES) return invalid();
    const answer = object(parseStrictJSON(content), ['task_id', 'claims', 'unknowns']);
    if (answer['task_id'] !== taskID || !Array.isArray(answer['claims']) || answer['claims'].length > 20 ||
      !Array.isArray(answer['unknowns']) || answer['unknowns'].length > 20 ||
      (!answer['claims'].length && !answer['unknowns'].length)) return invalid();
    const used = new Set<string>(), claims: ResearchClaim[] = [];
    for (const raw of answer['claims']) {
      const claim = object(raw, ['text', 'citations']), text = nonempty(claim['text'], 4096), refs = claim['citations'];
      if (!Array.isArray(refs) || !refs.length || refs.length > 20) return invalid();
      const checked: string[] = [];
      for (const value of refs) {
        const citation = citationByReference.get(nonempty(value, 8));
        if (citation === undefined || !selected.has(citation) || checked.includes(citation)) return invalid();
        snapshot.validateCitation(citation); checked.push(citation); used.add(citation);
      }
      claims.push({ text, citations: checked });
    }
    const unknowns = answer['unknowns'].map(value => nonempty(value, 2048));
    return { task_id: taskID, dataset_sha256: snapshot.manifest.dataset_sha256, status: 'unverified', claims, unknowns,
      originals: [...used].map(citation => ({ citation, original: snapshot.resolve(citation) })) };
  }
  return Object.freeze({ task_id: taskID, evidence, system, citations: Object.freeze([...selected]), references: Object.freeze(references),
    signal: controller.signal, readAnswer, cancel() { controller.abort(); } });
}
