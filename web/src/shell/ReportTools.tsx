// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { useSyncExternalStore } from 'react';
import { laboratoryCoverageStatus, laboratoryDateSummary } from '../coverage-status';
import { dateLabel } from '../model';
import { Alert, Icon } from '../ui';
import { useWorkspaceContext } from '../workspace-context';

const narrow = window.matchMedia('(max-width: 780px)');
function subscribe(update: () => void) {
  narrow.addEventListener('change', update);
  return () => narrow.removeEventListener('change', update);
}

export function ReportActions({ belowCards = false }: { belowCards?: boolean }) {
  const { assessmentStale, exportCsv, selectedExportRecords, setPrintOpen, view } = useWorkspaceContext();
  const mobile = useSyncExternalStore(subscribe, () => narrow.matches, () => false);
  if (belowCards !== (mobile && view === 'overview')) return null;
  return (
    <>
      <button
        className="button secondary"
        onClick={exportCsv}
        title={`目前篩選 ${selectedExportRecords.length} 筆；${laboratoryDateSummary(selectedExportRecords)}`}
        disabled={assessmentStale}
      >
        <Icon name="download" size={18} />
        <span>匯出篩選的 {selectedExportRecords.length} 筆 CSV</span>
      </button>
      <button
        className="button secondary print-button"
        title="由全部已取得資料製作專用報表；可另選分享範圍與排版。"
        onClick={() => setPrintOpen(true)}
        disabled={assessmentStale}
      >
        <Icon name="print" size={18} />
        <span>列印／PDF</span>
      </button>
    </>
  );
}

export function ReportNotices() {
  const { report, session, isDemo } = useWorkspaceContext();
  return <>
    {report.official_query && (
      <Alert>
        <strong>本次取得 {report.records.length} 筆原始結果</strong>
        <br />
        查詢方式：{report.official_query.mode === 'all_history' ? '全部歷史' : '自訂期間'}。
        <br />
        實際送出查詢範圍：{dateLabel(report.official_query.start_date)}～
        {dateLabel(report.official_query.end_date)}；
        {laboratoryCoverageStatus(report, session.mode).summary}
        {report.official_query.mode === 'all_history' && (
          <>
            <br />
            全部歷史從民國1年起查詢；實際可提供的歷史資料依健康存摺，這不是官方資料最早年度。
          </>
        )}
      </Alert>
    )}
    {report.warnings
      .filter((warning) => !isDemo || !warning.startsWith('示範模式：'))
      .map((warning, index) => (
        <Alert tone="warning" key={`${warning}-${index}`}>
          {warning}
        </Alert>
      ))}
    {!report.complete && !report.official_query && report.records.length > 0 && (
      <Alert tone="warning">
        目前資料可能不完整。比較表僅呈現已取得的紀錄；缺少的日期不表示未曾檢驗。
      </Alert>
    )}
  </>;
}
