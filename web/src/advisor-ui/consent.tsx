// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Adult opt-in, unavailable states and the three separate consents: provider,
// on-device Wiki storage and delete-everything. Presentational only; the
// caller records decisions and performs deletion.
import { Checkbox, Modal as AntModal } from 'antd';
import { useState, type ReactNode } from 'react';
import { Button } from '../components/ui/button.tsx';
import { Copyright } from '../ui.tsx';
import { Notice, OPENROUTER_KEYS_URL } from './connection.tsx';
import { Glyph, type GlyphName } from './glyphs.tsx';

/* ------------------------------------------------------------ availability */

export type UnavailableReason = 'not_enabled' | 'adult_only' | 'imported_data' | 'browser_unsupported' | 'service_paused';
const UNAVAILABLE: Readonly<Record<UnavailableReason, { glyph: GlyphName; title: string; body: string }>> = {
  not_enabled: { glyph: 'spark', title: '健康問答尚未啟用', body: '健康問答是另外啟用的功能。其他頁面照常使用，不受影響。' },
  adult_only: { glyph: 'user', title: '健康問答只提供成年人使用', body: '這項功能需年滿 18 歲才能啟用。檢驗總覽、趨勢與醫療紀錄等頁面都可以照常使用。' },
  imported_data: { glyph: 'database', title: '開啟的檔案或示範資料無法使用健康問答', body: '健康問答只能用於登入後屬於你本人的資料。檔案內容仍可在其他頁面查看。' },
  browser_unsupported: { glyph: 'info', title: '這個瀏覽器無法使用健康問答', body: '請改用較新版本的 Safari、Chrome 或 Edge。其他頁面照常使用。' },
  service_paused: { glyph: 'pause', title: '健康問答暫停中', body: '目前沒有符合隱私條件的 AI 模型可用，所以暫停服務。原始紀錄仍可在其他頁面查看。' },
};

/** Calm placeholder for everyone who cannot or did not enable the feature. */
export function AdvisorUnavailable({ reason, onEnable, onOpenRecords }: {
  reason: UnavailableReason; onEnable?: () => void; onOpenRecords?: () => void;
}) {
  const copy = UNAVAILABLE[reason];
  return <section className="panel aiq-card aiq-unavailable" aria-labelledby="aiq-unavailable-title">
    <span className="aiq-unavailable-icon"><Glyph name={copy.glyph} size={28} /></span>
    <h2 id="aiq-unavailable-title">{copy.title}</h2>
    <p>{copy.body}</p>
    <div className="aiq-actions aiq-actions-center">
      {reason === 'not_enabled' && onEnable && <Button onClick={onEnable}>了解並啟用</Button>}
      {onOpenRecords && <Button variant="secondary" onClick={onOpenRecords}>查看醫療紀錄</Button>}
    </div>
  </section>;
}

/* ---------------------------------------------------------------- opt-in */

const PROMISES: readonly { glyph: GlyphName; title: string; body: string }[] = [
  { glyph: 'ruler', title: '你提問，程式計算', body: 'AI 只決定要用哪些計算步驟；數值、單位與日期都由這部裝置上的程式計算。' },
  { glyph: 'shield', title: '只送必要欄位', body: '姓名、證號、生日、醫師與備註不會送出；院所改成代號，日期改成相對天數。' },
  { glyph: 'eye', title: '送出前可以查看', body: '每個問題都能打開「送出內容」，看到實際離開裝置的資料。' },
  { glyph: 'cross', title: '隨時全部刪除', body: '一個按鈕刪除連線、同意與所有 AI 計算結果。' },
];

/** Adults-only opt-in. Self-declaration; never treated as identity proof. */
export function AdultOptIn({ onEnable, onNotAdult, onLater }: { onEnable: () => void; onNotAdult: () => void; onLater: () => void }) {
  const [adult, setAdult] = useState(false);
  const [understood, setUnderstood] = useState(false);
  return <section className="panel aiq-card" aria-labelledby="aiq-optin-title">
    <header className="aiq-card-head">
      <div><span className="aiq-eyebrow">另外啟用的功能</span><h2 id="aiq-optin-title">啟用健康問答</h2></div>
    </header>
    <div className="aiq-card-body">
      <p className="aiq-lead">用一句話詢問自己的紀錄，例如「我的 LDL 這一年平均多少？」。結果是程式計算的報表，附上每個數值的來源紀錄。</p>
      <ul className="aiq-promises">
        {PROMISES.map(item => <li key={item.title}>
          <span className="aiq-promise-icon"><Glyph name={item.glyph} /></span>
          <div><p className="aiq-promise-title">{item.title}</p><p>{item.body}</p></div>
        </li>)}
      </ul>
      <fieldset className="aiq-confirm">
        <legend className="sr-only">啟用前確認</legend>
        <Checkbox checked={adult} onChange={event => setAdult(event.target.checked)}>我已年滿 18 歲</Checkbox>
        <Checkbox checked={understood} onChange={event => setUnderstood(event.target.checked)}>
          我了解健康問答不是診斷；用藥或治療的調整要與醫師討論
        </Checkbox>
      </fieldset>
      <div className="aiq-actions">
        <Button size="lg" disabled={!adult || !understood} onClick={onEnable}>啟用健康問答</Button>
        <Button variant="ghost" onClick={onLater}>暫不啟用</Button>
      </div>
      <div className="aiq-minor">
        <p className="aiq-hint">未滿 18 歲時這項功能保持關閉，其他頁面照常使用。</p>
        <Button variant="ghost" size="sm" onClick={onNotAdult}>我未滿 18 歲</Button>
      </div>
    </div>
    <footer className="aiq-card-foot"><Copyright /></footer>
  </section>;
}

