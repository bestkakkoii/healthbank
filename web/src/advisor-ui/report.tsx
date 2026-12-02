// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Machine-style 健康問答 report. Every value, label and heading is rendered by
// the program from AdvisorReport; the model contributes no text. Steps render
// progressively as the caller appends them to `run.report.steps`.
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import type { AdvisorReport, AggregateOp, LocalResult, LocalSource, Status, Sufficiency } from '../advisor-domain.ts';
import { STATUS_LABELS } from '../advisor-domain.ts';
import type { PayloadPreview } from '../advisor-outbound.ts';
import { civilDay } from '../advisor-exact.ts';
import { Button } from '../components/ui/button.tsx';
import { Copyright } from '../ui.tsx';
import { Glyph } from './glyphs.tsx';
import {
  CATEGORY_LABELS, COMPARE_MODE, conceptLabel, COVERAGE_LABELS, DATE_ROLE_LABELS, describeStep, formatDate, formatDayWindow, formatElapsed, formatExact,
  formatMeasurement, LAYOUT_LABELS, measurementPoint, OP_LABELS, outputSummary, progressAnnouncement, REFERENCE_LABELS, REFERENCE_SHORT, REFUSAL_GUIDANCE, reportOutcome,
  RESULT_KIND_LABELS, RUN_ERROR_TEXT, statusTone, sufficiencyFacts, unitLabel, type Labels, type RunErrorCode, type RunPhase, type Tone,
} from './model.ts';
import { PayloadPreviewCard } from './payload.tsx';

export interface AdvisorRunView {
  phase: RunPhase;
  /** The person's own question, shown locally only. */
  question: string;
  /** Partial while running; steps grow as each call completes. */
  report: AdvisorReport | null;
  /** Fixed tool label of the call executing now, or null. */
  pendingLabel: string | null;
  elapsedMs: number;
  /** Rounds already sent this question. */
  previews: readonly PayloadPreview[];
  /** Round waiting for the person's approval (phase 'review'). */
  awaiting: PayloadPreview | null;
  error: RunErrorCode | null;
}
export interface ReportActions {
  onCancel: () => void;
  onRetry: () => void;
  onOpenSource: (recordId: string) => void;
  onReadSources?: () => void;
  onReconnect?: () => void;
  onSend?: () => void;
  onStopReview?: () => void;
  onAutoContinue?: (value: boolean) => void;
}

const ACTIVE: ReadonlySet<RunPhase> = new Set(['warming', 'running', 'review']);
function Pill({ tone, children }: { tone: Tone; children: string }) {
  return <span className={`aiq-pill tone-${tone}`}><span className="aiq-pill-dot" aria-hidden="true" />{children}</span>;
}

function Section({ index, title, meta, children, busy = false }: { index: number; title: string; meta?: ReactNode; children: ReactNode; busy?: boolean }) {
  return <section className="aiq-section" aria-labelledby={`aiq-sec-${index}`} aria-busy={busy}>
    <header className="aiq-section-head">
      <span className="aiq-section-index" aria-hidden="true">{String(index).padStart(2, '0')}</span>
      <h4 id={`aiq-sec-${index}`}>{title}</h4>
      {meta && <span className="aiq-section-meta">{meta}</span>}
    </header>
    <div className="aiq-section-body">{children}</div>
  </section>;
}

function Skeleton({ lines = 2 }: { lines?: number }) {
  return <div className="aiq-skeleton" aria-hidden="true">{Array.from({ length: lines }, (_, index) => <span key={index} />)}</div>;
}

