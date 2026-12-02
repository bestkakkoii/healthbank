// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { useEffect, useRef, useState } from 'react';
import { Input } from 'antd';
import { captureApiGeneration, readableError, type DataCategory, type LabRecord, type ReportResponse } from './api';
import { exportDataset, type DatasetProducer } from './health-dataset';
import type { HealthDataSnapshot } from './health-data';
import { openResearchSnapshot } from './research-snapshot';
import { researchModelRequest } from './research-model';
import { MAX_LOCAL_RESEARCH_RESULT_BYTES, readLocalResearchResult } from './research-result';
import { localResearchAvailable, ResearchContextError, ResearchTimeoutError, runLocalResearch } from './research-http';
import { advisorCitationPosition, createAdvisorAnswerTask, fitAdvisorEvidence, orderAdvisorEvidence, planAdvisorQuestion, selectAdvisorEvidence,
  type AdvisorEvidenceItem, type AdvisorPlan } from './health_advisor';
import { dateLabel, downloadText, LEVELS, referenceLabel } from './model';
import { Button } from './components/ui/button.tsx';

const EXAMPLES = ['最近一次檢查有哪些需要注意？', '我的膽固醇這幾年有變化嗎？', '我的血糖和腎功能最近怎麼樣？', '我目前有哪些用藥和過敏紀錄？'];
type Task = ReturnType<typeof createAdvisorAnswerTask>;
type Answer = Awaited<ReturnType<typeof readLocalResearchResult>>;
interface Prepared {
  plan: AdvisorPlan; items: AdvisorEvidenceItem[]; matches: number;
  records: LabRecord[]; snapshot: HealthDataSnapshot; createTask: (() => Task) | null;
}
export interface AdvisorReadResult { report: ReportResponse; snapshot: HealthDataSnapshot }
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** One question at a time: read only what it needs (when an official login
 * can), show the related records, then — on a device-local service with a
 * model — ask that model for a cited summary. Nothing else leaves the page:
 * only the official reads and that device-local request. */
