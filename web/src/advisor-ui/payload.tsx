// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Per-round payload preview. The body shown is the exact validated string that
// leaves the device; the formatted view only adds whitespace.
import { Checkbox } from 'antd';
import { useId, useMemo, useState } from 'react';
import type { PayloadPreview } from '../advisor-outbound.ts';
import { Button } from '../components/ui/button.tsx';
import { Glyph } from './glyphs.tsx';
import { formatBytes } from './model.ts';

interface BodySummary { messages: number; tools: number; results: number }
function summarize(body: string): BodySummary | null {
  try {
    const parsed: unknown = JSON.parse(body);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as { messages?: unknown; tools?: unknown };
    const messages = Array.isArray(record.messages) ? record.messages as unknown[] : [];
    const results = messages.filter(message => message !== null && typeof message === 'object' && (message as { role?: unknown }).role === 'tool').length;
    return { messages: messages.length, tools: Array.isArray(record.tools) ? record.tools.length : 0, results };
  } catch { return null; }
}
function pretty(body: string): string {
  try { return JSON.stringify(JSON.parse(body), null, 2); } catch { return body; }
}

export function PayloadPreviewCard({ preview, mode, autoContinue = false, onSend, onStop, onAutoContinue }: {
  preview: PayloadPreview; mode: 'review' | 'sent';
  autoContinue?: boolean; onSend?: () => void; onStop?: () => void; onAutoContinue?: (value: boolean) => void;
}) {
  const [formatted, setFormatted] = useState(true);
  const id = useId();
  const summary = useMemo(() => summarize(preview.body), [preview.body]);
  const shown = useMemo(() => formatted ? pretty(preview.body) : preview.body, [formatted, preview.body]);
  return <section className={`aiq-payload is-${mode}`} aria-labelledby={`${id}-title`}>
    <header className="aiq-payload-head">
      <span className="aiq-payload-icon"><Glyph name={mode === 'review' ? 'eye' : 'send'} /></span>
      <div>
        <h4 id={`${id}-title`}>{mode === 'review' ? `第 ${preview.round} 輪．即將送出` : `第 ${preview.round} 輪．已送出`}</h4>
        <p className="aiq-payload-meta">
          <span>給 OpenRouter</span>
          <span>上游 {preview.upstreams.join('、')}</span>
          <span>{formatBytes(preview.bytes)}</span>
        </p>
      </div>
    </header>
    {summary && <ul className="aiq-payload-summary" aria-label="內容摘要">
      <li><b>{summary.messages}</b> 則訊息</li><li><b>{summary.tools}</b> 種計算工具</li><li><b>{summary.results}</b> 筆計算結果</li>
    </ul>}
    <p className="aiq-payload-notice"><Glyph name="shield" size={16} />{preview.notice}</p>
    <div className="aiq-payload-toolbar" role="group" aria-label="顯示方式">
      <button type="button" className="aiq-seg" aria-pressed={formatted} onClick={() => setFormatted(true)}>排版顯示</button>
      <button type="button" className="aiq-seg" aria-pressed={!formatted} onClick={() => setFormatted(false)}>原始內容</button>
    </div>
    <pre className="aiq-payload-body" tabIndex={0} aria-label={`第 ${preview.round} 輪送出內容`}>{shown}</pre>
    {formatted && <p className="aiq-hint">排版只加入空白與換行；實際送出的是「原始內容」，兩者資料相同。</p>}
    {mode === 'review' && <div className="aiq-payload-actions">
      <Checkbox checked={autoContinue} onChange={event => onAutoContinue?.(event.target.checked)}>這一題之後的回合自動送出</Checkbox>
      <div className="aiq-actions">
        <Button variant="secondary" onClick={onStop}>不送出，停止這題</Button>
        <Button onClick={onSend}><Glyph name="send" size={18} />確認送出</Button>
      </div>
    </div>}
  </section>;
}