export function AdvisorReportView({ run, anchorDate, conceptLabels, autoContinue = false, actions }: {
  run: AdvisorRunView; anchorDate: string; conceptLabels: Labels; autoContinue?: boolean; actions: ReportActions;
}) {
  const { phase, report } = run;
  const active = ACTIVE.has(phase);
  const steps = useMemo(() => report?.steps ?? [], [report]);
  const stepOf = useMemo(() => {
    const index = new Map<string, number>();
    steps.forEach((step, position) => { for (const id of step.resultIds) index.set(id, position + 1); });
    return (id: string) => { const position = index.get(id); return position ? `第 ${position} 步結果` : '先前結果'; };
  }, [steps]);
  if (phase === 'idle') return null;

  const outcome = report && phase === 'done' ? reportOutcome(report) : null;
  const headline: { tone: Tone; label: string } = phase === 'warming' ? { tone: 'info', label: '準備中' }
    : phase === 'running' ? { tone: 'info', label: '計算中' }
      : phase === 'review' ? { tone: 'caution', label: '等待確認' }
        : phase === 'cancelled' ? { tone: 'muted', label: '已停止' }
          : phase === 'error' ? { tone: 'stop', label: '未完成' }
            : phase === 'unavailable' ? { tone: 'muted', label: '無法使用' }
              : outcome === 'complete' ? { tone: 'ok', label: '已完成' }
                : outcome === 'partial' ? { tone: 'caution', label: '部分完成' }
                  : { tone: report?.refusal ? statusTone(report.refusal.status) : 'muted', label: report?.refusal?.label ?? '未完成' };
  const announcement = progressAnnouncement(phase, steps.length, run.pendingLabel);
  const refusal = report?.refusal && report.refusal.status !== 'ok' ? report.refusal : phase === 'cancelled' ? { status: 'cancelled' as Status, label: STATUS_LABELS.cancelled } : null;

  return <article className={`aiq-report is-${phase}`} aria-labelledby="aiq-report-question">
    <header className={`aiq-report-head${active ? ' is-sticky' : ''}`}>
      <div className="aiq-report-title">
        <span className="aiq-eyebrow">程式計算報表</span>
        <h3 id="aiq-report-question">{run.question}</h3>
      </div>
      <div className="aiq-report-status">
        <Pill tone={headline.tone}>{headline.label}</Pill>
        <span className="aiq-elapsed"><Glyph name="clock" size={16} /><span className="sr-only">耗時</span>{formatElapsed(run.elapsedMs)}</span>
        {report && phase === 'done' && <span className="aiq-elapsed">{report.rounds} 回合</span>}
        {active && <Button variant="secondary" size="sm" className="aiq-stop" onClick={actions.onCancel}><Glyph name="stop" size={16} />停止</Button>}
      </div>
      {active && <div className="aiq-progress" aria-hidden="true"><span /></div>}
    </header>
    <p className="sr-only" role="status" aria-live="polite">{announcement}</p>

    {phase === 'error' && run.error && <RunError code={run.error} actions={actions} />}
    {phase === 'unavailable' && <div className="aiq-banner tone-muted"><Glyph name="pause" /><div>
      <p className="aiq-banner-title">健康問答目前無法使用</p><p>{REFUSAL_GUIDANCE.unavailable.body}</p></div></div>}
    {refusal && phase !== 'error' && <div className={`aiq-banner tone-${statusTone(refusal.status)}`}>
      <Glyph name={refusal.status === 'cancelled' ? 'stop' : 'info'} />
      <div><p className="aiq-banner-title">{refusal.label}</p><p>{REFUSAL_GUIDANCE[refusal.status].body}</p>
        <RefusalAction status={refusal.status} actions={actions} /></div>
    </div>}
    {phase === 'review' && run.awaiting && <PayloadPreviewCard preview={run.awaiting} mode="review" autoContinue={autoContinue}
      {...(actions.onSend ? { onSend: actions.onSend } : {})} {...(actions.onStopReview ? { onStop: actions.onStopReview } : {})}
      {...(actions.onAutoContinue ? { onAutoContinue: actions.onAutoContinue } : {})} />}

    <Section index={1} title="問題解讀" busy={!report}>
      {report ? <Interpretation report={report} labels={conceptLabels} anchor={anchorDate} /> : <Skeleton />}
    </Section>

    <Section index={2} title="執行步驟" meta={steps.length ? `${steps.length} 步` : null} busy={active}>
      <ol className="aiq-steps">
        {steps.map((step, index) => {
          const tone = statusTone(step.status);
          return <li key={step.callId} className={`aiq-step tone-${tone}`}>
            <span className="aiq-step-mark" aria-hidden="true">{step.status === 'ok' ? <Glyph name="check" size={16} /> : <Glyph name="cross" size={16} />}</span>
            <div className="aiq-step-main">
              <p className="aiq-step-title"><span className="aiq-step-no">{index + 1}</span>{step.label}
                <span className="sr-only">（{STATUS_LABELS[step.status]}）</span></p>
              <p className="aiq-step-detail">{describeStep(step.tool, step.arguments, conceptLabels, anchorDate, stepOf)}</p>
            </div>
            {step.output && <span className={`aiq-step-out tone-${tone}`}>{outputSummary(step.output)}</span>}
            {!step.output && step.status !== 'ok' && <span className={`aiq-step-out tone-${tone}`}>{STATUS_LABELS[step.status]}</span>}
          </li>;
        })}
        {active && <li className="aiq-step is-pending" aria-hidden="true">
          <span className="aiq-step-mark"><span className="aiq-pulse" /></span>
          <div className="aiq-step-main"><p className="aiq-step-title">{phase === 'warming' ? '已收到問題，正在準備' : phase === 'review' ? '等待你確認送出內容' : run.pendingLabel ? `進行中：${run.pendingLabel}` : '等待下一步'}</p></div>
        </li>}
        {!active && !steps.length && <li className="aiq-step is-empty"><div className="aiq-step-main"><p className="aiq-step-detail">沒有執行任何計算步驟。</p></div></li>}
      </ol>
    </Section>

    <Section index={3} title="結果" meta={report?.results.length ? LAYOUT_LABELS[report.layout] : null} busy={active}>
      {report && report.results.length ? <Results report={report} labels={conceptLabels} />
        : active ? <Skeleton lines={3} /> : <p className="aiq-empty">沒有可採用的結果。{report && !report.complete ? '未完成的中間步驟不當作答案。' : ''}</p>}
    </Section>

    <Section index={4} title="資料足夠性" busy={active}>
      {report && report.sufficiency.length ? <SufficiencyView report={report} labels={conceptLabels} />
        : active ? <Skeleton /> : <p className="aiq-empty">沒有可評估的資料。</p>}
    </Section>

    {refusal && <Section index={5} title="無法完成的部分">
      <div className={`aiq-refusal tone-${statusTone(refusal.status)}`}>
        <p className="aiq-refusal-label">整份報表：{refusal.label}</p>
        <ul className="aiq-refusal-steps">
          {steps.flatMap((step, index) => step.status === 'ok' ? [] : [<li key={step.callId}>第 {index + 1} 步「{step.label}」：{STATUS_LABELS[step.status]}</li>])}
          {refusal.status === 'cancelled' && <li>已完成 {steps.length} 步，其餘步驟沒有執行。</li>}
          {!steps.some(step => step.status !== 'ok') && refusal.status !== 'cancelled' && <li>沒有可採用的計算步驟。</li>}
        </ul>
      </div>
    </Section>}

    <Section index={refusal ? 6 : 5} title="來源紀錄" meta={report?.sources.length ? `${report.sources.length} 筆` : null} busy={active}>
      {report && report.sources.length ? <Sources sources={report.sources} onOpen={actions.onOpenSource} />
        : active ? <Skeleton /> : <p className="aiq-empty">沒有引用的紀錄。</p>}
    </Section>

    {run.previews.length > 0 && <Section index={refusal ? 7 : 6} title="送出內容" meta={`${run.previews.length} 輪`}>
      <p className="aiq-hint">以下是這一題實際離開裝置的內容。</p>
      {run.previews.map(preview => <details key={preview.round} className="aiq-disclosure">
        <summary>第 {preview.round} 輪</summary>
        <div className="aiq-disclosure-body"><PayloadPreviewCard preview={preview} mode="sent" /></div>
      </details>)}
    </Section>}

    <footer className="aiq-report-foot">
      <p>本報表由這部裝置上的程式依你的紀錄計算；AI 只選擇計算步驟，沒有撰寫任何文字。這不是診斷，用藥或治療的調整請與醫師討論。</p>
      {report && <p className="aiq-version">資料版本 {report.version.dataset.slice(0, 12)}・快取 {report.version.cache.slice(0, 12)}・第 {report.version.epoch} 版</p>}
      <Copyright />
    </footer>
  </article>;
}

