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
import { SyncStatus } from '../SyncStatus';
import { Activity, useEffect, useState } from 'react';
import { onUpdateReady } from '../pwa';
import { useWorkspaceContext } from '../workspace-context';
import { preload } from '../views/load';
import type { ReactNode } from 'react';

export default function AppShell({children}: {children: ReactNode}) {
  const { loadSource, NAV, assessmentStale, auto, baseline, busy, cacheWorkspace, catalog, changeAppearance, configurableKeys, controlsBusy, customBaselineCount, dataSnapshot, datasetExportReport, datasetVersion, dateFrom, dateTo, detail, error, filteredGroups, groups, importFile, importOpen, isDemo, loggedIn, loginOpen, logout, mainHeading, message, nav, navigate, openLogin, openTrend, persisted, printOpen, rangeAction, rangeOpen, reassessReports, reconcileFailedSessionMutation, reconcileObservedSession, report, restoreAllBaselines, restoreBaselinesError, restoreBaselinesOpen, saveOverride, selectedExportRecords, session, sessionGeneration, setBaseline, setDateFrom, setDateTo, setDetail, setError, setImportOpen, setLoginOpen, setPrintOpen, setRangeOpen, setRestoreBaselinesOpen, settings, settingsBusy, today, trendGroup, view, workspaceCatalog, year } = useWorkspaceContext();
  const overviewCoverage = view === 'overview' && report.records.length > 0 && !!report.official_query;
  const [applyUpdate, setApplyUpdate] = useState<(() => void) | null>(null);
  useEffect(() => onUpdateReady(activate => { setApplyUpdate(() => activate); }), []);
  return (<>
    <NativePrintReport report={datasetExportReport} snapshot={dataSnapshot} categories={workspaceCatalog} mode={session.mode} version={session.version} reportOpen={printOpen} />
    <div className="app-shell">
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
          <div className="mobile-brand">
            <Icon name="heart" size={24} />
            <b>健康映覽</b>
          </div>
          <div className="breadcrumb">
            個人健康工作站 <span>/</span> <b>{nav.label}</b>
          </div>
          <div className="topbar-actions">
            <button
              className="icon-button"
              title={`目前：${settings.theme === 'system' ? '跟隨系統' : settings.theme === 'light' ? '淺色模式' : '深色模式'}；點選切換`}
              aria-label="切換淺色、深色與系統外觀"
              onClick={() =>
                changeAppearance({
                  theme:
                    settings.theme === 'system'
                      ? 'light'
                      : settings.theme === 'light'
                        ? 'dark'
                        : 'system',
                })
              }
              disabled={controlsBusy}
            >
              <Icon
                name={
                  settings.theme === 'system'
                    ? 'monitor'
                    : settings.theme === 'light'
                      ? 'sun'
                      : 'moon'
                }
              />
            </button>
            {session.mode !== 'anonymous' && (
              <button
                className="button quiet topbar-session"
                onClick={() => { auto.cancel(); void logout(); }}
                disabled={controlsBusy && !auto.running}
              >
                <Icon name="logout" size={18} />
                <span>{persisted ? '登出' : '結束瀏覽'}</span>
              </button>
            )}
          </div>
        </header>

        <main id="main-content" className="main-content">
          <div className="page-heading">
            <div>
              <span className="eyebrow workspace-eyebrow">健康映覽 · {session.mode === 'official' ? '官方授權資料' : session.mode === 'import' ? '匯入資料工作區' : session.mode === 'demo' ? '合成示範' : '醫療資料工作區'}</span>
              <h1 ref={mainHeading} tabIndex={-1}>
                {nav.label}
                <span className="title-dot">.</span>
              </h1>
              <p>
                {view === 'overview'
                  ? '將每一次檢驗，放回完整的時間脈絡。'
                  : view === 'data'
                    ? '將各來源紀錄放在一起，依自己的方式查找、比較與保存。'
                  : view === 'comparison'
                    ? '保留每一筆原始結果，清楚比較年度與各次檢查。'
                    : view === 'trends'
                      ? '從長期變化，理解單次數值所在的位置。'
                      : '依照自己的追蹤需求，調整閱讀與判讀基準。'}
              </p>
            </div>
            <div className="heading-actions">
              {report.records.length > 0 && view !== 'settings' && view !== 'data' && (
                <ReportActions />
              )}
              {view === 'data' && <>
                <a className="button secondary" href="#dataset-tools">保存／還原資料包</a>
                <button type="button" className="button secondary" onClick={() => setPrintOpen(true)} disabled={controlsBusy || (!report.records.length && !Object.keys(dataSnapshot.reports).length)}>製作列印／PDF 報表</button>
              </>}
              <SyncStatus state={auto.state} now={auto.now} onSync={auto.sync} onCancel={auto.cancel} onLogin={openLogin} disabled={controlsBusy} />
              {persisted && view === 'data' && <button className="button secondary" aria-expanded={rangeOpen} onClick={() => setRangeOpen(!rangeOpen)} disabled={controlsBusy || cacheWorkspace}>指定期間</button>}
            </div>
          </div>

          {(view === 'comparison' || view === 'trends' || view === 'settings') && <details className="panel compact-disclosure"><summary>判讀條件</summary><ClinicalComparison records={report.records} /></details>}
          {view !== 'data' && <AnalysisStamp />}
          {cacheWorkspace && <Alert>目前顯示這部裝置保存的資料。原始取得時間：{formatTime(auto.state.updatedAt ?? '')}</Alert>}
          {view !== 'settings' && view !== 'data' && !overviewCoverage && <CoverageSummary report={report} mode={session.mode} />}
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
          {isDemo && (
            <div className="demo-banner">
              <Icon name="info" />
              <div>
                <b>目前為合成示範資料</b>
                <span>內容不屬於任何真實個人；設定只在示範使用階段生效。</span>
              </div>
              <button className="text-button" onClick={() => void logout()} disabled={controlsBusy}>
                離開示範
                <Icon name="arrow" size={16} />
              </button>
            </div>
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
          {busy && <Loading label={busy} />}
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
          {view !== 'data' && !overviewCoverage && <ReportNotices />}
          {children}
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
            <span className="footer-note">顏色為整理提示，請結合完整病史與專業判斷。 · MIT License</span>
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
