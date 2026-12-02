// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { useEffect, useRef, useState } from 'react';
import { api, ApiError, isSessionInvalidation, readableError, type LiveReportResponse, type ReportResponse, type StagedLaboratory } from './api';
import { reconcileCurrentLaboratory, reconcileLaboratoryStage } from './laboratory-stage';
import { MAX_DETAIL_REQUESTS_PER_RUN } from './data-acquisition';
import { stageHealthDataRefresh, type StagedAcquisition } from './staged-acquisition';
import { healthDataEntryCount, MAX_HEALTH_DATA_ENTRIES, type HealthDataSnapshot, type DownloadedAttachment, type DataCategory } from './health-data';
import { exportDataset, type DatasetProducer } from './health-dataset';
import { downloadText, formatTime } from './model';
import { Alert } from './ui';
import { Button } from './components/ui/button.tsx';

function aborted(signal: AbortSignal): boolean { return signal.aborted; }

interface Comparison {
  acquisition: StagedAcquisition;
  laboratory: ReportResponse;
  stagedLaboratory: StagedLaboratory | null;
  laboratoryError: string;
  categories: DataCategory[];
  producer: DatasetProducer;
}

export function WorkspaceRefresh({ snapshot, attachments, laboratory, categories, producer, sessionToken, disabled, onInstall, onAdopt, onActive, onExpired }: {
  snapshot: HealthDataSnapshot; attachments: DownloadedAttachment[]; laboratory: ReportResponse;
  categories: DataCategory[]; producer: DatasetProducer; sessionToken: string; disabled: boolean;
  onInstall: (snapshot: HealthDataSnapshot, attachments: DownloadedAttachment[], fresh: boolean, laboratory: ReportResponse) => void;
  onAdopt: (report: LiveReportResponse, snapshot: HealthDataSnapshot, attachments: DownloadedAttachment[], signal: AbortSignal) => Promise<void>;
  onActive: (active: boolean) => void; onExpired: () => void;
}) {
  const controller = useRef<AbortController | null>(null);
  const alive = useRef(true);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [selected, setSelected] = useState<'retained' | 'candidate'>('retained');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [adoptionUnknown, setAdoptionUnknown] = useState(false);
  const [adoptionRejected, setAdoptionRejected] = useState(false);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; controller.current?.abort(); };
  }, []);

  function isCurrent(current: AbortController): boolean { return alive.current && controller.current === current; }

  async function start() {
    if (disabled || controller.current || comparison) return;
    const current = new AbortController(); controller.current = current;
    onActive(true); setError(''); setSelected('retained'); setRunning(true); setAdoptionUnknown(false); setAdoptionRejected(false);
    let installed = false;
    const hasInstalled = (): boolean => installed;
    const context = { laboratory, stagedLaboratory: null, laboratoryError: '', categories: [...categories], producer: { ...producer } };
    try {
      const result = await stageHealthDataRefresh({ snapshot, attachments, categories: categories.map(value => value.id),
        query: { from: '', to: '' }, signal: current.signal,
        limits: { entries: MAX_HEALTH_DATA_ENTRIES - laboratory.records.length, detailRequests: MAX_DETAIL_REQUESTS_PER_RUN },
        fetchReport: (category, reference, range, signal) => api.supplementary(category, range.from, range.to, reference, signal),
        classifyFailure: failure => ({ message: readableError(failure), expired: isSessionInvalidation(failure),
          retryable: failure instanceof TypeError || failure instanceof ApiError && [502, 503, 504].includes(failure.status) }),
        onUpdate: acquisition => {
          if (!isCurrent(current)) return;
          if (!installed) {
            installed = true;
            onInstall(acquisition.retained, acquisition.retainedAttachments, false, laboratory);
          }
          setComparison({ ...context, acquisition });
        },
        onProgress: value => {
          if (isCurrent(current))
            setProgress(`${value.phase === 'lists' ? '來源清單' : '明細'} ${value.done}/${value.total}；未成功 ${value.failed}`);
        },
      });
      if (!isCurrent(current)) return;
      if (result.status === 'expired') { setComparison(null); onActive(false); onExpired(); return; }
      let stagedLaboratory: StagedLaboratory | null = null, laboratoryError = '';
      if (!aborted(current.signal)) {
        setProgress('正在取得新一輪檢驗…');
        try {
          const staged = await api.stageReports('', '', current.signal);
          current.signal.throwIfAborted();
          if (laboratory.records.length + staged.report.records.length + healthDataEntryCount(result.retained) + healthDataEntryCount(result.candidate) > MAX_HEALTH_DATA_ENTRIES) {
            await api.discardStagedReport(staged.id, current.signal);
            throw new Error('檢驗及兩輪來源合計超過容量，本輪檢驗未加入；已取得資料仍保留。');
          }
          stagedLaboratory = staged;
        } catch (failure) {
          if (isSessionInvalidation(failure)) { onExpired(); return; }
          laboratoryError = aborted(current.signal) ? '檢驗取得已停止。' : readableError(failure);
        }
      } else laboratoryError = '檢驗尚未取得：本輪已停止。';
      if (!isCurrent(current)) return;
      setComparison({ ...context, stagedLaboratory, laboratoryError, acquisition: { ...result,
        status: aborted(current.signal) ? 'cancelled' : laboratoryError ? 'partial' : result.status } }); setProgress('');
    } catch (failure) {
      if (isCurrent(current)) {
        setError(readableError(failure));
        setComparison(value => value ? { ...value, acquisition: { ...value.acquisition, status: 'partial' } } : null);
        if (!hasInstalled()) onActive(false);
      }
    } finally {
      if (controller.current === current) { controller.current = null; if (alive.current) setRunning(false); }
    }
  }

  function select(which: 'retained' | 'candidate') {
    if (!comparison || controller.current || saving) return;
    onInstall(comparison.acquisition[which], comparison.acquisition.retainedAttachments, which === 'candidate', reportFor(comparison, which));
    setSelected(which);
  }
  async function save(which: 'retained' | 'candidate') {
    if (!comparison || saving) return;
    setSaving(true); setError('');
    try {
      const content = await exportDataset(reportFor(comparison, which), comparison.acquisition[which],
        comparison.acquisition.retainedAttachments, comparison.categories, false, comparison.producer);
      if (alive.current) downloadText(content, `healthbank-${which}.json`, 'application/json');
    } catch (failure) { if (alive.current) setError(readableError(failure)); }
    finally { if (alive.current) setSaving(false); }
  }
  async function finish() {
    if (!comparison || controller.current || saving) return;
    const current = new AbortController(); controller.current = current; setSaving(true); setError('');
    const stage = comparison.stagedLaboratory;
    try {
      if (selected === 'candidate' && stage) {
        let adopted: LiveReportResponse;
        if (adoptionUnknown) {
          const reconciled = await reconcileLaboratoryStage(stage, current.signal, api.session, api.currentReports);
          if (reconciled.status === 'session_changed') { onExpired(); return; }
          if (reconciled.status !== 'matched') throw new Error('目前報告與候選未能核對一致。未重送採用；可保存兩輪資料，或清除工作區後重新取得。');
          adopted = reconciled.report;
        } else {
          // Set before sending: response loss must never enable mutation replay.
          setAdoptionUnknown(true);
          try { adopted = await api.commitStagedReport(stage.id, current.signal); }
          catch (failure) {
            if (isSessionInvalidation(failure)) throw failure;
            const reconciled = await reconcileLaboratoryStage(stage, current.signal, api.session, api.currentReports);
            if (reconciled.status === 'session_changed') { onExpired(); return; }
            if (reconciled.status !== 'matched') {
              if (failure instanceof ApiError && failure.code === 'report_stage_changed') {
                setAdoptionUnknown(false); setAdoptionRejected(true);
              }
              throw new Error(`採用結果尚未核對一致；不會自動重送。${readableError(failure)}`, { cause: failure });
            }
            adopted = reconciled.report;
          }
        }
        await onAdopt(adopted, comparison.acquisition.candidate, comparison.acquisition.retainedAttachments, current.signal);
      } else {
        if (adoptionUnknown) throw new Error('先前採用結果尚未確認，請先核對或清除工作區。');
        const currentReport = await reconcileCurrentLaboratory(comparison.laboratory, sessionToken, current.signal, api.session, api.currentReports);
        if (currentReport.status === 'session_changed') { onExpired(); return; }
        if (currentReport.status !== 'matched') throw new Error('目前採用的檢驗已與更新前版本不同，未結束比較。請先保存需要的資料，再清除工作區或採用有效的新版本。');
        if (stage) {
          try { await api.discardStagedReport(stage.id, current.signal); }
          catch (failure) { if (isSessionInvalidation(failure)) throw failure; /* Bounded candidate expires; active report was not mutated. */ }
        }
        onInstall(comparison.acquisition[selected], comparison.acquisition.retainedAttachments, selected === 'candidate', reportFor(comparison, selected));
      }
      if (!isCurrent(current)) return;
      setComparison(null); onActive(false); setProgress(''); setAdoptionUnknown(false);
    } catch (failure) {
      if (isCurrent(current)) {
        if (isSessionInvalidation(failure)) onExpired(); else setError(readableError(failure));
      }
    } finally { if (controller.current === current) { controller.current = null; if (alive.current) setSaving(false); } }
  }
  const status = comparison?.acquisition.status;
  return <section className="panel workspace-refresh" aria-label="保留資料更新">
    <h2>保留資料更新</h2>
    <p>保留更新前的檢驗、醫療來源與附件，再取得新一輪資料。預覽時保留目前已採用的檢驗，選擇採用本輪版本才會替換。此步驟不產製原始檔。</p>
    {!comparison && <Button variant="secondary" disabled={disabled || categories.length === 0}
      onClick={() => { void start(); }}>保留舊資料並更新全部來源</Button>}
    {comparison && <>
      <p role="status">{running ? `取得中：${progress}` : status === 'ready' ? '本輪清單及已知明細取得完成；不代表官方歷史完整。'
        : status === 'cancelled' ? '已停止；舊資料與本輪已取得部分均保留。' : '本輪有缺漏；可查看各來源狀態，舊資料仍保留。'}</p>
      <p>更新前 {healthDataEntryCount(comparison.acquisition.retained)} 筆；本輪 {healthDataEntryCount(comparison.acquisition.candidate)} 筆。
        目前閱讀{selected === 'retained' ? '更新前資料' : '本輪資料'}。兩輪資料不合併。</p>
      <p>檢驗：更新前 {comparison.laboratory.records.length} 筆；{comparison.stagedLaboratory ? `本輪 ${comparison.stagedLaboratory.report.records.length} 筆，採用期限 ${formatTime(comparison.stagedLaboratory.expires_at)}` : '本輪尚未取得，仍保留原檢驗版本'}。</p>
      {comparison.laboratoryError && <Alert tone="error">本輪檢驗未更新：{comparison.laboratoryError}</Alert>}
      <div className="health-data-actions">
        {running ? <Button variant="secondary" onClick={() => controller.current?.abort()}>停止背景取得</Button> : <>
          <Button variant="secondary" disabled={saving} onClick={() => select('retained')}>閱讀更新前資料</Button>
          <Button variant="secondary" disabled={saving} onClick={() => select('candidate')}>閱讀本輪資料與缺漏</Button>
          <Button variant="secondary" disabled={saving} onClick={() => { void save('retained'); }}>保存更新前資料包</Button>
          <Button variant="secondary" disabled={saving} onClick={() => { void save('candidate'); }}>保存本輪資料包</Button>
          <Button variant="secondary" disabled={saving || adoptionUnknown && selected !== 'candidate' || adoptionRejected && selected === 'candidate'} onClick={() => { void finish(); }}>
            {adoptionUnknown ? '核對採用結果' : selected === 'candidate' ? '採用本輪版本並結束比較' : '保留更新前版本並結束比較'}</Button>
        </>}
      </div>
      {!running && <p className="small">結束比較會釋放另一輪的記憶體資料；需要保留兩輪時，請先分別保存資料包。裝置快取只在比較結束後依原有同意保存目前版本。</p>}
    </>}
    {error && <Alert tone="error">{error}</Alert>}
  </section>;
}

function reportFor(comparison: Comparison, which: 'retained' | 'candidate'): ReportResponse {
  if (which === 'retained') return comparison.laboratory;
  if (comparison.stagedLaboratory) return comparison.stagedLaboratory.report;
  return { ...comparison.laboratory, warnings: [...comparison.laboratory.warnings,
    `本輪檢驗未更新，保留原版本與取得時間：${comparison.laboratoryError || '尚未取得'}`] };
}