function RunError({ code, actions }: { code: RunErrorCode; actions: ReportActions }) {
  const copy = RUN_ERROR_TEXT[code];
  const action = code === 'reconnect' ? actions.onReconnect : code === 'quota' ? undefined : actions.onRetry;
  return <div className="aiq-banner tone-stop" role="alert">
    <Glyph name="cross" />
    <div>
      <p className="aiq-banner-title">{copy.title}</p><p>{copy.body}</p>
      {code === 'quota'
        ? <p><a className="aiq-external" href="https://openrouter.ai/settings/credits" target="_blank" rel="noopener noreferrer">{copy.action}<span className="sr-only">，在新分頁開啟</span></a></p>
        : action && <div className="aiq-actions"><Button variant="secondary" onClick={action}>{copy.action}</Button></div>}
    </div>
  </div>;
}

function RefusalAction({ status, actions }: { status: Status; actions: ReportActions }) {
  if (status === 'not_acquired' && actions.onReadSources) return <div className="aiq-actions"><Button onClick={actions.onReadSources}>{REFUSAL_GUIDANCE.not_acquired.action}</Button></div>;
  if ((status === 'stale' || status === 'cancelled' || status === 'invalid_call' || status === 'unavailable') && REFUSAL_GUIDANCE[status].action)
    return <div className="aiq-actions"><Button variant="secondary" onClick={actions.onRetry}>{REFUSAL_GUIDANCE[status].action}</Button></div>;
  return null;
}