export function HealthAdvisor({ report, snapshot, catalog, producer, canRead, disabled, sessionToken, readForQuestion, onOpenRecords }: {
  report: ReportResponse; snapshot: HealthDataSnapshot; catalog: DataCategory[]; producer: DatasetProducer;
  canRead: boolean; disabled: boolean; sessionToken: string;
  readForQuestion: (plan: AdvisorPlan, signal: AbortSignal, onStep: (label: string) => void) => Promise<AdvisorReadResult>;
  onOpenRecords?: () => void;
}) {
  const [question, setQuestion] = useState('');
  const [phase, setPhase] = useState<'idle' | 'reading' | 'preparing' | 'running'>('idle');
  const [step, setStep] = useState('');
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [answered, setAnswered] = useState(0);
  const [exchange, setExchange] = useState<Task | null>(null);
  const [error, setError] = useState('');
  const [available, setAvailable] = useState(false);
  const controller = useRef<AbortController | null>(null), task = useRef<Task | null>(null), file = useRef<HTMLInputElement>(null);
  const labels = Object.fromEntries(catalog.map(category => [category.id, category.label]));

  useEffect(() => {
    const probe = new AbortController();
    localResearchAvailable(sessionToken, probe.signal).then(value => { if (!probe.signal.aborted) setAvailable(value); },
      () => { if (!probe.signal.aborted) setAvailable(false); });
    return () => probe.abort();
  }, [sessionToken]);
  useEffect(() => () => { controller.current?.abort(); task.current?.cancel(); }, []);

  function retire() { controller.current?.abort(); task.current?.cancel(); task.current = null; }
  async function ask(value = question) {
    const text = value.trim();
    if (!text || disabled || phase !== 'idle') return;
    retire();
    const current = new AbortController(); controller.current = current;
    setQuestion(value); setPrepared(null); setAnswer(null); setExchange(null); setError(''); setStep('');
    try {
      setPhase('reading');
      const data = canRead ? await readForQuestion(planAdvisorQuestion(text, catalog, report.records), current.signal, setStep) : { report, snapshot };
      current.signal.throwIfAborted();
      // Item names typed in the question can only match once results are read.
      const plan = planAdvisorQuestion(text, catalog, data.report.records);
      const selection = selectAdvisorEvidence(plan, data.report.records, data.snapshot.reports);
      if (!selection.items.length) {
        setPrepared({ plan, items: [], matches: 0, records: data.report.records, snapshot: data.snapshot, createTask: null });
        return;
      }
      setPhase('preparing');
      // A fixed version of what was read binds every citation in the answer.
      const content = await exportDataset(data.report, data.snapshot, [], catalog, false, producer);
      current.signal.throwIfAborted();
      const fixed = await openResearchSnapshot(new Blob([content], { type: 'application/json' }), current.signal);
      const priority = fitAdvisorEvidence(fixed, text, selection.items, data.report.records, labels).items;
      // Fitting keeps the highest-priority prefix; the person and the model read
      // that set grouped by item, newest first.
      const inOrder = (count: number) => fitAdvisorEvidence(fixed, text,
        orderAdvisorEvidence(priority.slice(0, count), data.report.records, data.snapshot.reports), data.report.records, labels);
      const fitted = inOrder(priority.length);
      const next: Prepared = { plan, items: fitted.items, matches: selection.laboratoryMatches + selection.entryMatches,
        records: data.report.records, snapshot: data.snapshot, createTask: () => createAdvisorAnswerTask(fixed, fitted.evidence, fitted.citations) };
      setPrepared(next);
      if (!available || !next.createTask) return;
      setPhase('running');
      // The device runtime's context size is only known to its tokenizer: when the
      // exact input does not fit, ask again with the more relevant half.
      let count = fitted.items.length;
      for (;;) {
        const subset = count === fitted.items.length ? fitted : inOrder(count);
        const created = createAdvisorAnswerTask(fixed, subset.evidence, subset.citations); task.current = created;
        try {
          const result = await runLocalResearch(created, captureApiGeneration(), current.signal);
          if (!current.signal.aborted && task.current === created) { setAnswer(result); setAnswered(count); }
          break;
        } catch (failure) {
          if (!(failure instanceof ResearchContextError) || count <= 1 || current.signal.aborted) throw failure;
          count = Math.max(1, Math.floor(count / 2));
          setStep(`資料較多，改用最相關的 ${count} 筆`);
        }
      }
    } catch (failure) {
      if (controller.current === current) setError(current.signal.aborted ? '已停止。已讀取的資料仍保留在各頁面。'
        : failure instanceof ResearchTimeoutError ? 'AI 整理超過這部電腦的時間上限（約 5 分鐘），沒有產生回答。電腦同時忙於其他工作時會比較慢；可稍後再試，或把問題問得更具體。上方相關紀錄仍可直接查看。'
          : readableError(failure));
    } finally {
      if (controller.current === current) { controller.current = null; setPhase('idle'); setStep(''); }
    }
  }
  function download() {
    if (!prepared?.createTask) return;
    try {
      task.current?.cancel();
      const created = prepared.createTask(); task.current = created;
      setAnswer(null); setError(''); setExchange(created);
      downloadText(researchModelRequest(created, 'healthbank-local'), `healthbank-advisor-request-${created.task_id}.json`, 'application/json');
    } catch (failure) { setError(readableError(failure)); }
  }
  async function open(selected: File) {
    const created = exchange;
    if (!created) return;
    try {
      if (!selected.size || selected.size > MAX_LOCAL_RESEARCH_RESULT_BYTES) throw new Error('AI 結果檔須介於 1 byte 與 256 KiB。');
      const result = await readLocalResearchResult(created, new Uint8Array(await selected.arrayBuffer()));
      if (task.current === created) { setAnswer(result); setAnswered(prepared?.items.length ?? 0); setError(''); }
    } catch (failure) { if (task.current === created) setError(readableError(failure)); }
    finally { if (file.current) file.current.value = ''; }
  }

  const busy = phase !== 'idle';
  return <section className="panel advisor" aria-labelledby="advisor-title">
    <h2 id="advisor-title">問自己的健康資料</h2>
    <p className="advisor-intro">用一句話問想了解的事。系統只讀取這個問題需要的資料並列出相關紀錄{available ? '，再由這部電腦上的 AI 依原文整理重點' : ''}。</p>
    <form className="advisor-ask" onSubmit={event => { event.preventDefault(); void ask(); }}>
      <label className="advisor-label" htmlFor="advisor-question">你的問題</label>
      <Input.TextArea id="advisor-question" value={question} maxLength={500} autoSize={{ minRows: 2, maxRows: 6 }}
        placeholder="例如：我的膽固醇這幾年有變化嗎？" disabled={busy} onChange={event => setQuestion(event.target.value)}
        onPressEnter={event => { if (!event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void ask(); } }} />
      <div className="button-row">
        <Button type="submit" variant="primary" disabled={busy || disabled || !question.trim()}>詢問</Button>
        {busy && <Button type="button" variant="secondary" onClick={retire}>停止</Button>}
      </div>
    </form>
    {!prepared && !busy && <div className="advisor-examples" role="group" aria-label="問題範例">
      {EXAMPLES.map(example => <button type="button" key={example} className="advisor-example" disabled={disabled}
        onClick={() => { void ask(example); }}>{example}</button>)}
    </div>}
    {busy && <p role="status" className="advisor-status">{phase === 'reading' ? `正在讀取這個問題需要的資料${step ? `：${step}` : '…'}`
      : phase === 'preparing' ? '正在整理相關紀錄…' : `AI 正在依相關紀錄整理重點；在一般電腦上可能需要數分鐘。${step ? `（${step}）` : ''}`}</p>}
    {error && <p className="error-text" role="alert">{error}</p>}
    {prepared && <AdvisorScope prepared={prepared} catalog={catalog} canRead={canRead} />}
    {answer && prepared && <section className="advisor-answer" aria-labelledby="advisor-answer-title">
      <h3 id="advisor-answer-title">AI 整理的重點</h3>
      <p className="helper-text">只依下方{answered < prepared.items.length ? `其中最相關的 ${answered} 筆` : ''}相關紀錄整理，不是診斷；用藥或治療的調整請與醫師討論。每一點都附上依據的紀錄。</p>
      <ol className="advisor-claims">{answer.answer.claims.map((claim, index) => <li key={index}>
        <p>{claim.text}</p>
        <p className="advisor-basis"><span>依據</span>{claim.citations.map(citation => {
          const position = advisorCitationPosition(prepared.items, citation) + 1;
          return <a key={citation} href={`#advisor-evidence-${position}`}>紀錄 {position}</a>;
        })}</p>
      </li>)}</ol>
      {answer.answer.unknowns.length > 0 && <><h4>資料中沒有、需要再確認的事</h4>
        <ul className="advisor-unknowns">{answer.answer.unknowns.map((text, index) => <li key={index}>{text}</li>)}</ul></>}
      <details className="advisor-execution"><summary>執行紀錄</summary>
        <p className="helper-text">由這部電腦上的模型產生；下列雜湊供追溯，不代表回答已被證實。</p>
        <pre>{JSON.stringify(answer.execution, null, 2)}</pre></details>
    </section>}
    {prepared && prepared.items.length > 0 && <section className="advisor-evidence" aria-labelledby="advisor-evidence-title">
      <h3 id="advisor-evidence-title">相關紀錄（{prepared.items.length} 筆{prepared.matches > prepared.items.length ? `；共找到 ${prepared.matches} 筆，列出最相關的部分` : ''}）</h3>
      <ol>{prepared.items.map((item, index) => <AdvisorRecord key={`${item.kind}:${item.kind === 'entry' ? item.category : ''}:${item.index}`}
        id={`advisor-evidence-${index + 1}`} position={index + 1} item={item} prepared={prepared} labels={labels} />)}</ol>
      {onOpenRecords && <Button variant="ghost" onClick={onOpenRecords}>到醫療紀錄頁查看完整內容</Button>}
    </section>}
    {prepared?.createTask && !available && <section className="advisor-local" aria-labelledby="advisor-local-title">
      <h3 id="advisor-local-title">AI 整理在你自己的電腦執行</h3>
      <p>為保護隱私，此網站不會把健康資料送到雲端 AI。若在自己的電腦以 Healthbank 本機模式開啟並設定本機模型，這裡會直接顯示 AI 整理的重點；上方相關紀錄仍可直接查看。</p>
      <details><summary>進階：以檔案交給本機模型</summary>
        <p className="helper-text">下載的請求檔含上方相關紀錄原文且未加密，請自行妥善保管。以 healthbank local-research 執行後，選擇結果檔即可在此顯示。</p>
        <div className="button-row">
          <Button variant="secondary" onClick={download}>下載 AI 請求檔</Button>
          <Button variant="secondary" disabled={!exchange} onClick={() => file.current?.click()}>選擇 AI 結果檔</Button>
          <input ref={file} type="file" className="sr-only" accept=".json,application/json" aria-label="選擇 AI 結果檔" disabled={!exchange}
            onChange={event => { const selected = event.target.files?.[0]; if (selected) void open(selected); }} />
        </div>
      </details>
    </section>}
  </section>;
}

