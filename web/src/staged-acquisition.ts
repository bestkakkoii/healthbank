// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { acquireHealthData, MAX_DETAIL_REQUESTS_PER_RUN, type AcquisitionOptions } from './data-acquisition.ts';
import { detachHealthDataWorkspace } from './health-dataset.ts';
import { emptyHealthData, healthDataEntryCount, HealthDataLimitError, MAX_HEALTH_DATA_ENTRIES,
  pendingDetailReferences, validAcquisitionQuery, type DownloadedAttachment, type HealthDataSnapshot } from './health-data.ts';

export interface StagedAcquisition {
  retained: HealthDataSnapshot;
  retainedAttachments: DownloadedAttachment[];
  candidate: HealthDataSnapshot;
  // Ready means the requested traversal succeeded, not that the source supplied
  // every historical record. Source coverage and completeness remain unchanged.
  status: 'running' | 'ready' | 'partial' | 'cancelled' | 'expired';
}
export type StagedAcquisitionOptions = Omit<AcquisitionOptions, 'mode' | 'onUpdate'> & {
  attachments?: DownloadedAttachment[];
  onUpdate: (state: StagedAcquisition) => void;
};

// AbortSignal is mutable across awaits; do not narrow its property for the run.
function aborted(signal: AbortSignal): boolean { return signal.aborted; }

// One caller owns this run and its signal, including session-generation changes.
// No persistence, preparation actions or automatic replacement of displayed data.
// Retained and candidate records share the ordinary aggregate entry ceiling.
export async function stageHealthDataRefresh(options: StagedAcquisitionOptions): Promise<StagedAcquisition> {
  if (!validAcquisitionQuery(options.query)) throw new Error('請填寫完整且有效的查詢起迄日期。');
  const configured = options.limits?.entries ?? MAX_HEALTH_DATA_ENTRIES;
  const detailRequests = options.limits?.detailRequests ?? MAX_DETAIL_REQUESTS_PER_RUN;
  if (![configured, detailRequests].every(value => Number.isSafeInteger(value) && value >= 0))
    throw new HealthDataLimitError('資料取得容量必須是非負安全整數。');
  const remaining = Math.min(configured, MAX_HEALTH_DATA_ENTRIES) - healthDataEntryCount(options.snapshot);
  if (remaining < 0) throw new HealthDataLimitError('現有資料已超出本輪取得容量，請先保存資料包並調整取得範圍。');
  const retained = detachHealthDataWorkspace(options.snapshot, options.attachments ?? []);
  let state: StagedAcquisition = { retained: retained.snapshot, retainedAttachments: retained.attachments, candidate: emptyHealthData(),
    status: aborted(options.signal) ? 'cancelled' : 'running' };
  if (aborted(options.signal)) return state;
  // Publish the read-only baseline before any source call can retire handles.
  options.onUpdate(state);
  const result = await acquireHealthData({ ...options, mode: 'refresh', snapshot: emptyHealthData(),
    limits: { entries: remaining, detailRequests },
    onUpdate: candidate => { state = { ...state, candidate }; options.onUpdate(state); },
  });
  if (result.expired) {
    state = { retained: emptyHealthData(), retainedAttachments: [], candidate: emptyHealthData(), status: 'expired' };
  } else {
    const candidate = { ...result.snapshot, states: Object.fromEntries(Object.entries(result.snapshot.states)
      .map(([category, value]) => [category, value.status === 'loading' ? { ...value, status: 'cancelled' as const } : value])) };
    const ready = options.categories.every(category => candidate.states[category]?.status === 'ready' &&
      Object.hasOwn(candidate.reports, category) && pendingDetailReferences(candidate, category).length === 0);
    state = { ...state, candidate, status: aborted(options.signal) ? 'cancelled' : ready ? 'ready' : 'partial' };
  }
  if (!aborted(options.signal)) options.onUpdate(state);
  return state;
}
