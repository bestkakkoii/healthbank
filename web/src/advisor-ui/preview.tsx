// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Review harness for the 健康問答 UI: every state with SYNTHETIC data. Built only
// by scripts/advisor-preview.mjs; never imported by main.tsx or shipped.
// URL options: ?view=<id> shows one state alone; &theme=dark; &scale=2.
import { Input } from 'antd';
import { StrictMode, useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { UiProvider } from '../components/UiProvider.tsx';
import { Button } from '../components/ui/button.tsx';
import { Copyright } from '../ui.tsx';
import '../styles.css';
import './preview.css';
import {
  AccountSettingsCheck, AdultOptIn, AdvisorAsk, AdvisorReportView, AdvisorUnavailable, ConnectionGate, ConnectionPanel, DeleteAllDialog, DisconnectDialog,
  PayloadPreviewCard, ProviderConsentDialog, WikiConsentDialog,
  type AdvisorRunView, type AttestationState, type ConnectionActions, type ConnectionDetails, type ConnectionState, type ProviderOption,
} from './index.ts';
import { PREVIEW_ROUND_1, REPORT_SERIES, RUN_STATES, SYNTHETIC_ANCHOR, SYNTHETIC_LABELS } from './fixtures.ts';
import { VoiceButton, VoiceStatus } from './voice-input.tsx';
import type { Availability, RecognitionConstructor, RecognitionLike, RecognitionResultEvent, SpeechEnvironment, VoiceState } from './voice.ts';

const params = new URLSearchParams(window.location.search);
const single = params.get('view');
const noop = () => undefined;
const log = (name: string) => () => { console.info(`[preview] ${name}`); };

const PROVIDERS: readonly ProviderOption[] = [
  { id: 'openrouter', name: 'OpenRouter', status: 'available', summary: '用你自己的 OpenRouter 帳戶與額度。登入後回到這裡，不必輸入金鑰。', retention: '只使用零資料保留（ZDR）模型，不保存問題內容' },
  { id: 'direct', name: '其他 AI 服務', status: 'planned', summary: '日後逐家開放直接連線，每一家都會說明保存政策並請你另外同意。', retention: '開放前會逐家核對資料保存政策' },
];
const DETAILS: ConnectionDetails = { provider: 'OpenRouter', model: 'Claude Haiku 5.5', upstreams: ['合成 ZDR 上游'], keyLabel: '健康映覽．本裝置',
  limit: 'US$5', expiresOn: '2026-12-09', verifiedAt: '今天 10:42' };
const ACTIONS: ConnectionActions = { onConnect: log('connect'), onCancelConnect: log('cancel'), onUnlock: log('unlock'), onCreatePasskey: log('create passkey'),
  onSkipPasskey: log('skip passkey'), onDisconnect: log('disconnect'), onDeleteAll: log('delete all') };
const connected = (vault: Extract<ConnectionState, { kind: 'connected' }>['vault']): ConnectionState => ({ kind: 'connected', vault, details: DETAILS });

type Dialog = 'provider' | 'wiki' | 'delete' | 'delete-done' | 'disconnect' | null;
interface Item { id: string; group: string; title: string; render: () => ReactNode }

function connection(state: ConnectionState) { return <ConnectionPanel state={state} providers={PROVIDERS} actions={ACTIONS} />; }
function gate(state: ConnectionState) { return <ConnectionGate state={state} onConnect={log('reconnect')} onUnlock={log('unlock')} onManage={log('manage')} />; }

function QuestionPage({ run, gateState = connected('passkey') }: { run: AdvisorRunView | null; gateState?: ConnectionState }) {
  const [question, setQuestion] = useState(run?.question ?? '');
  const [preview, setPreview] = useState(false);
  const busy = run ? ['warming', 'running', 'review'].includes(run.phase) : false;
  return <div className="aiq-pv-page">
    <section className="panel aiq-card" aria-labelledby="aiq-pv-ask-title">
      <header className="aiq-card-head"><div><span className="aiq-eyebrow">健康問答</span><h2 id="aiq-pv-ask-title">問自己的紀錄</h2></div></header>
      <div className="aiq-card-body">
        {gate(gateState)}
        <AdvisorAsk value={question} onChange={setQuestion} onSubmit={log('submit')} busy={busy}
          disabled={gateState.kind !== 'connected'} previewBeforeSend={preview} onPreviewBeforeSend={setPreview} showExamples={!run} />
      </div>
    </section>
    {run && <AdvisorReportView run={run} anchorDate={SYNTHETIC_ANCHOR} conceptLabels={SYNTHETIC_LABELS}
      actions={{ onCancel: log('cancel'), onRetry: log('retry'), onOpenSource: id => { console.info(`[preview] open ${id}`); },
        onReadSources: log('read sources'), onReconnect: log('reconnect'), onSend: log('send'), onStopReview: log('stop'), onAutoContinue: noop }} />}
  </div>;
}

/** Interactive run: progressive steps on a timer, cancellable at any point. */
function Simulation() {
  const [run, setRun] = useState<AdvisorRunView | null>(null);
  const [question, setQuestion] = useState('我的 LDL 這一年平均多少？');
  const timers = useRef<number[]>([]);
  const started = useRef(0);
  const clear = () => { timers.current.forEach(id => { window.clearTimeout(id); window.clearInterval(id); }); timers.current = []; };
  useEffect(() => clear, []);
  const tick = () => { setRun(current => current && ['warming', 'running'].includes(current.phase) ? { ...current, elapsedMs: performance.now() - started.current } : current); };
  function start(text: string) {
    clear(); started.current = performance.now();
    const base: AdvisorRunView = { phase: 'warming', question: text, report: null, pendingLabel: null, elapsedMs: 0, previews: [], awaiting: null, error: null };
    setRun(base);
    timers.current.push(window.setInterval(tick, 100));
    const at = (ms: number, update: (current: AdvisorRunView) => AdvisorRunView) => {
      timers.current.push(window.setTimeout(() => { setRun(current => current ? update(current) : current); }, ms));
    };
    const partial = (steps: number) => ({ ...REPORT_SERIES, steps: REPORT_SERIES.steps.slice(0, steps), results: [], sufficiency: [], sources: steps > 1 ? REPORT_SERIES.sources : [], complete: false });
    at(300, current => ({ ...current, phase: 'running', report: partial(0), pendingLabel: '篩選紀錄', previews: [PREVIEW_ROUND_1] }));
    at(800, current => ({ ...current, report: partial(1), pendingLabel: '統計計算' }));
    at(1300, current => ({ ...current, report: partial(2), pendingLabel: '結果比較' }));
    at(1800, current => ({ ...current, report: partial(3), pendingLabel: '完成報表' }));
    at(2200, current => { clear(); return { ...current, phase: 'done', report: REPORT_SERIES, pendingLabel: null, elapsedMs: performance.now() - started.current }; });
  }
  function cancel() {
    clear();
    setRun(current => current && current.report ? { ...current, phase: 'cancelled', pendingLabel: null,
      report: { ...current.report, refusal: { status: 'cancelled', label: '已取消' }, complete: false } } : current && { ...current, phase: 'cancelled' });
  }
  const busy = run ? ['warming', 'running'].includes(run.phase) : false;
  return <div className="aiq-pv-page">
    <section className="panel aiq-card" aria-labelledby="aiq-pv-sim-title">
      <header className="aiq-card-head"><div><span className="aiq-eyebrow">互動模擬</span><h2 id="aiq-pv-sim-title">逐步呈現與停止</h2></div></header>
      <div className="aiq-card-body">
        <AdvisorAsk value={question} onChange={setQuestion} onSubmit={start} busy={busy} disabled={false}
          previewBeforeSend={false} onPreviewBeforeSend={noop} showExamples={!run} />
      </div>
    </section>
    {run && <AdvisorReportView run={run} anchorDate={SYNTHETIC_ANCHOR} conceptLabels={SYNTHETIC_LABELS}
      actions={{ onCancel: cancel, onRetry: () => { start(question); }, onOpenSource: noop }} />}
  </div>;
}

function attestation(state: AttestationState) {
  return <section className="panel aiq-card" aria-label="帳戶設定確認"><div className="aiq-card-body">
    <AccountSettingsCheck state={state} actions={{ onConfirm: log('attest confirm'), onWithdraw: log('attest withdraw'), onLater: log('attest later') }} />
  </div></section>;
}

/** Interactive: confirm, withdraw (questions pause), confirm again. */
function AttestationFlow() {
  const [state, setState] = useState<AttestationState>({ kind: 'needed', reason: 'first' });
  const [question, setQuestion] = useState('');
  const confirmed = state.kind === 'confirmed';
  return <section className="panel aiq-card" aria-labelledby="aiq-pv-attest-title">
    <header className="aiq-card-head"><div><span className="aiq-eyebrow">健康問答</span><h2 id="aiq-pv-attest-title">問自己的紀錄</h2></div></header>
    <div className="aiq-card-body">
      <AccountSettingsCheck key={state.kind === 'needed' ? state.reason : 'confirmed'} state={state} actions={{
        onConfirm: () => { setState({ kind: 'confirmed', confirmedAt: '今天 10:45' }); },
        onWithdraw: () => { setState({ kind: 'needed', reason: 'withdrawn' }); },
      }} />
      <AdvisorAsk value={question} onChange={setQuestion} onSubmit={log('submit')} busy={false} disabled={!confirmed}
        previewBeforeSend={false} onPreviewBeforeSend={noop} showExamples={false} speech={{ Recognition: null }} />
    </div>
  </section>;
}

/**
 * Mock platform recognizer: scripted interim results then one final result.
 * The Orca preview browser cannot show a real microphone permission prompt,
 * so permission is mocked through queryMicrophone.
 */
function mockSpeech({ availability = null, install = true, permission = 'prompt', error }: {
  availability?: Availability | null; install?: boolean; permission?: 'granted' | 'denied' | 'prompt'; error?: string;
}): SpeechEnvironment {
  const phrases = ['我的', '我的 LDL', '我的 LDL 這一年', '我的 LDL 這一年平均'];
  const finalText = '我的 LDL 這一年平均多少？';
  const emit = (target: RecognitionLike, text: string, isFinal: boolean) => {
    const event: RecognitionResultEvent = { resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal })] };
    target.onresult?.(event);
  };
  class MockRecognition implements RecognitionLike {
    lang = ''; interimResults = false; continuous = false; maxAlternatives = 1; processLocally = false;
    onresult: RecognitionLike['onresult'] = null; onerror: RecognitionLike['onerror'] = null; onend: RecognitionLike['onend'] = null;
    #timers: number[] = []; #heard = 0;
    #clear() { this.#timers.forEach(id => { window.clearTimeout(id); }); this.#timers = []; }
    #end() { this.#clear(); this.onend?.(); }
    start() {
      console.info(`[preview] recognition start lang=${this.lang} processLocally=${String(this.processLocally)}`);
      if (error) { this.#timers.push(window.setTimeout(() => { this.onerror?.({ error }); this.#end(); }, 500)); return; }
      phrases.forEach((text, index) => this.#timers.push(window.setTimeout(() => { this.#heard = index + 1; emit(this, text, false); }, 700 + index * 550)));
      this.#timers.push(window.setTimeout(() => { emit(this, finalText, true); this.#end(); }, 700 + phrases.length * 550 + 300));
    }
    stop() { if (this.#heard) emit(this, phrases[this.#heard - 1] ?? '', true); this.#end(); }
    abort() { this.#clear(); this.onerror?.({ error: 'aborted' }); this.onend?.(); }
  }
  const Recognition = MockRecognition as RecognitionConstructor;
  if (availability) {
    Recognition.available = () => Promise.resolve(availability);
    Recognition.install = () => new Promise(resolve => { window.setTimeout(() => { resolve(install); }, 1500); });
  }
  return { Recognition, queryMicrophone: () => Promise.resolve(permission) };
}

/** Static voice state in the same field layout AdvisorAsk renders. */
function VoiceFrame({ state, value = '' }: { state: VoiceState; value?: string }) {
  const actions = { onTap: log('voice tap'), onConfirm: log('voice confirm'), onDismiss: log('voice dismiss'), onCancel: log('voice cancel') };
  return <div className="aiq-ask">
    <label className="aiq-ask-label" htmlFor={`aiq-pv-voice-${state.kind}`}>想算什麼？</label>
    <div className="aiq-ask-field">
      <Input.TextArea id={`aiq-pv-voice-${state.kind}`} value={value} readOnly autoSize={{ minRows: 2, maxRows: 5 }} placeholder="例如：我的 LDL 這一年平均多少？" />
      <VoiceButton state={state} disabled={false} onTap={actions.onTap} />
    </div>
    <VoiceStatus state={state} actions={actions} />
  </div>;
}

function VoicePage({ speech }: { speech: SpeechEnvironment }) {
  const [question, setQuestion] = useState('');
  const [preview, setPreview] = useState(false);
  return <section className="panel aiq-card" aria-label="語音輸入模擬">
    <div className="aiq-card-body">
      <AdvisorAsk value={question} onChange={setQuestion} onSubmit={log('submit')} busy={false} disabled={false}
        previewBeforeSend={preview} onPreviewBeforeSend={setPreview} showExamples={false} speech={speech} />
    </div>
  </section>;
}

function DialogHost({ dialog, setDialog }: { dialog: Dialog; setDialog: (value: Dialog) => void }) {
  const close = () => { setDialog(null); };
  return <>
    <ProviderConsentDialog open={dialog === 'provider'} onAgree={close} onDecline={close}
      info={{ provider: 'OpenRouter', model: 'Claude Haiku 5.5', upstreams: ['合成 ZDR 上游'], policyUrl: 'https://openrouter.ai/docs/guides/privacy/data-collection' }} />
    <WikiConsentDialog open={dialog === 'wiki'} onAgree={close} onSessionOnly={close} />
    <DeleteAllDialog open={dialog === 'delete' || dialog === 'delete-done'} phase={dialog === 'delete-done' ? 'done' : 'confirm'} hasPasskey onConfirm={() => { setDialog('delete-done'); }} onClose={close} />
    <DisconnectDialog open={dialog === 'disconnect'} hasPasskey onConfirm={close} onClose={close} />
  </>;
}

const ITEMS: readonly Item[] = [
  { id: 'unavailable-not-enabled', group: '可用性', title: '尚未啟用', render: () => <AdvisorUnavailable reason="not_enabled" onEnable={noop} onOpenRecords={noop} /> },
  { id: 'unavailable-adult-only', group: '可用性', title: '未滿 18 歲', render: () => <AdvisorUnavailable reason="adult_only" onOpenRecords={noop} /> },
  { id: 'unavailable-imported', group: '可用性', title: '匯入檔／示範資料', render: () => <AdvisorUnavailable reason="imported_data" onOpenRecords={noop} /> },
  { id: 'unavailable-browser', group: '可用性', title: '瀏覽器不支援', render: () => <AdvisorUnavailable reason="browser_unsupported" /> },
  { id: 'unavailable-paused', group: '可用性', title: '服務暫停（無合格模型）', render: () => <AdvisorUnavailable reason="service_paused" onOpenRecords={noop} /> },
  { id: 'opt-in', group: '可用性', title: '成人啟用', render: () => <AdultOptIn onEnable={log('enable')} onNotAdult={log('not adult')} onLater={log('later')} /> },
  { id: 'conn-disconnected', group: '連線', title: '尚未連線（供應商清單）', render: () => connection({ kind: 'disconnected' }) },
  { id: 'conn-authorizing', group: '連線', title: '前往 OpenRouter 授權', render: () => connection({ kind: 'authorizing' }) },
  { id: 'conn-verifying', group: '連線', title: '回來後確認中', render: () => connection({ kind: 'verifying', step: 'account' }) },
  { id: 'conn-offer', group: '連線', title: '已連線：首次建立通行金鑰', render: () => connection(connected('offer')) },
  { id: 'conn-creating', group: '連線', title: '建立通行金鑰中', render: () => connection(connected('creating')) },
  { id: 'conn-passkey', group: '連線', title: '已解鎖（加密保存）', render: () => connection(connected('passkey')) },
  { id: 'conn-session', group: '連線', title: '已連線（只在本分頁）', render: () => connection(connected('session')) },
  { id: 'conn-unsupported', group: '連線', title: '裝置不支援通行金鑰', render: () => connection(connected('unsupported')) },
  { id: 'conn-locked', group: '連線', title: '已鎖定，等待解鎖', render: () => connection({ kind: 'locked' }) },
  { id: 'conn-unlocking', group: '連線', title: '解鎖中', render: () => connection({ kind: 'unlocking' }) },
  { id: 'conn-reconnect', group: '連線', title: '需要重新連線（非錯誤）', render: () => connection({ kind: 'reconnect' }) },
  { id: 'conn-error-passkey', group: '連線', title: '錯誤：解鎖失敗', render: () => connection({ kind: 'error', code: 'passkey_failed' }) },
  { id: 'conn-error-policy', group: '連線', title: '錯誤：無合格 ZDR 模型', render: () => connection({ kind: 'error', code: 'policy_blocked' }) },
  { id: 'conn-error-billing', group: '連線', title: '錯誤：需要額度', render: () => connection({ kind: 'error', code: 'billing_required' }) },
  { id: 'conn-error-state', group: '連線', title: '錯誤：授權回應不符', render: () => connection({ kind: 'error', code: 'state_mismatch' }) },
  { id: 'attest-first', group: '帳戶設定確認', title: '第一次提問前', render: () => attestation({ kind: 'needed', reason: 'first' }) },
  { id: 'attest-new-key', group: '帳戶設定確認', title: '換了不同金鑰', render: () => attestation({ kind: 'needed', reason: 'new_key' }) },
  { id: 'attest-withdrawn', group: '帳戶設定確認', title: '已撤回（問答暫停）', render: () => attestation({ kind: 'needed', reason: 'withdrawn' }) },
  { id: 'attest-confirmed', group: '帳戶設定確認', title: '已由你確認', render: () => attestation({ kind: 'confirmed', confirmedAt: '今天 10:45' }) },
  { id: 'attest-flow', group: '帳戶設定確認', title: '互動：確認、撤回、再確認', render: () => <AttestationFlow /> },
  { id: 'gate-locked', group: '提問前提示', title: '已鎖定', render: () => gate({ kind: 'locked' }) },
  { id: 'gate-unlocking', group: '提問前提示', title: '解鎖中', render: () => gate({ kind: 'unlocking' }) },
  { id: 'gate-reconnect', group: '提問前提示', title: '需要重新連線', render: () => gate({ kind: 'reconnect' }) },
  { id: 'gate-disconnected', group: '提問前提示', title: '尚未連線', render: () => gate({ kind: 'disconnected' }) },
  { id: 'gate-error', group: '提問前提示', title: '錯誤', render: () => gate({ kind: 'error', code: 'expired' }) },
  { id: 'payload-review', group: '送出內容', title: '送出前確認', render: () => <PayloadPreviewCard preview={PREVIEW_ROUND_1} mode="review" onSend={noop} onStop={noop} onAutoContinue={noop} /> },
  { id: 'ask-idle', group: '健康問答', title: '提問（鎖定中）', render: () => <QuestionPage run={null} gateState={{ kind: 'locked' }} /> },
  { id: 'ask-ready', group: '健康問答', title: '提問（可用）', render: () => <QuestionPage run={null} /> },
  ...Object.entries(RUN_STATES).map(([id, run]): Item => ({ id: `run-${id}`, group: '健康問答', title: `報表：${id}`, render: () => <QuestionPage run={run} /> })),
  { id: 'simulate', group: '健康問答', title: '互動模擬（逐步呈現、可停止）', render: () => <Simulation /> },
  { id: 'voice-unsupported', group: '語音輸入', title: '不支援：提示鍵盤聽寫', render: () => <VoiceFrame state={{ kind: 'unsupported' }} /> },
  { id: 'voice-prompt-local', group: '語音輸入', title: '第一次使用說明（本機辨識）', render: () => <VoiceFrame state={{ kind: 'prompt', mode: 'local' }} /> },
  { id: 'voice-prompt-installable', group: '語音輸入', title: '第一次使用說明（需下載本機辨識）', render: () => <VoiceFrame state={{ kind: 'prompt', mode: 'installable' }} /> },
  { id: 'voice-prompt-cloud', group: '語音輸入', title: '第一次使用說明（雲端辨識揭露）', render: () => <VoiceFrame state={{ kind: 'prompt', mode: 'cloud' }} /> },
  { id: 'voice-preparing', group: '語音輸入', title: '下載本機辨識中', render: () => <VoiceFrame state={{ kind: 'preparing' }} /> },
  { id: 'voice-listening', group: '語音輸入', title: '聆聽中（即時文字）', render: () => <VoiceFrame state={{ kind: 'listening', mode: 'local', final: '我的 LDL ', interim: '這一年平均' }} /> },
  { id: 'voice-listening-empty', group: '語音輸入', title: '聆聽中（尚未聽到）', render: () => <VoiceFrame state={{ kind: 'listening', mode: 'cloud', final: '', interim: '' }} /> },
  { id: 'voice-stopped', group: '語音輸入', title: '已放入問題框', render: () => <VoiceFrame state={{ kind: 'stopped', transcript: '我的 LDL 這一年平均多少？' }} value="我的 LDL 這一年平均多少？" /> },
  { id: 'voice-error-denied', group: '語音輸入', title: '錯誤：麥克風權限被拒', render: () => <VoiceFrame state={{ kind: 'error', code: 'denied' }} /> },
  { id: 'voice-error-local', group: '語音輸入', title: '錯誤：本機無法辨識', render: () => <VoiceFrame state={{ kind: 'error', code: 'local-unavailable' }} /> },
  { id: 'voice-error-no-speech', group: '語音輸入', title: '錯誤：沒聽到聲音', render: () => <VoiceFrame state={{ kind: 'error', code: 'no-speech' }} /> },
  { id: 'voice-live-local', group: '語音輸入', title: '互動：本機辨識（模擬）', render: () => <VoicePage speech={mockSpeech({ availability: 'available' })} /> },
  { id: 'voice-live-install', group: '語音輸入', title: '互動：先下載再本機辨識（模擬）', render: () => <VoicePage speech={mockSpeech({ availability: 'downloadable' })} /> },
  { id: 'voice-live-install-fail', group: '語音輸入', title: '互動：下載失敗改問雲端（模擬）', render: () => <VoicePage speech={mockSpeech({ availability: 'downloadable', install: false })} /> },
  { id: 'voice-live-cloud', group: '語音輸入', title: '互動：雲端辨識（模擬）', render: () => <VoicePage speech={mockSpeech({})} /> },
  { id: 'voice-live-denied', group: '語音輸入', title: '互動：權限已封鎖（模擬）', render: () => <VoicePage speech={mockSpeech({ permission: 'denied' })} /> },
  { id: 'voice-live-local-fail', group: '語音輸入', title: '互動：本機引擎不可用（模擬）', render: () => <VoicePage speech={mockSpeech({ availability: 'available', error: 'service-not-allowed' })} /> },
];
const DIALOGS: readonly { id: Exclude<Dialog, null>; title: string }[] = [
  { id: 'provider', title: '供應商同意' }, { id: 'wiki', title: '保存計算結果同意' }, { id: 'delete', title: '刪除所有 AI 資料' },
  { id: 'delete-done', title: '刪除完成' }, { id: 'disconnect', title: '中斷連線' },
];

function applyDisplay(theme: string, scale: string) {
  const root = document.documentElement;
  root.dataset['theme'] = theme === 'dark' ? 'dark' : 'light';
  root.style.colorScheme = root.dataset['theme'];
  root.style.setProperty('--font-scale', scale);
}

function Harness() {
  const [theme, setTheme] = useState(params.get('theme') ?? 'light');
  const [scale, setScale] = useState(params.get('scale') ?? '1');
  const initialDialog = single?.startsWith('dialog-') ? single.slice('dialog-'.length) as Exclude<Dialog, null> : null;
  const [dialog, setDialog] = useState<Dialog>(initialDialog);
  useEffect(() => { applyDisplay(theme, scale); }, [theme, scale]);
  const shown = single ? ITEMS.filter(item => item.id === single) : ITEMS;
  const groups = [...new Set(shown.map(item => item.group))];
  return <div className={`aiq-pv${single ? ' is-single' : ''}`}>
    <div className="aiq-pv-banner" role="note"><b>合成資料預覽</b>：所有人名、院所、數值與連線都是示範，不是真實病歷或帳戶。</div>
    {!single && <header className="aiq-pv-head">
      <h1>健康問答 UI 狀態預覽</h1>
      <div className="aiq-pv-controls" role="group" aria-label="顯示設定">
        <Button variant={theme === 'light' ? 'primary' : 'secondary'} onClick={() => { setTheme('light'); }}>淺色</Button>
        <Button variant={theme === 'dark' ? 'primary' : 'secondary'} onClick={() => { setTheme('dark'); }}>深色</Button>
        {['1', '1.5', '2'].map(value => <Button key={value} variant={scale === value ? 'primary' : 'secondary'} onClick={() => { setScale(value); }}>{Number(value) * 100}%</Button>)}
      </div>
      <div className="aiq-pv-controls" role="group" aria-label="開啟對話框">
        {DIALOGS.map(item => <Button key={item.id} variant="secondary" onClick={() => { setDialog(item.id); }}>{item.title}</Button>)}
      </div>
      <nav aria-label="狀態清單" className="aiq-pv-nav">{ITEMS.map(item => <a key={item.id} href={`?view=${item.id}&theme=${theme}&scale=${scale}`}>{item.id}</a>)}</nav>
    </header>}
    {groups.map(group => <section key={group} className="aiq-pv-group" aria-label={group}>
      {!single && <h2 className="aiq-pv-group-title">{group}</h2>}
      {shown.filter(item => item.group === group).map(item => <div key={item.id} className="aiq-pv-item" id={item.id}>
        {!single && <p className="aiq-pv-label"><code>{item.id}</code>{item.title}</p>}
        {item.render()}
      </div>)}
    </section>)}
    {initialDialog && <p className="aiq-pv-label">對話框預覽：<code>{single}</code></p>}
    <DialogHost dialog={dialog} setDialog={setDialog} />
    <footer className="aiq-pv-foot"><Copyright /></footer>
  </div>;
}

const root = document.getElementById('root');
if (!root) throw new Error('Preview root element is missing.');
applyDisplay(params.get('theme') ?? 'light', params.get('scale') ?? '1');
createRoot(root).render(<StrictMode><UiProvider><Harness /></UiProvider></StrictMode>);