function AdvisorScope({ prepared, catalog, canRead }: { prepared: Prepared; catalog: DataCategory[]; canRead: boolean }) {
  const { plan, snapshot } = prepared;
  const label = (id: string) => catalog.find(category => category.id === id)?.label ?? id;
  const laboratoryTopics = plan.topics.filter(topic => topic.kind === 'laboratory').map(topic => topic.label);
  const read = plan.sources.filter(id => snapshot.reports[id] || snapshot.states[id]?.status === 'failed');
  // Without an official login, sources never read are named once, not one line each.
  const unread = plan.sources.filter(id => !read.includes(id));
  const sourceStatus = (id: string) => {
    const report = snapshot.reports[id], state = snapshot.states[id];
    if (state?.status === 'failed') return report ? '未能更新，使用先前內容' : '無法取得';
    return `${report?.entries.length ?? 0} 筆${report?.cache_provenance ? '，裝置保存版本' : ''}`;
  };
  return <div className="advisor-scope">
    <h3>這個問題使用的資料</h3>
    <ul>
      {plan.laboratory && <li><b>檢驗結果</b>{plan.attention ? '：最近一次結果需要注意的項目（與檢驗總覽相同的判定）' : laboratoryTopics.length ? `：${laboratoryTopics.join('、')}` : ''}
        <span className="helper-text">（{prepared.records.length ? `已取得 ${prepared.records.length} 筆` : canRead ? '尚無檢驗結果' : '尚未取得；登入健保署後可讀取'}）</span></li>}
      {read.map(id => <li key={id}><b>{label(id)}</b><span className="helper-text">（{sourceStatus(id)}）</span></li>)}
      {unread.length > 0 && <li><b>{unread.map(label).join('、')}</b><span className="helper-text">（{canRead ? '未讀取' : '尚未取得；登入健保署後可讀取'}）</span></li>}
    </ul>
    {plan.omittedSources > 0 && <p className="helper-text">另有 {plan.omittedSources} 個相關來源未納入本次問題；把問題問得更具體可以換用其他來源。</p>}
    {!prepared.items.length && <p>目前沒有找到與這個問題相關的紀錄。沒有紀錄不代表沒有就醫或檢查；可以換個說法，或到醫療紀錄頁查看各來源。</p>}
  </div>;
}