function Interpretation({ report, labels, anchor }: { report: AdvisorReport; labels: Labels; anchor: string }) {
  const { interpretation } = report;
  return <dl className="aiq-facts aiq-facts-compact">
    <div><dt>項目</dt><dd>{interpretation.conceptIds.length
      ? <span className="aiq-chips">{interpretation.conceptIds.map(id => <span key={id} className="aiq-chip">{conceptLabel(labels, id)}</span>)}</span> : '未指定'}</dd></div>
    <div><dt>資料類別</dt><dd>{interpretation.categories.map(item => CATEGORY_LABELS[item]).join('、') || '未指定'}</dd></div>
    <div><dt>日期依據</dt><dd>{interpretation.dateRoles.map(item => DATE_ROLE_LABELS[item]).join('、') || '未指定'}</dd></div>
    <div><dt>期間</dt><dd>{formatDayWindow(anchor, interpretation.fromDay, interpretation.toDay)}</dd></div>
  </dl>;
}

function subjectOf(result: LocalResult, sources: readonly LocalSource[], labels: Labels): string {
  const ids = new Set([...result.recordIds, ...result.provenance.recordIds]);
  const names = [...new Set(sources.filter(source => ids.has(source.recordId)).map(source => source.label || conceptLabel(labels, source.concept)))];
  return names.slice(0, 3).join('、') + (names.length > 3 ? ` 等 ${names.length} 項` : '');
}

function Results({ report, labels }: { report: AdvisorReport; labels: Labels }) {
  const chart = report.layout === 'series' || report.layout === 'timeline' ? chartSeries(report) : null;
  return <div className={`aiq-results layout-${report.layout}`}>
    <div className="aiq-tiles">
      {report.results.map(result => <ResultTile key={result.id} result={result} subject={subjectOf(result, report.sources, labels)} />)}
    </div>
    {chart && <SeriesChart series={chart} />}
    {report.results.map(result => <ResultDetail key={`detail-${result.id}`} result={result} sources={report.sources} />)}
  </div>;
}

function ResultTile({ result, subject }: { result: LocalResult; subject: string }) {
  const value = result.value ? formatExact(result.value) : null;
  const caption = result.kind === 'statistic' && Object.hasOwn(OP_LABELS, result.op) ? OP_LABELS[result.op as AggregateOp]
    : result.kind === 'comparison' && Object.hasOwn(COMPARE_MODE, result.op) ? COMPARE_MODE[result.op as keyof typeof COMPARE_MODE] : RESULT_KIND_LABELS[result.kind];
  const outside = result.referenceRows.filter(row => row.status === 'high' || row.status === 'low').length;
  const count = result.kind === 'set' ? result.recordIds.length : result.kind === 'groups' ? result.groups.length : result.kind === 'alignment' ? result.pairs.length
    : result.kind === 'comparison' && result.referenceRows.length ? outside : null;
  const countUnit = result.kind === 'groups' ? '組' : result.kind === 'alignment' ? '組配對' : result.kind === 'comparison' ? `／${result.referenceRows.length} 筆超出原院範圍` : '筆';
  return <div className={`aiq-tile tone-${statusTone(result.status)}`}>
    <p className="aiq-tile-label">{subject ? <><b>{subject}</b>・</> : null}{caption}</p>
    {result.status !== 'ok' ? <p className="aiq-tile-status">{STATUS_LABELS[result.status]}</p>
      : value ? <p className="aiq-readout"><span className="aiq-readout-value" title={value.exact ? undefined : `精確值 ${value.fraction}`}>{value.text}</span>
        <span className="aiq-readout-unit">{unitLabel(result.unit)}</span></p>
        : count !== null ? <p className="aiq-readout"><span className="aiq-readout-value">{count}</span><span className="aiq-readout-unit">{countUnit}</span></p>
          : <p className="aiq-tile-status">無數值</p>}
    <p className="aiq-tile-meta">
      <span>n = {result.sufficiency.n}</span>
      {result.exposureDays !== null && <span>觀察 {result.exposureDays} 日</span>}
      {value && !value.exact && <span>四捨五入顯示；精確值 {value.fraction}</span>}
    </p>
  </div>;
}

