// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// One light step after connecting OpenRouter: the person confirms that three
// account settings are off. The app cannot read those settings, so the result
// is always shown as the person's own confirmation, and it can be withdrawn.
// Setting names and pages checked 2026-12-03 against OpenRouter docs:
// guides/features/input-output-logging, guides/privacy/data-collection,
// guides/features/broadcast (all three are off by default).
import { Checkbox } from 'antd';
import { useState } from 'react';
import { Button } from '../components/ui/button.tsx';
import { ExternalLink, Notice } from './connection.tsx';
import { Glyph } from './glyphs.tsx';
import type { AttestationReason, AttestationState } from './model.ts';

export type AccountSettingId = 'logging' | 'data_use' | 'broadcast';

export const OPENROUTER_SETTING_LINKS: Readonly<Record<AccountSettingId, string>> = {
  logging: 'https://openrouter.ai/settings/observability',
  data_use: 'https://openrouter.ai/workspaces/default/settings',
  broadcast: 'https://openrouter.ai/settings/observability',
};

export const ACCOUNT_SETTINGS: readonly { id: AccountSettingId; name: string; original: string; line: string; page: string }[] = [
  { id: 'logging', name: '輸入與輸出記錄', original: 'Input & Output Logging',
    line: '開啟時，OpenRouter 會保存每次的問題與回覆，讓你在記錄頁查看。', page: 'Observability 設定頁' },
  { id: 'data_use', name: '讓 OpenRouter 使用輸入與輸出', original: 'Inputs/Outputs Use',
    line: '開啟時，OpenRouter 可以用你的內容改善服務，換取 1% 折扣。', page: '隱私設定頁' },
  { id: 'broadcast', name: '轉送追蹤資料', original: 'Broadcast',
    line: '開啟時，每次請求的紀錄會轉送到你設定的第三方監控服務。', page: 'Observability 設定頁' },
];

const REASON_NOTE: Readonly<Record<Exclude<AttestationReason, 'first'>, { title: string; body: string }>> = {
  withdrawn: { title: '你已撤回確認，健康問答暫停中', body: '再次確認三項設定都關閉後，就可以繼續提問。' },
  new_key: { title: '這次連線用的是不同的金鑰', body: '可能是另一個 OpenRouter 帳戶，請再看一次這三項設定。' },
};

export interface AttestationActions { onConfirm: () => void; onWithdraw: () => void; onLater?: () => void }

/** The checklist (needed) or a compact confirmed summary with withdraw. */
export function AccountSettingsCheck({ state, links = OPENROUTER_SETTING_LINKS, actions }: {
  state: AttestationState; links?: Readonly<Record<AccountSettingId, string>>; actions: AttestationActions;
}) {
  return state.kind === 'needed'
    ? <AttestationChecklist reason={state.reason} links={links} actions={actions} />
    : <AttestationConfirmed confirmedAt={state.confirmedAt} links={links} onWithdraw={actions.onWithdraw} />;
}

function AttestationChecklist({ reason, links, actions }: { reason: AttestationReason; links: Readonly<Record<AccountSettingId, string>>; actions: AttestationActions }) {
  const [checked, setChecked] = useState<ReadonlySet<AccountSettingId>>(new Set());
  const all = ACCOUNT_SETTINGS.every(item => checked.has(item.id));
  const toggle = (id: AccountSettingId, on: boolean) => {
    setChecked(current => { const next = new Set(current); if (on) next.add(id); else next.delete(id); return next; });
  };
  return <section className="aiq-attest" aria-labelledby="aiq-attest-title">
    {reason !== 'first' && <Notice glyph={reason === 'withdrawn' ? 'pause' : 'key'} title={REASON_NOTE[reason].title}><p>{REASON_NOTE[reason].body}</p></Notice>}
    <div className="aiq-attest-head">
      <h3 id="aiq-attest-title">開始前，看一眼 OpenRouter 帳戶設定</h3>
      <p>這三項預設都是關閉的。請打開設定頁確認仍然關閉，約 30 秒。</p>
    </div>
    <ul className="aiq-attest-list">
      {ACCOUNT_SETTINGS.map(item => <li key={item.id} className={checked.has(item.id) ? 'is-checked' : undefined}>
        <Checkbox checked={checked.has(item.id)} onChange={event => { toggle(item.id, event.target.checked); }}
          aria-describedby={`aiq-attest-${item.id}`}>
          <span className="aiq-attest-name">{item.name}<span className="aiq-attest-original" lang="en">{item.original}</span></span>
          <span className="aiq-attest-state">已確認關閉</span>
        </Checkbox>
        <p id={`aiq-attest-${item.id}`} className="aiq-attest-line">{item.line}</p>
        <p className="aiq-attest-link"><ExternalLink href={links[item.id]}>{`打開${item.page}`}</ExternalLink></p>
      </li>)}
    </ul>
    <p className="aiq-attest-foot"><Glyph name="info" size={16} />這是你自己的確認，健康映覽無法讀取你的 OpenRouter 帳戶設定。之後隨時可以撤回。</p>
    <div className="aiq-actions">
      {actions.onLater && <Button variant="secondary" onClick={actions.onLater}>稍後再確認</Button>}
      <Button size="lg" disabled={!all} onClick={actions.onConfirm}><Glyph name="check" />三項都已關閉</Button>
    </div>
    {!all && <p className="aiq-hint" aria-live="polite">還有 {ACCOUNT_SETTINGS.length - checked.size} 項沒有勾選。</p>}
  </section>;
}

function AttestationConfirmed({ confirmedAt, links, onWithdraw }: { confirmedAt: string; links: Readonly<Record<AccountSettingId, string>>; onWithdraw: () => void }) {
  const [asking, setAsking] = useState(false);
  return <section className="aiq-attest is-confirmed" aria-labelledby="aiq-attest-done-title">
    <p id="aiq-attest-done-title" className="aiq-attest-done"><Glyph name="shield" size={18} />
      <span>你已確認 OpenRouter 的三項帳戶設定都關閉<span className="aiq-attest-by">由你確認．{confirmedAt}</span></span></p>
    <details className="aiq-disclosure">
      <summary>確認了哪些設定</summary>
      <div className="aiq-disclosure-body">
        <ul className="aiq-attest-summary">
          {ACCOUNT_SETTINGS.map(item => <li key={item.id}><b>{item.name}</b>（<span lang="en">{item.original}</span>）：關閉．<ExternalLink href={links[item.id]}>{`打開${item.page}`}</ExternalLink></li>)}
        </ul>
        <p>健康映覽無法查證這些設定。換用不同的金鑰重新連線時，會再請你確認一次。</p>
      </div>
    </details>
    {asking
      ? <div className="aiq-attest-withdraw" role="group" aria-label="撤回確認">
        <p>撤回後健康問答會暫停，直到你再次確認。</p>
        <div className="aiq-actions"><Button variant="secondary" onClick={() => { setAsking(false); }}>保留確認</Button>
          <Button variant="danger" onClick={() => { setAsking(false); onWithdraw(); }}>撤回確認</Button></div>
      </div>
      : <div className="aiq-actions"><Button variant="ghost" onClick={() => { setAsking(true); }}>撤回確認</Button></div>}
  </section>;
}
