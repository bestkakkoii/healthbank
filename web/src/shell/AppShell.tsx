// Copyright (c) 2026 bestkakkoii llc.
// SPDX-License-Identifier: MIT
import { BaselineDialog, DetailDialog, ImportDialog, LoginDialog } from '../Dialogs';
import { ClinicalComparison } from '../ClinicalComparison';
import { AnalysisExport, PortableReportExport } from '../AnalysisTools';
import { PersonalRecords } from '../PersonalRecords';
import { CoverageSummary } from '../SupplementaryData';
import { NativePrintReport } from '../NativePrintReport';
import { PrintReport } from '../PrintReport';
import { ReportActions, ReportNotices } from './ReportTools';
import { AnalysisStamp } from '../AnalysisContext';
import { PrivacyNotice } from '../PrivacyNotice';
import { formatTime } from '../model';
import { Alert, Copyright, Icon, Loading, Modal } from '../ui';
import { Reading } from '../Reading';
import { SyncStatus } from '../SyncStatus';
import { Activity, useEffect, useState } from 'react';
import { onUpdateReady } from '../pwa';
import { useWorkspaceContext } from '../workspace-context';
import { preload } from '../views/load';
import type { ReactNode } from 'react';

export default function AppShell({children}: {children: ReactNode}) {
  const { loadSource, NAV, assessmentStale, auto, baseline, busy, cacheWorkspace, catalog, configurableKeys, controlsBusy, customBaselineCount, dataSnapshot, datasetExportReport, datasetVersion, dateFrom, dateTo, detail, error, filteredGroups, groups, importFile, importOpen, isDemo, loggedIn, loginOpen, logout, mainHeading, message, nav, navigate, openLogin, openTrend, persisted, printOpen, rangeAction, rangeOpen, reassessReports, reconcileFailedSessionMutation, reconcileObservedSession, report, restoreAllBaselines, restoreBaselinesError, restoreBaselinesOpen, saveOverride, selectedExportRecords, session, sessionGeneration, setBaseline, setDateFrom, setDateTo, setDetail, setError, setImportOpen, setLoginOpen, setPrintOpen, setRangeOpen, setRestoreBaselinesOpen, settings, settingsBusy, today, trendGroup, view, workspaceCatalog, year } = useWorkspaceContext();
  const [sheet, setSheet] = useState<'更多' | '字體大小' | '更新情形' | null>(null);
  const welcome = session.mode === 'anonymous' && !report.records.length && view !== 'data' && view !== 'settings';
  const status = auto.running ? '正在更新…' : auto.state.phase === 'fresh' ?
    '資料已是最新' + (auto.state.updatedAt ? ' · ' + formatTime(auto.state.updatedAt) : '') :
    auto.state.phase === 'offline' ? '目前沒有網路' :
    auto.state.phase === 'failed' ? '更新失敗' : auto.state.phase === 'signed-out' ? '請重新登入' : '這是存在本機的資料';
  const overviewCoverage = view === 'overview' && report.records.length > 0 && !!report.official_query;
  const [applyUpdate, setApplyUpdate] = useState<(() => void) | null>(null);
  useEffect(() => onUpdateReady(activate => { setApplyUpdate(() => activate); }), []);
  return (<>
    <NativePrintReport report={datasetExportReport} snapshot={dataSnapshot} categories={workspaceCatalog} mode={session.mode} version={session.version} reportOpen={printOpen} />
    <div className={welcome ? "app-shell landing" : "app-shell"}>
      <a className="skip-link" href="#main-content">
        跳到主要內容
      </a>
      <aside className="sidebar" aria-label="主要導覽">
        <div className="brand">
          <div className="brand-mark">
            <Icon name="heart" size={28} />
          </div>
          <div>
            <b>健康映覽</b>
            <span>HEALTHBANK · BY BESTKAKKOII</span>
          </div>
        </div>
        <div className="workspace-label">個人健康工作站</div>
        <nav>
          {NAV.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${view === item.id ? 'active' : ''}`}
              onPointerEnter={() => { preload(item.id); loadSource(item.id, true); }} onFocus={() => { preload(item.id); loadSource(item.id, true); }} onTouchStart={() => preload(item.id)} onClick={() => navigate(item.id)}
              aria-current={view === item.id ? 'page' : undefined}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {view === item.id && <span className="nav-active-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="session-card" data-phase={auto.state.phase}>
            <span className={`status-dot ${persisted ? 'connected' : ''}`} />
            <div>
              <b>
                {isDemo
                  ? '合成示範資料'
                  : persisted
                    ? '已連接健康存摺'
                    : session.mode === 'import'
                      ? '檔案匯入模式'
                      : '尚未連接資料'}
              </b>
              <span>{persisted ? '個人設定跨裝置同步' : '醫療資料僅供本次瀏覽'}</span>
            </div>
          </div>
          <div className="sidebar-meta">
            <span>bestkakkoii llc.</span>
            <span>{session.version ? `v${session.version.replace(/^v/, '')}` : 'v1'}</span>
          </div>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <button className="sync-line" onClick={() => setSheet('更新情形')}><span aria-hidden="true">●</span> {status}</button>
          <div className="topbar-actions">
            <button className="button quiet reading-pill" aria-label="字體大小" onClick={() => setSheet('字體大小')}><span aria-hidden="true">Aa</span> 字體大小</button>
            {!isDemo && session.mode !== 'anonymous' && (
              <button
                className="button quiet topbar-session"
                onClick={() => { auto.cancel(); void logout(); }}
                disabled={controlsBusy && !auto.running}
              >
                <Icon name="logout" size={18} />
                <span>登出</span>
              </button>
            )}
          </div>
        </header>

        <main id="main-content" className="main-content">
          {isDemo && <div className="demo-banner"><span>示範資料，不是真人資料</span><button className="text-button" onClick={() => void logout()} disabled={controlsBusy}>離開示範</button></div>}
          <div className="page-heading">
            <h1 ref={mainHeading} tabIndex={-1}>{nav.short}</h1>
            {view !== 'settings' && <button className="button secondary more" onClick={() => setSheet('更多')}>⋯ 更多</button>}
          </div>
          {sheet && <Modal title={sheet} onClose={() => setSheet(null)}>
            {sheet === '字體大小' ? <Reading /> : sheet === '更新情形' ?
              <SyncStatus state={auto.state} now={auto.now} onSync={auto.sync} onCancel={auto.cancel} onLogin={() => { setSheet(null); openLogin(); }} disabled={controlsBusy} /> :
              <div className="more-list" onClick={e => { if ((e.target as Element).closest('.print-button')) setSheet(null); }}>
                {report.records.length ? <ReportActions /> : <button className="button secondary" onClick={() => { setSheet(null); setPrintOpen(true); }} disabled={!Object.keys(dataSnapshot.reports).length}>列印或存成 PDF</button>}
                {view === 'trends' && trendGroup && <button className="button secondary" disabled={controlsBusy || !configurableKeys.includes(trendGroup.configurationKey)} onClick={() => { setSheet(null); setBaseline(trendGroup); }}>設定我的目標值</button>}
                {persisted && view === 'data' && <button className="button secondary" onClick={() => { setSheet(null); setRangeOpen(!rangeOpen); }} disabled={controlsBusy || cacheWorkspace}>選擇查詢日期</button>}
                {view !== 'data' && <AnalysisStamp />}

              </div>}
          </Modal>}
          {cacheWorkspace && <Alert>目前顯示這部裝置保存的資料。原始取得時間：{formatTime(auto.state.updatedAt ?? '')}</Alert>}
          {rangeOpen && persisted && (
            <form
              id="report-date-range"
              className="date-range-panel"
              aria-label="指定查詢期間"
              action={rangeAction}
            >
              <label className="field">
                開始日期
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(event) => setDateFrom(event.target.value)}
                  max={dateTo || today()}
                  required
                  disabled={controlsBusy}
                />
              </label>
              <span className="date-range-separator">至</span>
              <label className="field">
                結束日期
                <input
                  type="date"
                  value={dateTo}
                  onChange={(event) => setDateTo(event.target.value)}
                  min={dateFrom}
                  max={today()}
                  required
                  disabled={controlsBusy}
                />
              </label>
              <button className="button primary" type="submit" disabled={controlsBusy}>
                取得此範圍
              </button>
            </form>
          )}

          <div className="print-only print-heading">
            <p>{isDemo ? '合成示範報告 · 非真實醫療資料' : '個人檢驗報告'}</p>
            <p>
              範圍：{year === 'all' ? '全部年度' : `${year} 年`} · 資料取得時間：
              {formatTime(report.fetched_at)}（臺灣時間）
            </p>
          </div>
          {applyUpdate && (
            <Alert>
              健康映覽有新版本。更新只需幾秒；尚未保存的匯入資料需要重新開啟。
              <button className="text-button" onClick={applyUpdate}>
                立即更新
              </button>
            </Alert>
          )}
          {error && (
            <div className="dismissible-notice">
              <Alert tone="error">{error}</Alert>
              <button
                className="icon-button"
                aria-label="關閉錯誤訊息"
                onClick={() => setError('')}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
          )}
          {message && (
            <div className="toast" role="status">
              <Icon name="check" size={18} />
              {message}
            </div>
          )}
          {busy && <div className="operation-progress"><Loading label={busy} /></div>}
          {assessmentStale && (
            <Alert tone="warning">
              設定已儲存，但目前顏色尚未完成重新判讀。
              <button
                className="text-button"
                onClick={() => { void reassessReports(); }}
                disabled={controlsBusy}
              >
                重新套用設定
              </button>
            </Alert>
          )}
          {children}
          {view !== 'data' && !overviewCoverage && <ReportNotices />}
          {(view === 'comparison' || view === 'trends' || view === 'settings') && <details className="panel compact-disclosure"><summary>專業資訊</summary><ClinicalComparison records={report.records} /></details>}
          {view !== 'settings' && view !== 'data' && !overviewCoverage && <CoverageSummary report={report} mode={session.mode} />}

          {report.records.length > 0 && view !== 'settings' && view !== 'data' && <details className="panel compact-disclosure export-tools"><summary>匯出與分享</summary><AnalysisExport records={view === 'trends' && trendGroup ? trendGroup.records : filteredGroups.flatMap(group => group.records)} /><PortableReportExport records={report.records} /></details>}
          <Activity mode={view === 'trends' || view === 'settings' ? 'visible' : 'hidden'}><PersonalRecords key={`${session.mode}:${session.profile_key || report.fetched_at}`} profileKey={session.profile_key ?? ''} /></Activity>
          <div className="print-only print-running-footer">
            <Copyright />
          </div>
          <footer className="page-footer">
            <div>
              <span>健康映覽</span>
              <span>醫療資料整理與長期追蹤</span>
            </div>
            <Copyright />
            <span className="footer-note">{welcome ? '獨立開源工具，非健保署官方服務。' : '顏色為整理提示，請結合完整病史與專業判斷。'} · MIT License</span>
            {welcome && <button type="button" className="text-button" onClick={() => navigate('data')}>還原備份的紀錄</button>}
            <PrivacyNotice />
          </footer>
        </main>
      </div>

      <nav className="mobile-nav" aria-label="行動版主要導覽">
        {NAV.map((item) => (
          <button
            key={item.id}
            onPointerEnter={() => { preload(item.id); loadSource(item.id, true); }} onFocus={() => { preload(item.id); loadSource(item.id, true); }} onTouchStart={() => preload(item.id)} onClick={() => navigate(item.id)}
            className={view === item.id ? 'active' : ''}
            aria-current={view === item.id ? 'page' : undefined}
          >
            <Icon name={item.icon} size={21} />
            <span>{item.short}</span>
          </button>
        ))}
      </nav>
      {loginOpen && <LoginDialog onClose={() => setLoginOpen(false)} onLogin={loggedIn}
        onSession={reconcileObservedSession}
        onFailure={failure => reconcileFailedSessionMutation(failure, sessionGeneration.current)} />}
      {importOpen && <ImportDialog onClose={() => setImportOpen(false)} onImport={importFile} />}
      {printOpen && <PrintReport key={`print:${session.mode}:${datasetVersion}`} report={datasetExportReport} snapshot={dataSnapshot} categories={workspaceCatalog}
        selectedLaboratory={selectedExportRecords} mode={session.mode} version={session.version} onClose={() => setPrintOpen(false)} />}
      {detail && (
        <DetailDialog
          record={detail}
          catalog={catalog}
          canConfigure={!controlsBusy && configurableKeys.includes(detail.configuration_key)}
          onClose={() => setDetail(null)}
          onTrend={() => {
            const group = groups.find((group) =>
              group.records.some((record) => record.id === detail.id),
            );
            if (group) openTrend(group.id);
          }}
          onConfigure={() => {
            const group = groups.find((group) =>
              group.records.some((record) => record.id === detail.id),
            );
            setDetail(null);
            if (group) setBaseline(group);
          }}
        />
      )}
      {baseline && (
        <BaselineDialog
          group={baseline}
          catalog={catalog}
          override={settings.overrides[baseline.configurationKey]}
          onSave={saveOverride}
          onClose={() => setBaseline(null)}
          persisted={persisted}
        />
      )}
      {restoreBaselinesOpen && (
        <Modal
          title="還原全部預設基準"
          subtitle={`將清除 ${customBaselineCount} 項個人基準調整`}
          onClose={() => setRestoreBaselinesOpen(false)}
          busy={settingsBusy}
        >
          <p className="helper-text">
            所有項目會重新使用內建分類、適用的獨立警示及各筆原院參考值。已匯入的檢驗結果、關注項目、顯示模式與閱讀字級均會保留。
          </p>
          {restoreBaselinesError && <Alert tone="error">{restoreBaselinesError}</Alert>}
          <div className="dialog-actions">
            <button className="button secondary" onClick={() => setRestoreBaselinesOpen(false)} disabled={controlsBusy}>
              保留個人基準
            </button>
            <button className="button primary" onClick={() => void restoreAllBaselines()} disabled={controlsBusy || customBaselineCount === 0}>
              {settingsBusy ? <Loading label="還原中…" /> : '還原全部基準'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  </>);
}