function AdvisorRecord({ id, position, item, prepared, labels }: {
  id: string; position: number; item: AdvisorEvidenceItem; prepared: Prepared; labels: Record<string, string>;
}) {
  if (item.kind === 'laboratory') {
    const record = prepared.records[item.index];
    if (!record) return null;
    // The overview's reasons, in its words: the source range first, else the grade.
    const status = { high: '高於參考範圍', low: '低於參考範圍', within: '', unknown: '' }[record.reference_status]
      || (record.level && record.level >= 2 ? LEVELS[record.level].short : '');
    const flagged = record.reference_status === 'high' || record.reference_status === 'low' || (record.level ?? 0) >= 3;
    return <li id={id} className="advisor-record">
      <span className="advisor-record-number">紀錄 {position}</span>
      <span className="advisor-record-date">{record.exam_date ? dateLabel(record.exam_date) : '日期未提供'}</span>
      <span className="advisor-record-main"><strong>{record.display_name || record.item_name}</strong>
        <span className="advisor-record-value">{record.result}{record.unit ? ` ${record.unit}` : ''}{status && <em className={`advisor-flag${flagged ? ' attention' : ''}`}>{status}</em>}</span>
        <span className="helper-text">{['檢驗結果', `參考值 ${referenceLabel(record)}`, record.institution].filter(Boolean).join(' · ')}</span></span>
    </li>;
  }
  const entry = prepared.snapshot.reports[item.category]?.entries[item.index];
  if (!entry) return null;
  const detail = entry.medicine && (entry.medicine.days || entry.medicine.quantity)
    ? [entry.medicine.days && `給藥 ${entry.medicine.days} 日`, entry.medicine.quantity && `原始數量 ${entry.medicine.quantity}`].filter(Boolean).join(' · ')
    : entry.fields.filter(field => field.value.trim() && field.value !== entry.title).slice(0, 2)
      .map(field => `${field.name}：${field.value}${field.unit ? ` ${field.unit}` : ''}`).join('　');
  return <li id={id} className="advisor-record">
    <span className="advisor-record-number">紀錄 {position}</span>
    <span className="advisor-record-date">{ISO_DATE.test(entry.date) ? dateLabel(entry.date) : entry.date || '日期未提供'}</span>
    <span className="advisor-record-main"><strong>{entry.title || '未提供名稱'}</strong>
      {detail && <span className="advisor-record-value">{detail}</span>}
      <span className="helper-text">{[labels[item.category] ?? item.category, entry.institution].filter(Boolean).join(' · ')}</span></span>
  </li>;
}