function ResultDetail({ result, sources }: { result: LocalResult; sources: readonly LocalSource[] }) {
  const byId = useMemo(() => new Map(sources.map(source => [source.recordId, source])), [sources]);
  if (result.kind === 'groups' && result.groups.length) return <div className="aiq-table-wrap" tabIndex={0} role="region" aria-label="分組結果">
    <table className="aiq-table"><caption className="sr-only">分組結果</caption>
      <thead><tr><th scope="col">組別</th><th scope="col" className="num">筆數</th></tr></thead>
      <tbody>{result.groups.map(group => <tr key={group.id}><th scope="row">{group.label}</th><td className="num">{group.recordIds.length}</td></tr>)}</tbody>
    </table></div>;
  if (result.kind === 'comparison' && result.referenceRows.length) return <div className="aiq-table-wrap" tabIndex={0} role="region" aria-label="對照原院參考範圍">
    <table className="aiq-table"><caption className="sr-only">對照原院參考範圍</caption>
      <thead><tr><th scope="col">日期</th><th scope="col" className="num">數值</th><th scope="col">判讀</th><th scope="col">原院範圍</th></tr></thead>
      <tbody>{result.referenceRows.map(row => {
        const source = byId.get(row.recordId);
        return <tr key={row.recordId}><th scope="row">{formatDate(source?.date ?? null)}</th>
          <td className="num">{source ? `${formatMeasurement(source.measurement)} ${source.unit ?? ''}` : '—'}</td>
          <td><span className={`aiq-ref is-${row.status}`} title={REFERENCE_LABELS[row.status]}>{REFERENCE_SHORT[row.status]}</span></td>
          <td>{source?.reference ? `${formatMeasurement(source.reference)} ${source.reference.unit}` : '無'}</td></tr>;
      })}</tbody>
    </table></div>;
  if (result.kind === 'alignment' && result.pairs.length) return <div className="aiq-table-wrap" tabIndex={0} role="region" aria-label="時間對齊結果">
    <table className="aiq-table"><caption className="sr-only">時間對齊結果</caption>
      <thead><tr><th scope="col">紀錄日期</th><th scope="col" className="num">數值</th><th scope="col">事件日期</th><th scope="col" className="num">相差</th></tr></thead>
      <tbody>{result.pairs.map(pair => {
        const record = byId.get(pair.recordId), event = byId.get(pair.eventId);
        return <tr key={`${pair.recordId}:${pair.eventId}`}><th scope="row">{formatDate(record?.date ?? null)}</th>
          <td className="num">{record ? `${formatMeasurement(record.measurement)} ${record.unit ?? ''}` : '—'}</td>
          <td>{formatDate(event?.date ?? null)}</td><td className="num">{pair.days > 0 ? `+${pair.days}` : pair.days} 日</td></tr>;
      })}</tbody>
    </table></div>;
  return null;
}

/* ---------------------------------------------------------------- chart */

interface ChartSeries { label: string; unit: string; points: { day: number; value: number; date: string; id: string; flag: boolean }[]; intervals: number; low: number | null; high: number | null }