/* --------------------------------------------------------------- dialogs */

function ConsentModal({ open, title, children, footer, onClose, busy = false }: {
  open: boolean; title: string; children: ReactNode; footer: ReactNode; onClose: () => void; busy?: boolean;
}) {
  return <AntModal open={open} centered destroyOnHidden width={620} title={<h2>{title}</h2>} className="aiq-modal"
    mask={{ closable: !busy }} keyboard={!busy} closable={busy ? false : { 'aria-label': '關閉視窗' }} onCancel={() => { if (!busy) onClose(); }}
    footer={<div className="aiq-modal-foot">{footer}<Copyright /></div>}>
    <div className="aiq-modal-body">{children}</div>
  </AntModal>;
}

function FieldList({ tone, title, items }: { tone: 'send' | 'keep'; title: string; items: readonly string[] }) {
  return <section className={`aiq-fieldlist is-${tone}`} aria-label={title}>
    <h3><Glyph name={tone === 'send' ? 'send' : 'lock'} size={18} />{title}</h3>
    <ul>{items.map(item => <li key={item}>{item}</li>)}</ul>
  </section>;
}

export const SENT_FIELDS = ['問題中的醫療詞彙與數字', '院所代號（院所A、院所B…）', '相對天數（例如「前 30 天」）',
  '檢驗數值、單位與原院參考範圍', '藥物類別、劑量、頻率與給藥天數', '檢查與處置類別', '程式算出的結果與筆數'] as const;
export const NEVER_SENT = ['姓名、身分證號、健保卡號', '出生日期與實際就醫日期', '院所名稱、醫師姓名', '備註、原始報告與附件', '電話、地址、email'] as const;

export interface ProviderConsentInfo { provider: string; model: string; upstreams: readonly string[]; policyUrl: string }

/** Per-provider consent: recipients, fields, retention, cost and rights. */
export function ProviderConsentDialog({ open, info, onAgree, onDecline }: {
  open: boolean; info: ProviderConsentInfo; onAgree: () => void; onDecline: () => void;
}) {
  const [read, setRead] = useState(false);
  return <ConsentModal open={open} title={`同意把問題交給 ${info.provider} 處理？`} onClose={onDecline}
    footer={<div className="aiq-actions"><Button variant="secondary" onClick={onDecline}>不同意</Button>
      <Button disabled={!read} onClick={onAgree}>同意並前往 {info.provider}</Button></div>}>
    <dl className="aiq-facts aiq-facts-compact">
      <div><dt>接收者</dt><dd>{info.provider}（AI 彙整服務）及上游 {info.upstreams.join('、')}</dd></div>
      <div><dt>模型</dt><dd>{info.model}</dd></div>
      <div><dt>用途</dt><dd>只用來決定計算步驟；數值由這部裝置計算</dd></div>
      <div><dt>費用</dt><dd>由你自己的 {info.provider} 帳戶支付</dd></div>
    </dl>
    <div className="aiq-fieldlists">
      <FieldList tone="send" title="會送出" items={SENT_FIELDS} />
      <FieldList tone="keep" title="永遠留在裝置" items={NEVER_SENT} />
    </div>
    <section className="aiq-policy" aria-labelledby="aiq-policy-title">
      <h3 id="aiq-policy-title"><Glyph name="shield" size={18} />{info.provider} 的保存政策</h3>
      <ul>
        <li>只使用零資料保留（ZDR）的上游模型，並關閉「安全保留」；沒有合格模型時不會改用其他服務。</li>
        <li>{info.provider} 不記錄問題內容、不拿來訓練，但會保留時間、模型與用量等中繼資料。</li>
        <li>依法律或安全事件處理，服務商仍可能有例外。</li>
      </ul>
      <p><a className="aiq-external" href={info.policyUrl} target="_blank" rel="noopener noreferrer">閱讀 {info.provider} 的資料政策<span className="sr-only">，在新分頁開啟</span></a></p>
    </section>
    <Notice glyph="info" title="去除識別資料不等於匿名" tone="caution">
      <p>檢驗數值與用藥組合仍可能被用來辨識一個人。原始報告不會送出，你也可以在每題送出前查看內容、取消或隨時中斷連線。</p>
    </Notice>
    <div className="aiq-confirm">
      <Checkbox checked={read} onChange={event => setRead(event.target.checked)}>我已了解會送出哪些資料，以及 {info.provider} 的保存政策</Checkbox>
    </div>
  </ConsentModal>;
}

