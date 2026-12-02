// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Voice input for the 健康問答 question box: platform speech recognition only,
// on-device when the browser offers it. Never submits: a final transcript is
// handed to the caller to place in the editable question box.
// Sources (checked 2026-12-03): W3C Web Speech API draft and MDN for
// processLocally / available() / install() (install needs transient activation;
// processLocally with no on-device engine fails with service-not-allowed);
// Chrome 139 release notes (on-device recognition); Apple WWDC21 "Develop
// advanced web content" (Safari uses the Siri engine, may be server-based and
// needs Siri or Dictation enabled; no on-device switch is exposed to the web).

/** Minimal structural types; browsers ship these under prefixed names. */
export interface RecognitionAlternative { transcript: string }
export interface RecognitionResult { readonly isFinal: boolean; readonly length: number; [index: number]: RecognitionAlternative | undefined }
export interface RecognitionResultEvent { readonly resultIndex: number; readonly results: { readonly length: number; [index: number]: RecognitionResult | undefined } }
export interface RecognitionLike {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  processLocally?: boolean;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void; abort: () => void;
}
export type Availability = 'unavailable' | 'downloadable' | 'downloading' | 'available';
export interface RecognitionOptions { langs: string[]; processLocally: boolean }
export interface RecognitionConstructor {
  new (): RecognitionLike;
  available?: (options: RecognitionOptions) => Promise<Availability>;
  install?: (options: RecognitionOptions) => Promise<boolean>;
}
export interface SpeechEnvironment {
  Recognition: RecognitionConstructor | null;
  /** navigator.permissions, when present; querying never prompts. */
  queryMicrophone?: (() => Promise<'granted' | 'denied' | 'prompt'>) | null;
}

/** local: recognised on this device; installable: an on-device pack can be
 * downloaded; cloud: the browser's own speech service (e.g. Google or Apple). */
export type VoiceMode = 'local' | 'installable' | 'cloud';
export type VoiceError = 'denied' | 'service' | 'no-speech' | 'audio' | 'network' | 'language' | 'local-unavailable' | 'install-failed' | 'failed';
export type VoiceState =
  | { kind: 'unsupported' }
  | { kind: 'idle'; mode: VoiceMode | null }
  /** One-line explanation (and cloud disclosure) before the first permission prompt. */
  | { kind: 'prompt'; mode: VoiceMode }
  | { kind: 'preparing' }
  | { kind: 'listening'; mode: VoiceMode; interim: string; final: string }
  | { kind: 'stopped'; transcript: string }
  | { kind: 'error'; code: VoiceError };

export const VOICE_ERRORS: Readonly<Record<VoiceError, string>> = {
  denied: '麥克風權限被拒絕。iPhone：到「設定 › Safari › 麥克風」改為「詢問」或「允許」；Android Chrome：點網址列左側的設定圖示 › 權限 › 麥克風。',
  service: '這部裝置目前不允許語音辨識。iPhone 請確認已開啟 Siri 或「設定 › 一般 › 鍵盤 › 啟用聽寫」。',
  'no-speech': '沒有聽到聲音，請靠近手機再說一次。',
  audio: '找不到可用的麥克風。',
  network: '語音辨識需要網路連線，請確認網路後再試。',
  language: '這個瀏覽器不支援中文（台灣）語音辨識。可以改用手機鍵盤上的聽寫鍵。',
  'local-unavailable': '這部裝置無法在本機辨識中文（台灣）語音。可以改用手機鍵盤上的聽寫鍵。',
  'install-failed': '無法下載本機語音辨識，請稍後再試。',
  failed: '語音辨識沒有完成，請再試一次。',
};

function mapError(code: string): VoiceError | null {
  switch (code) {
    case 'aborted': return null;
    case 'not-allowed': return 'denied';
    case 'service-not-allowed': return 'service';
    case 'no-speech': return 'no-speech';
    case 'audio-capture': return 'audio';
    case 'network': return 'network';
    case 'language-not-supported': return 'language';
    default: return 'failed';
  }
}

/** Browser feature detection; returns an environment with no constructor when unsupported. */
export function browserSpeechEnvironment(): SpeechEnvironment {
  if (typeof window === 'undefined') return { Recognition: null };
  const scope = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  const permissions = typeof navigator !== 'undefined' ? (navigator as { permissions?: { query?: (descriptor: { name: string }) => Promise<{ state: string }> } }).permissions : undefined;
  const query = permissions?.query;
  return {
    Recognition: scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null,
    queryMicrophone: query ? async () => {
      const status = await query.call(permissions, { name: 'microphone' });
      return status.state === 'granted' || status.state === 'denied' ? status.state : 'prompt';
    } : null,
  };
}

export function joinTranscript(current: string, addition: string): string {
  const text = addition.trim();
  if (!text) return current;
  return current.trim() ? `${current.replace(/\s+$/u, '')} ${text}` : text;
}

/**
 * State machine around one platform recognizer. Each listening session gets an
 * epoch; events from an aborted or superseded session are ignored, so a late
 * result can never write into the box after cancel.
 */
export class VoiceController {
  #env: SpeechEnvironment;
  #lang: string;
  #listener: (state: VoiceState) => void;
  #onTranscript: (text: string) => void;
  #state: VoiceState;
  #mode: VoiceMode | null = null;
  #acknowledged = false;
  #epoch = 0;
  #active: RecognitionLike | null = null;