function chartSeries(report: AdvisorReport): ChartSeries | null {
  const ids = new Set(report.results.flatMap(result => [...result.recordIds, ...result.provenance.recordIds]));
  const sources = report.sources.filter(source => ids.has(source.recordId) && source.measurement && source.date);
  const units = new Set(sources.map(source => source.unit)), concepts = new Set(sources.map(source => source.concept));
  if (units.size !== 1 || concepts.size !== 1) return null;
  const points: ChartSeries['points'] = [];
  let intervals = 0;
  for (const source of sources) {
    const value = measurementPoint(source.measurement), day = civilDay(source.date);
    if (value === null || day === null || !source.date) { intervals++; continue; }
    const high = source.reference?.high ? Number(source.reference.high.value) : null, low = source.reference?.low ? Number(source.reference.low.value) : null;
    points.push({ day, value, date: source.date, id: source.recordId, flag: (high !== null && value > high) || (low !== null && value < low) });
  }
  if (points.length < 2) return null;
  points.sort((a, b) => a.day - b.day);
  const references = sources.map(source => source.reference);
  const same = (pick: (item: NonNullable<LocalSource['reference']>) => string | null) => {
    const values = new Set(references.map(item => item ? pick(item) : null));
    const [only] = values; return values.size === 1 && only ? Number(only) : null;
  };
  const first = sources[0];
  return { label: first?.label ?? '', unit: first?.unit ?? '', points, intervals,
    low: same(item => item.low?.value ?? null), high: same(item => item.high?.value ?? null) };
}

function niceTicks(min: number, max: number): number[] {
  const span = max - min || Math.abs(max) || 1, raw = span / 4, power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(factor => factor * power).find(candidate => candidate >= raw) ?? power * 10;
  const start = Math.floor(min / step) * step, ticks: number[] = [];
  for (let value = start; value <= max + step * 0.001; value += step) ticks.push(Number(value.toPrecision(12)));
  if ((ticks.at(-1) ?? max) < max) ticks.push(Number(((ticks.at(-1) ?? max) + step).toPrecision(12)));
  return ticks;
}

/** Chart text stays at real CSS size: the viewBox follows the rendered width. */
function useMeasuredWidth(fallback: number): [(node: HTMLElement | null) => void, number] {
  const [width, setWidth] = useState(fallback);
  const ref = useCallback((node: HTMLElement | null) => {
    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(entries => {
      const next = Math.round(entries[0]?.contentRect.width ?? 0);
      if (next > 0) setWidth(next);
    });
    observer.observe(node);
    return () => { observer.disconnect(); };
  }, []);
  return [ref, width];
}

