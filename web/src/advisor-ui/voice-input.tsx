// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Mic button and status for the 健康問答 question box. The transcript only fills
// the editable box; sending always needs the person's own tap.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '../components/ui/button.tsx';
import { Glyph } from './glyphs.tsx';
import { browserSpeechEnvironment, VOICE_ERRORS, VoiceController, type SpeechEnvironment, type VoiceMode, type VoiceState } from './voice.ts';

const MODE_TEXT: Readonly<Record<VoiceMode, string>> = {
  local: '語音在這部裝置上辨識，不會離開裝置。',
  installable: '第一次使用要先下載中文語音辨識資料，之後在這部裝置上辨識。',
  cloud: '語音會由瀏覽器的語音服務（例如 Google 或 Apple）在雲端轉成文字，不是你選的 AI 服務。',
};

export interface VoiceViewActions { onTap: () => void; onConfirm: () => void; onDismiss: () => void; onCancel: () => void }

export function voiceAnnouncement(state: VoiceState): string {
  switch (state.kind) {
    case 'unsupported': case 'idle': return '';
    case 'prompt': return '使用語音輸入前請先確認說明。';
    case 'preparing': return '正在準備本機語音辨識。';
    case 'listening': return '正在聆聽。';
    case 'stopped': return '已把語音文字放入問題框，可以修改後再送出。';
    case 'error': return VOICE_ERRORS[state.code];
  }
}

/** Mic button; renders nothing when speech recognition is unavailable. */
export function VoiceButton({ state, disabled, onTap }: { state: VoiceState; disabled: boolean; onTap: () => void }) {
  if (state.kind === 'unsupported') return null;
  const listening = state.kind === 'listening';
  return <button type="button" className={`aiq-mic${listening ? ' is-listening' : ''}`} aria-pressed={listening}
    aria-label={listening ? '停止語音輸入' : '語音輸入'} disabled={disabled || state.kind === 'preparing'} onClick={onTap}>
    {listening ? <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="6.5" y="6.5" width="11" height="11" rx="2.5" fill="currentColor" /></svg> : <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="3.5" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" /></svg>}
  </button>;
}

/** Status area under the box: explanation, live transcript, result or error. */
export function VoiceStatus({ state, actions }: { state: VoiceState; actions: VoiceViewActions }) {
  const announcement = voiceAnnouncement(state);
  return <>
    <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
    {state.kind === 'unsupported' && <p className="aiq-hint">也可以用手機鍵盤上的麥克風（聽寫）鍵說出問題。</p>}
    {state.kind === 'prompt' && <div className="aiq-voice is-prompt">
      <p className="aiq-voice-title"><Glyph name="info" size={18} />說出問題，文字會放進問題框，送出前可以修改。</p>
      <p className="aiq-voice-note">{MODE_TEXT[state.mode]}瀏覽器會詢問是否允許使用麥克風。</p>
      <div className="aiq-actions"><Button variant="secondary" onClick={actions.onDismiss}>取消</Button><Button onClick={actions.onConfirm}>開始說話</Button></div>
    </div>}
    {state.kind === 'preparing' && <div className="aiq-voice">
      <p className="aiq-voice-title"><span className="aiq-voice-dot" aria-hidden="true" />正在下載本機中文語音辨識…</p>
      <div className="aiq-actions"><Button variant="secondary" onClick={actions.onCancel}>取消</Button></div>
    </div>}
    {state.kind === 'listening' && <div className="aiq-voice is-listening">
      <p className="aiq-voice-title"><span className="aiq-voice-dot" aria-hidden="true" />正在聆聽…說完會自動停止
        <span className="aiq-voice-mode">{state.mode === 'local' ? '本機辨識' : '雲端辨識'}</span></p>
      <p className="aiq-voice-live" aria-hidden="true">{state.final}<span className="aiq-voice-interim">{state.interim}</span>
        {!state.final && !state.interim && <span className="aiq-voice-placeholder">請開始說話</span>}</p>
      <div className="aiq-actions"><Button variant="ghost" onClick={actions.onCancel}>取消</Button><Button variant="secondary" onClick={actions.onTap}>說完了</Button></div>
    </div>}
    {state.kind === 'stopped' && <div className="aiq-voice is-done">
      <p className="aiq-voice-title"><Glyph name="check" size={18} />已放入問題框，可以修改後再按「開始計算」。</p>
      <div className="aiq-actions"><Button variant="ghost" onClick={actions.onDismiss}>知道了</Button></div>
    </div>}
    {state.kind === 'error' && <div className="aiq-voice is-error" role="alert">
      <p className="aiq-voice-title"><Glyph name="cross" size={18} />{state.code === 'denied' ? '麥克風權限沒有開啟' : '語音輸入沒有完成'}</p>
      <p className="aiq-voice-note">{VOICE_ERRORS[state.code]}</p>
      <div className="aiq-actions"><Button variant="ghost" onClick={actions.onDismiss}>關閉</Button>
        {state.code !== 'denied' && state.code !== 'language' && state.code !== 'local-unavailable' && <Button variant="secondary" onClick={actions.onTap}>再試一次</Button>}</div>
    </div>}
  </>;
}

function createVoiceStore(environment: SpeechEnvironment) {
  const listeners = new Set<() => void>();
  const controller = new VoiceController(environment, () => undefined, () => { listeners.forEach(listener => { listener(); }); });
  return {
    controller,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    snapshot: () => controller.state,
  };
}

/** Bridges a VoiceController to React; one controller per mounted question box.
 * Each finished transcript is delivered once, as an edit, never as a send. */
export function useVoiceInput(environment: SpeechEnvironment | undefined, onTranscript: (text: string) => void) {
  const [store] = useState(() => createVoiceStore(environment ?? browserSpeechEnvironment()));
  const { controller } = store;
  const state = useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
  const delivered = useRef<VoiceState | null>(null);
  useEffect(() => {
    if (state.kind !== 'stopped' || delivered.current === state) return;
    delivered.current = state;
    onTranscript(state.transcript);
  }, [state, onTranscript]);
  useEffect(() => { void controller.probe(); return () => { controller.cancel(); }; }, [controller]);
  const actions: VoiceViewActions = {
    onTap: () => { void controller.tap(); },
    onConfirm: () => { void controller.confirm(); },
    onDismiss: () => { controller.dismiss(); },
    onCancel: () => { controller.cancel(); },
  };
  return { state, actions };
}
