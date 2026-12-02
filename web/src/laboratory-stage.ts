// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import type { LiveReportResponse, ReportResponse, Session, StagedLaboratory } from './api';
import { portableRows } from './portable-report.ts';

export type StageReconciliation = { status: 'matched'; report: LiveReportResponse } |
  { status: 'not_matched' | 'session_changed' };

function sourceIdentity(report: ReportResponse): string {
  const query = report.official_query;
  return JSON.stringify([portableRows(report.records), report.fetched_at, report.complete,
    query ? [query.mode, query.start_date, query.end_date, query.reported_count] : null, report.cache_provenance ?? null]);
}

// A lost mutation response is never permission to replay it. Reconcile the
// current server result under two matching revision reads; matching content is
// not proof of which request installed it, so expose that narrower outcome.
export async function reconcileLaboratoryStage(stage: StagedLaboratory, signal: AbortSignal,
  readSession: (signal: AbortSignal) => Promise<Session>,
  readReport: (signal: AbortSignal) => Promise<LiveReportResponse>): Promise<StageReconciliation> {
  return reconcileCurrentLaboratory(stage.report, stage.report.session_token, signal, readSession, readReport, stage.base_report_revision + 1);
}

export async function reconcileCurrentLaboratory(expected: ReportResponse, token: string, signal: AbortSignal,
  readSession: (signal: AbortSignal) => Promise<Session>, readReport: (signal: AbortSignal) => Promise<LiveReportResponse>,
  requiredRevision?: number): Promise<StageReconciliation> {
  const sameSession = (session: Session) => session.mode === 'official' && session.authenticated && session.csrf_token === token;
  const before = await readSession(signal); signal.throwIfAborted();
  if (!sameSession(before)) return { status: 'session_changed' };
  if (!Number.isSafeInteger(before.report_revision) || requiredRevision !== undefined && before.report_revision !== requiredRevision)
    return { status: 'not_matched' };
  const report = await readReport(signal); signal.throwIfAborted();
  const after = await readSession(signal); signal.throwIfAborted();
  if (!sameSession(after) || report.session_token !== token) return { status: 'session_changed' };
  if (after.report_revision !== before.report_revision || sourceIdentity(report) !== sourceIdentity(expected))
    return { status: 'not_matched' };
  return { status: 'matched', report };
}