function SeriesChart({ series }: { series: ChartSeries }) {
  const [measure, measured] = useMeasuredWidth(640);
  const width = Math.max(240, measured), height = Math.round(Math.min(280, Math.max(200, width * 0.42))), left = 48, right = 14, top = 14, bottom = 34;
  const values = series.points.map(point => point.value).concat([series.low, series.high].filter((item): item is number => item !== null));
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const yMin = ticks[0] ?? 0, yMax = ticks.at(-1) ?? 1;
  const first = series.points[0]?.day ?? 0, last = series.points.at(-1)?.day ?? 1;
  const x = (day: number) => left + ((day - first) / (last - first || 1)) * (width - left - right);
  const y = (value: number) => top + (1 - (value - yMin) / (yMax - yMin || 1)) * (height - top - bottom);
  const path = series.points.map((point, index) => `${index ? 'L' : 'M'}${x(point.day).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ');
  const bandTop = y(Math.min(series.high ?? yMax, yMax)), bandBottom = y(Math.max(series.low ?? yMin, yMin));
  const summary = `${series.label} 趨勢，${series.points.length} 筆，${formatDate(series.points[0]?.date ?? null)} 至 ${formatDate(series.points.at(-1)?.date ?? null)}，最低 ${Math.min(...series.points.map(p => p.value))}、最高 ${Math.max(...series.points.map(p => p.value))} ${series.unit}`;
  return <figure className="aiq-chart" ref={measure}>
    <figcaption><b>{series.label}</b><span>{series.unit}</span><span>{series.points.length} 筆</span>
      {(series.low !== null || series.high !== null) && <span className="aiq-chart-key"><i aria-hidden="true" />原院參考範圍</span>}</figcaption>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={summary} preserveAspectRatio="xMidYMid meet">
      {(series.low !== null || series.high !== null) && <rect className="aiq-chart-band" x={left} width={width - left - right} y={bandTop} height={Math.max(0, bandBottom - bandTop)} />}
      {ticks.map(tick => <g key={tick}>
        <line className="aiq-chart-grid" x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} />
        <text className="aiq-chart-tick" x={left - 8} y={y(tick)} dy="0.35em" textAnchor="end">{tick}</text>
      </g>)}
      <path className="aiq-chart-line" d={path} />
      {series.points.map(point => <circle key={point.id} className={`aiq-chart-dot${point.flag ? ' is-flag' : ''}`} cx={x(point.day)} cy={y(point.value)} r={point.flag ? 5.5 : 4.5}>
        <title>{`${formatDate(point.date)}：${point.value} ${series.unit}`}</title>
      </circle>)}
      <text className="aiq-chart-tick" x={left} y={height - 10} textAnchor="start">{formatDate(series.points[0]?.date ?? null)}</text>
      <text className="aiq-chart-tick" x={width - right} y={height - 10} textAnchor="end">{formatDate(series.points.at(-1)?.date ?? null)}</text>
    </svg>
    {series.intervals > 0 && <p className="aiq-hint">另有 {series.intervals} 筆是區間值（例如「&lt; 5」）或缺日期，沒有畫成點。</p>}
  </figure>;
}

/* ---------------------------------------------------------- sufficiency */

function SufficiencyView({ report, labels }: { report: AdvisorReport; labels: Labels }) {
  // Results computed from the same records share one sufficiency card.
  const cards: { item: Sufficiency; subject: string; key: string }[] = [];
  report.sufficiency.forEach((item: Sufficiency, index) => {
    const result = report.results[index];
    const subject = result ? subjectOf(result, report.sources, labels) : '';
    const key = `${subject}\0${JSON.stringify(item)}`;
    if (!cards.some(card => card.key === key)) cards.push({ item, subject, key });
  });
  return <div className="aiq-sufficiency">
    {cards.map(({ item, subject, key }) => {
      return <div key={key} className="aiq-suff">
        <p className="aiq-suff-head">{subject && <b>{subject}</b>}<Pill tone={item.coverage === 'complete' ? 'ok' : item.coverage === 'partial' ? 'caution' : 'stop'}>{COVERAGE_LABELS[item.coverage]}</Pill></p>
        <ul className="aiq-suff-facts">{sufficiencyFacts(item).map(fact => <li key={fact.label} className={fact.attention ? 'is-attention' : ''}>
          <span>{fact.label}</span><b>{fact.value}</b></li>)}</ul>
        {item.gaps.length > 0 && <details className="aiq-disclosure"><summary>時間缺口（{item.gaps.length} 段）</summary>
          <ul className="aiq-gaps">{item.gaps.map(gap => <li key={`${gap.from}:${gap.to}`}>{formatDate(gap.from)} 至 {formatDate(gap.to)}<b>{gap.days} 日</b></li>)}</ul>
        </details>}
      </div>;
    })}
    <p className="aiq-hint">「完整」只代表已取得的範圍內沒有缺漏，不代表一生所有紀錄都已取得。</p>
  </div>;
}

/* -------------------------------------------------------------- sources */

const SOURCE_PREVIEW = 6;
function Sources({ sources, onOpen }: { sources: readonly LocalSource[]; onOpen: (recordId: string) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? sources : sources.slice(0, SOURCE_PREVIEW);
  return <>
    <ol className="aiq-sources">
      {shown.map(source => <li key={source.recordId}>
        <button type="button" className="aiq-source" onClick={() => onOpen(source.recordId)}>
          <span className="aiq-source-date">{formatDate(source.date)}<small>{DATE_ROLE_LABELS[source.dateRole]}</small></span>
          <span className="aiq-source-main"><b>{source.label || source.concept}</b>
            {source.measurement && <span className="aiq-source-value">{formatMeasurement(source.measurement)}{source.unit ? ` ${source.unit}` : ''}</span>}
            <span className="aiq-source-meta">{[source.institution, source.reference ? `參考 ${formatMeasurement(source.reference)} ${source.reference.unit}` : null].filter(Boolean).join('・')}</span>
          </span>
          <span className="aiq-source-open"><span className="sr-only">開啟原始紀錄</span><Glyph name="link" size={18} /></span>
        </button>
      </li>)}
    </ol>
    {sources.length > SOURCE_PREVIEW && <Button variant="ghost" onClick={() => setAll(value => !value)} aria-expanded={all}>
      {all ? '收合' : `顯示全部 ${sources.length} 筆`}</Button>}
  </>;
}