  constructor(env: SpeechEnvironment, onTranscript: (text: string) => void, listener: (state: VoiceState) => void, lang = 'zh-TW') {
    this.#env = env; this.#lang = lang; this.#listener = listener; this.#onTranscript = onTranscript;
    this.#state = env.Recognition ? { kind: 'idle', mode: null } : { kind: 'unsupported' };
  }
  get state(): VoiceState { return this.#state; }
  #set(state: VoiceState): void { this.#state = state; this.#listener(state); }
  #options(): RecognitionOptions { return { langs: [this.#lang], processLocally: true }; }

  /** Where recognition would run. No permission prompt and no audio. */
  async probe(): Promise<VoiceMode | null> {
    const Recognition = this.#env.Recognition;
    if (!Recognition) return null;
    let mode: VoiceMode = 'cloud';
    if (typeof Recognition.available === 'function') {
      try {
        const status = await Recognition.available(this.#options());
        mode = status === 'available' ? 'local' : status === 'downloadable' || status === 'downloading' ? 'installable' : 'cloud';
      } catch { mode = 'cloud'; }
    }
    this.#mode = mode;
    if (this.#state.kind === 'idle') this.#set({ kind: 'idle', mode });
    return mode;
  }

  /** Mic button: start (after the one-time explanation) or stop listening. */
  async tap(): Promise<void> {
    if (this.#state.kind === 'unsupported' || this.#state.kind === 'preparing') return;
    if (this.#state.kind === 'listening') { this.stop(); return; }
    const mode = this.#mode ?? await this.probe() ?? 'cloud';
    if (!this.#acknowledged) { this.#set({ kind: 'prompt', mode }); return; }
    await this.#begin(mode);
  }

  /** The person accepted the explanation shown in the prompt. */
  async confirm(): Promise<void> {
    if (this.#state.kind !== 'prompt') return;
    this.#acknowledged = true;
    await this.#begin(this.#state.mode);
  }
  dismiss(): void { if (this.#state.kind === 'prompt' || this.#state.kind === 'error' || this.#state.kind === 'stopped') this.#set({ kind: 'idle', mode: this.#mode }); }

  async #begin(requested: VoiceMode): Promise<void> {
    const Recognition = this.#env.Recognition;
    if (!Recognition) return;
    const epoch = ++this.#epoch;
    let mode = requested;
    if (mode === 'installable') {
      this.#set({ kind: 'preparing' });
      let installed: boolean;
      try { installed = typeof Recognition.install === 'function' && await Recognition.install(this.#options()); } catch { installed = false; }
      if (epoch !== this.#epoch) return;
      if (!installed) {
        // Never fall back to a cloud service silently: show the cloud disclosure again.
        this.#mode = 'cloud'; this.#acknowledged = false;
        this.#set({ kind: 'prompt', mode: 'cloud' });
        return;
      }
      mode = 'local'; this.#mode = 'local';
    }
    if (this.#env.queryMicrophone) {
      try {
        if (await this.#env.queryMicrophone() === 'denied') { if (epoch === this.#epoch) this.#set({ kind: 'error', code: 'denied' }); return; }
      } catch { /* Permission query is advisory; start() still prompts or fails. */ }
      if (epoch !== this.#epoch) return;
    }
    const recognition = new Recognition();
    recognition.lang = this.#lang; recognition.interimResults = true; recognition.continuous = false; recognition.maxAlternatives = 1;
    if (mode === 'local') recognition.processLocally = true;
    let final = '', failure: VoiceError | null = null;
    recognition.onresult = event => {
      if (epoch !== this.#epoch) return;
      let interim = '';
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const result = event.results[index], text = result?.[0]?.transcript ?? '';
        if (result?.isFinal) final += text; else interim += text;
      }
      this.#set({ kind: 'listening', mode, interim, final });
    };
    recognition.onerror = event => {
      if (epoch !== this.#epoch) return;
      // With processLocally, an unavailable on-device engine reports service-not-allowed.
      failure = mode === 'local' && event.error === 'service-not-allowed' ? 'local-unavailable' : mapError(event.error);
    };
    recognition.onend = () => {
      if (epoch !== this.#epoch) return;
      this.#active = null;
      if (failure) { this.#set({ kind: 'error', code: failure }); return; }
      const transcript = final.trim();
      if (!transcript) { this.#set({ kind: 'idle', mode: this.#mode }); return; }
      this.#onTranscript(transcript);
      this.#set({ kind: 'stopped', transcript });
    };
    this.#active = recognition;
    this.#set({ kind: 'listening', mode, interim: '', final: '' });
    try { recognition.start(); } catch {
      this.#active = null;
      this.#set({ kind: 'error', code: 'failed' });
    }
  }

  /** Stop listening and keep what was recognised. */
  stop(): void { this.#active?.stop(); }
  /** Discard the session: late events are ignored and nothing is inserted. */
  cancel(): void {
    this.#epoch++;
    const active = this.#active; this.#active = null;
    active?.abort();
    if (this.#state.kind !== 'unsupported') this.#set({ kind: 'idle', mode: this.#mode });
  }
}
