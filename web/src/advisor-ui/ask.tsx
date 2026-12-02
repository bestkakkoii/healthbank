// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// 健康問答 question box. Presentational: the caller owns the run lifecycle.
// Voice input only fills the box; sending always needs the explicit button.
import { Checkbox, Input } from 'antd';
import { useCallback, useEffect, useRef } from 'react';
import { Button } from '../components/ui/button.tsx';
import { Glyph } from './glyphs.tsx';
import { useVoiceInput, VoiceButton, VoiceStatus } from './voice-input.tsx';
import { joinTranscript, type SpeechEnvironment } from './voice.ts';

export const ADVISOR_EXAMPLES = ['我的 LDL 這一年平均多少？', '最近三次糖化血色素有上升嗎？', '開始吃降血脂藥前後，LDL 差多少？', '過去兩年每年做了幾次腎功能檢查？'] as const;

export function AdvisorAsk({ value, onChange, onSubmit, busy, disabled, previewBeforeSend, onPreviewBeforeSend, examples = ADVISOR_EXAMPLES, showExamples, speech }: {
  value: string; onChange: (value: string) => void; onSubmit: (question: string) => void;
  busy: boolean; disabled: boolean; previewBeforeSend: boolean; onPreviewBeforeSend: (value: boolean) => void;
  examples?: readonly string[]; showExamples: boolean;
  /** Speech recognition source; defaults to the browser's. Tests and the preview inject mocks. */
  speech?: SpeechEnvironment;
}) {
  const blocked = busy || disabled;
  const current = useRef(value);
  useEffect(() => { current.current = value; }, [value]);
  const insert = useCallback((text: string) => { onChange(joinTranscript(current.current, text)); }, [onChange]);
  const voice = useVoiceInput(speech, insert);
  const submit = (text: string) => { if (!blocked && text.trim()) onSubmit(text.trim()); };
  return <form className="aiq-ask" onSubmit={event => { event.preventDefault(); submit(value); }}>
    <label className="aiq-ask-label" htmlFor="aiq-question">想算什麼？</label>
    <div className="aiq-ask-field">
      <Input.TextArea id="aiq-question" value={value} maxLength={200} autoSize={{ minRows: 2, maxRows: 5 }} disabled={blocked}
        placeholder="例如：我的 LDL 這一年平均多少？" aria-describedby="aiq-question-hint"
        onChange={event => onChange(event.target.value)}
        onPressEnter={event => { if (!event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(value); } }} />
      <VoiceButton state={voice.state} disabled={blocked} onTap={voice.actions.onTap} />
    </div>
    <VoiceStatus state={voice.state} actions={voice.actions} />
    <p id="aiq-question-hint" className="aiq-hint">問題會先在裝置上處理：姓名、證號等會移除，日期改成相對天數；無法確認安全的字詞不會送出。</p>
    <div className="aiq-ask-row">
      <Checkbox checked={previewBeforeSend} disabled={busy} onChange={event => onPreviewBeforeSend(event.target.checked)}>送出前先讓我看內容</Checkbox>
      <Button type="submit" size="lg" disabled={blocked || !value.trim() || voice.state.kind === 'listening'} className="aiq-ask-submit"><Glyph name="ruler" size={18} />開始計算</Button>
    </div>
    {showExamples && <div className="aiq-examples" role="group" aria-label="問題範例">
      {examples.map(example => <button key={example} type="button" className="aiq-example" disabled={blocked}
        onClick={() => { onChange(example); submit(example); }}>{example}</button>)}
    </div>}
  </form>;
}