/** Separate consent for keeping computed pages on this device. */
export function WikiConsentDialog({ open, limit = '16 MiB', onAgree, onSessionOnly }: {
  open: boolean; limit?: string; onAgree: () => void; onSessionOnly: () => void;
}) {
  return <ConsentModal open={open} title="在這部裝置保存計算結果？" onClose={onSessionOnly}
    footer={<div className="aiq-actions"><Button variant="secondary" onClick={onSessionOnly}>只用在這次</Button><Button onClick={onAgree}>同意保存</Button></div>}>
    <p className="aiq-lead">保存後，相同的問題可以直接顯示已驗證的結果，回答更快，也不必再送出資料。</p>
    <dl className="aiq-facts aiq-facts-compact">
      <div><dt>保存什麼</dt><dd>程式算出的結果與主題頁，連同來源紀錄與資料版本</dd></div>
      <div><dt>存在哪裡</dt><dd>只在這部裝置的瀏覽器，與健康快取同一處；不會上傳伺服器或 AI 服務</dd></div>
      <div><dt>容量</dt><dd>最多 {limit}；超過時停止新增，不會刪掉原始紀錄</dd></div>
      <div><dt>何時失效</dt><dd>紀錄更新後，舊結果自動停用並標示需要重新計算</dd></div>
      <div><dt>如何清除</dt><dd>隨時可清除；清除健康快取或「刪除所有 AI 資料」也會一併刪除</dd></div>
    </dl>
    <Notice glyph="lock" title="瀏覽器保存不是加密保險箱" tone="caution">
      <p>請不要在與他人共用的裝置上啟用。這份同意與 AI 服務的同意互相獨立。</p>
    </Notice>
  </ConsentModal>;
}

export type DeletePhase = 'confirm' | 'deleting' | 'done';

/** One action that removes every AI artifact on this device. */
export function DeleteAllDialog({ open, phase, hasPasskey, revokeUrl = OPENROUTER_KEYS_URL, onConfirm, onClose }: {
  open: boolean; phase: DeletePhase; hasPasskey: boolean; revokeUrl?: string; onConfirm: () => void; onClose: () => void;
}) {
  const [understood, setUnderstood] = useState(false);
  const busy = phase === 'deleting';
  const removed = ['OpenRouter 連線金鑰' + (hasPasskey ? '與加密保存的連線' : ''), 'AI 服務同意與健康問答啟用設定',
    '保存的計算結果與主題頁', '問答紀錄與送出內容紀錄'];
  return <ConsentModal open={open} busy={busy} title={phase === 'done' ? '已刪除這部裝置上的 AI 資料' : '刪除所有 AI 資料？'} onClose={onClose}
    footer={phase === 'done'
      ? <div className="aiq-actions"><Button onClick={onClose}>完成</Button></div>
      : <div className="aiq-actions"><Button variant="secondary" disabled={busy} onClick={onClose}>取消</Button>
        <Button className="aiq-danger-solid" disabled={!understood || busy} onClick={onConfirm}>{busy ? '刪除中…' : '刪除全部'}</Button></div>}>
    <ul className="aiq-outcomes">
      {removed.map(item => <li key={item} className={phase === 'done' ? 'is-done' : 'is-remove'}>
        <Glyph name={phase === 'done' ? 'check' : 'cross'} size={18} /><span>{item}</span>
      </li>)}
      <li className="is-kept"><Glyph name="database" size={18} /><span>健康紀錄與健康快取不受影響，另由「裝置保存」管理。</span></li>
      {hasPasskey && <li className="is-manual"><Glyph name="fingerprint" size={18} /><span>手機的通行金鑰清單可能仍留有「健康映覽」項目，可到手機的密碼設定中移除。</span></li>}
      <li className="is-manual"><Glyph name="link" size={18} /><span>OpenRouter 上的金鑰需要你到 <a className="aiq-external" href={revokeUrl} target="_blank" rel="noopener noreferrer">OpenRouter 金鑰頁面<span className="sr-only">，在新分頁開啟</span></a> 撤銷；已送出的問題依零資料保留政策不會被保存，但這裡無法刪除服務商的用量紀錄。</span></li>
    </ul>
    {phase !== 'done' && <div className="aiq-confirm">
      <Checkbox checked={understood} disabled={busy} onChange={event => setUnderstood(event.target.checked)}>我了解刪除後無法復原</Checkbox>
    </div>}
  </ConsentModal>;
}
