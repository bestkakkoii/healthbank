// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// AI connection: provider list, OpenRouter PKCE connect, passkey vault and
// session-only states. Presentational: the caller owns PKCE, the vault and
// every network request, and passes the resulting state in.
import { Modal as AntModal } from 'antd';
import type { ReactNode } from 'react';
import { Button } from '../components/ui/button.tsx';
import { Copyright } from '../ui.tsx';
import { Glyph, type GlyphName } from './glyphs.tsx';
import { formatDate, type Tone } from './model.ts';

export type ConnectionErrorCode = 'cancelled' | 'state_mismatch' | 'policy_blocked' | 'billing_required' | 'rate_limited'
  | 'expired' | 'network' | 'region_unsupported' | 'passkey_failed' | 'passkey_create_failed';
export type VerifyStep = 'exchange' | 'account' | 'policy';
/** offer: just connected, passkey not yet decided; creating: OS passkey sheet open;
 * passkey: saved encrypted, unlocked for this session; session: user chose memory
 * only; unsupported: device has no usable passkey, memory only. */
export type VaultState = 'offer' | 'creating' | 'passkey' | 'session' | 'unsupported';
export interface ConnectionDetails {
  provider: string; model: string; upstreams: readonly string[]; keyLabel: string;
  limit: string | null; expiresOn: string | null; verifiedAt: string;
}
export type ConnectionState =
  | { kind: 'disconnected' }
  /** Consent exists, but the key lived only in a closed tab. Not an error. */
  | { kind: 'reconnect' }
  /** Encrypted key on this device, waiting for Face ID / fingerprint. */
  | { kind: 'locked' }
  | { kind: 'unlocking' }
  | { kind: 'authorizing' }
  | { kind: 'verifying'; step: VerifyStep }
  | { kind: 'connected'; vault: VaultState; details: ConnectionDetails }
  | { kind: 'error'; code: ConnectionErrorCode };
export interface ProviderOption {
  id: string; name: string; status: 'available' | 'planned'; summary: string; retention: string;
}

export const OPENROUTER_KEYS_URL = 'https://openrouter.ai/settings/keys';

const ERRORS: Readonly<Record<ConnectionErrorCode, { title: string; body: string; action: 'connect' | 'unlock' | 'account' | null }>> = {
  cancelled: { title: '已取消授權', body: '沒有建立連線，也沒有送出任何資料。', action: 'connect' },
  state_mismatch: { title: '授權回應不相符', body: '回傳的授權與這個頁面發出的請求不一致，為了安全已忽略，原本的設定沒有改變。', action: 'connect' },
  policy_blocked: { title: '目前沒有符合零資料保留的模型', body: '健康問答只使用不保存內容的模型（ZDR）。現在沒有符合條件的模型，所以沒有啟用，也不會改用會保存資料的服務。', action: null },
  billing_required: { title: 'OpenRouter 帳戶需要額度', body: '請先到 OpenRouter 帳戶儲值或調整額度，再回來連線。費用由你的 OpenRouter 帳戶支付。', action: 'account' },
  rate_limited: { title: 'OpenRouter 暫時忙碌', body: '請稍候一分鐘再試。', action: 'connect' },
  expired: { title: '這次連線已到期', body: '為了安全，每次連線都有期限。重新連線即可繼續使用。', action: 'connect' },
  network: { title: '無法連到 OpenRouter', body: '請確認網路後再試。沒有送出任何健康資料。', action: 'connect' },
  region_unsupported: { title: '所在地區無法使用', body: 'OpenRouter 或其合格模型目前不在你的地區提供服務。', action: null },
  passkey_failed: { title: '沒有完成解鎖', body: 'Face ID／指紋沒有完成或已取消。可以再試一次，或改用 OpenRouter 重新連線。', action: 'unlock' },
  passkey_create_failed: { title: '沒有建立通行金鑰', body: '這次連線仍可使用到關閉分頁為止；下次需要重新連線。', action: null },
};

function StatusPill({ tone, children }: { tone: Tone; children: string }) {
  return <span className={`aiq-pill tone-${tone}`}><span className="aiq-pill-dot" aria-hidden="true" />{children}</span>;
}

function stateHeadline(state: ConnectionState): { tone: Tone; label: string } {
  switch (state.kind) {
    case 'disconnected': return { tone: 'muted', label: '尚未連線' };
    case 'reconnect': return { tone: 'info', label: '需要重新連線' };
    case 'locked': return { tone: 'info', label: '已鎖定' };
    case 'unlocking': return { tone: 'info', label: '解鎖中' };
    case 'authorizing': return { tone: 'info', label: '等待授權' };
    case 'verifying': return { tone: 'info', label: '確認中' };
    case 'connected': return { tone: 'ok', label: '本次已連線' };
    case 'error': return { tone: state.code === 'passkey_create_failed' ? 'caution' : 'stop', label: '未連線' };
  }
}

export function ExternalLink({ href, children }: { href: string; children: string }) {
  const host = new URL(href).host;
  return <a className="aiq-external" href={href} target="_blank" rel="noopener noreferrer">
    {children}<span className="aiq-host">（{host}）</span><span className="sr-only">，在新分頁開啟</span>
  </a>;
}

/** Plain explanation of key lifetime and where to revoke it. */
export function KeyRevocationNote({ revokeUrl = OPENROUTER_KEYS_URL }: { revokeUrl?: string }) {
  return <details className="aiq-disclosure">
    <summary>金鑰保存在哪裡、如何撤銷</summary>
    <div className="aiq-disclosure-body">
      <p>每次連線，OpenRouter 會在你的帳戶建立一把有額度上限與期限的金鑰。健康映覽不會看到你的 OpenRouter 密碼。</p>
      <p>中斷連線會刪除這部裝置上的金鑰；要讓金鑰在 OpenRouter 立即失效，請到 OpenRouter 的金鑰頁面刪除名稱為「健康映覽」的金鑰。</p>
      <p><ExternalLink href={revokeUrl}>查看或撤銷 OpenRouter 金鑰</ExternalLink></p>
    </div>
  </details>;
}

const VERIFY_STEPS: readonly { id: VerifyStep; label: string }[] = [
  { id: 'exchange', label: '取得這次連線的金鑰' }, { id: 'account', label: '確認帳戶與額度' }, { id: 'policy', label: '確認只用零資料保留模型' },
];
function VerifyChecklist({ step }: { step: VerifyStep }) {
  const current = VERIFY_STEPS.findIndex(item => item.id === step);
  return <ol className="aiq-checklist" aria-label="連線確認步驟">
    {VERIFY_STEPS.map((item, index) => {
      const state = index < current ? 'done' : index === current ? 'active' : 'pending';
      return <li key={item.id} className={`is-${state}`} {...(state === 'active' ? { 'aria-current': 'step' as const } : {})}>
        <span className="aiq-check-mark" aria-hidden="true">{state === 'done' ? <Glyph name="check" size={16} /> : null}</span>
        <span>{item.label}</span>
        <span className="sr-only">{state === 'done' ? '（完成）' : state === 'active' ? '（進行中）' : '（等待中）'}</span>
      </li>;
    })}
  </ol>;
}

export function Notice({ glyph, title, children, tone = 'info' }: { glyph: GlyphName; title: string; children: ReactNode; tone?: Tone }) {
  return <div className={`aiq-notice tone-${tone}`}>
    <span className="aiq-notice-icon"><Glyph name={glyph} /></span>
    <div className="aiq-notice-body"><p className="aiq-notice-title">{title}</p>{children}</div>
  </div>;
}

export interface ConnectionActions {
  onConnect: (providerId: string) => void;
  onCancelConnect: () => void;
  onUnlock: () => void;
  onCreatePasskey: () => void;
  onSkipPasskey: () => void;
  onDisconnect: () => void;
  onDeleteAll: () => void;
}

/** Full connection management card (settings or the 健康問答 page). */
export function ConnectionPanel({ state, providers, revokeUrl = OPENROUTER_KEYS_URL, accountUrl = 'https://openrouter.ai/settings/credits', actions }: {
  state: ConnectionState; providers: readonly ProviderOption[]; revokeUrl?: string; accountUrl?: string; actions: ConnectionActions;
}) {
  const headline = stateHeadline(state);
  return <section className="panel aiq-card" aria-labelledby="aiq-connection-title">
    <header className="aiq-card-head">
      <div>
        <span className="aiq-eyebrow">AI 連線</span>
        <h2 id="aiq-connection-title">健康問答使用的 AI 服務</h2>
      </div>
      <StatusPill tone={headline.tone}>{headline.label}</StatusPill>
    </header>
    <div className="aiq-card-body" aria-live="polite">
      <ConnectionBody state={state} providers={providers} revokeUrl={revokeUrl} accountUrl={accountUrl} actions={actions} />
    </div>
    <footer className="aiq-card-foot"><Copyright /></footer>
  </section>;
}

function ConnectionBody({ state, providers, revokeUrl, accountUrl, actions }: {
  state: ConnectionState; providers: readonly ProviderOption[]; revokeUrl: string; accountUrl: string; actions: ConnectionActions;
}) {
  switch (state.kind) {
    case 'disconnected': return <ProviderList providers={providers} onConnect={actions.onConnect} />;
    case 'reconnect': return <>
      <Notice glyph="link" title="上次已同意使用 OpenRouter">
        <p>為了安全，連線只保存在當時的分頁。重新開啟頁面後，按一下即可再連線；已登入 OpenRouter 時通常只需按一次授權。</p>
      </Notice>
      <div className="aiq-actions"><Button size="lg" onClick={() => actions.onConnect('openrouter')}>重新連線 OpenRouter</Button></div>
      <KeyRevocationNote revokeUrl={revokeUrl} />
    </>;
    case 'locked': return <>
      <Notice glyph="lock" title="連線已加密保存在這部裝置">
        <p>用 Face ID、Touch ID 或指紋解鎖後，這次開啟期間都可以使用健康問答。</p>
      </Notice>
      <div className="aiq-actions">
        <Button size="lg" onClick={actions.onUnlock}><Glyph name="fingerprint" />解鎖 AI 連線</Button>
        <Button variant="ghost" onClick={actions.onDisconnect}>中斷連線</Button>
      </div>
    </>;
    case 'unlocking': return <Notice glyph="fingerprint" title="請依手機提示完成 Face ID 或指紋">
      <p>完成後會自動回到這裡。</p>
    </Notice>;
    case 'authorizing': return <>
      <Notice glyph="link" title="正在前往 OpenRouter 授權">
        <p>在 OpenRouter 頁面按「授權」後會自動回到健康映覽，不需要輸入任何金鑰。</p>
      </Notice>
      <div className="aiq-actions"><Button variant="secondary" onClick={actions.onCancelConnect}>取消</Button></div>
    </>;
    case 'verifying': return <>
      <p className="aiq-lead">已回到健康映覽，正在確認這次連線：</p>
      <VerifyChecklist step={state.step} />
      <div className="aiq-actions"><Button variant="secondary" onClick={actions.onCancelConnect}>取消</Button></div>
    </>;
    case 'connected': return <Connected vault={state.vault} details={state.details} revokeUrl={revokeUrl} actions={actions} />;
    case 'error': {
      const error = ERRORS[state.code];
      return <>
        <Notice glyph={state.code.startsWith('passkey') ? 'fingerprint' : 'cross'} title={error.title} tone={state.code === 'passkey_create_failed' ? 'caution' : 'stop'}>
          <p>{error.body}</p>
        </Notice>
        <div className="aiq-actions">
          {error.action === 'connect' && <Button onClick={() => actions.onConnect('openrouter')}>再連線一次</Button>}
          {error.action === 'unlock' && <><Button onClick={actions.onUnlock}><Glyph name="fingerprint" />再試一次</Button>
            <Button variant="secondary" onClick={() => actions.onConnect('openrouter')}>改用 OpenRouter 連線</Button></>}
          {error.action === 'account' && <Button asChild><a href={accountUrl} target="_blank" rel="noopener noreferrer">前往 OpenRouter 帳戶<span className="sr-only">，在新分頁開啟</span></a></Button>}
        </div>
      </>;
    }
  }
}

function ProviderList({ providers, onConnect }: { providers: readonly ProviderOption[]; onConnect: (id: string) => void }) {
  return <>
    <p className="aiq-lead">選擇要替你規劃計算步驟的 AI 服務。所有數值都在這部裝置計算；AI 只收到去除姓名、證號等識別資料的必要欄位，日期也改成相對天數。</p>
    <ul className="aiq-providers" aria-label="AI 服務">
      {providers.map(provider => <li key={provider.id} className={`aiq-provider is-${provider.status}`}>
        <div className="aiq-provider-main">
          <p className="aiq-provider-name">{provider.name}{provider.status === 'planned' && <span className="aiq-tag">日後開放</span>}</p>
          <p className="aiq-provider-summary">{provider.summary}</p>
          <p className="aiq-provider-retention"><Glyph name="shield" size={16} />{provider.retention}</p>
        </div>
        {provider.status === 'available' && <div className="aiq-provider-action">
          <Button size="lg" onClick={() => onConnect(provider.id)}>以 {provider.name} 登入連線</Button>
          <p className="aiq-hint">已登入 {provider.name} 時，只需按一次授權就會回來，不必輸入金鑰。</p>
        </div>}
      </li>)}
    </ul>
  </>;
}

function Connected({ vault, details, revokeUrl, actions }: {
  vault: VaultState; details: ConnectionDetails; revokeUrl: string; actions: ConnectionActions;
}) {
  const lifetime = vault === 'passkey' ? '已加密保存在這部裝置，這次開啟期間已解鎖' : '只在這個分頁；關閉或重新整理後需要重新連線';
  return <>
    {vault === 'offer' && <div className="aiq-offer">
      <Notice glyph="fingerprint" title="要讓這支手機記住連線嗎？">
        <p>金鑰會加密保存在這部裝置，之後用 Face ID 或指紋解鎖即可，不用每次重新登入 OpenRouter。</p>
      </Notice>
      <div className="aiq-actions">
        <Button onClick={actions.onCreatePasskey}><Glyph name="fingerprint" />建立通行金鑰</Button>
        <Button variant="ghost" onClick={actions.onSkipPasskey}>不用，每次重新連線</Button>
      </div>
    </div>}
    {vault === 'creating' && <Notice glyph="fingerprint" title="請依手機提示建立通行金鑰"><p>完成後會自動回到這裡。</p></Notice>}
    {vault === 'unsupported' && <Notice glyph="info" title="這部裝置無法用通行金鑰保存連線">
      <p>連線會在關閉分頁後失效，下次按一下「重新連線」即可。</p>
    </Notice>}
    <dl className="aiq-facts">
      <div><dt>服務</dt><dd>{details.provider}</dd></div>
      <div><dt>模型</dt><dd>{details.model}</dd></div>
      <div><dt>資料保存</dt><dd>零資料保留（ZDR）上游：{details.upstreams.join('、')}</dd></div>
      <div><dt>連線保存</dt><dd>{lifetime}</dd></div>
      <div><dt>金鑰名稱</dt><dd>{details.keyLabel}</dd></div>
      {details.limit && <div><dt>額度上限</dt><dd>{details.limit}</dd></div>}
      {details.expiresOn && <div><dt>金鑰到期</dt><dd>{formatDate(details.expiresOn)}</dd></div>}
      <div><dt>最後確認</dt><dd>{details.verifiedAt}</dd></div>
    </dl>
    <KeyRevocationNote revokeUrl={revokeUrl} />
    <div className="aiq-actions aiq-actions-split">
      <Button variant="secondary" onClick={actions.onDisconnect}>中斷連線</Button>
      <Button variant="danger" onClick={actions.onDeleteAll}><Glyph name="cross" size={18} />刪除所有 AI 資料</Button>
    </div>
  </>;
}

/** Compact strip above the question box; renders nothing once ready. */
export function ConnectionGate({ state, onConnect, onUnlock, onManage }: {
  state: ConnectionState; onConnect: () => void; onUnlock: () => void; onManage: () => void;
}) {
  if (state.kind === 'connected' && state.vault !== 'creating') return null;
  const content = (() => {
    switch (state.kind) {
      case 'locked': return { glyph: 'lock' as const, text: '用 Face ID 或指紋解鎖後即可提問。', action: <Button onClick={onUnlock}><Glyph name="fingerprint" />解鎖</Button> };
      case 'unlocking': return { glyph: 'fingerprint' as const, text: '請依手機提示完成解鎖…', action: null };
      case 'reconnect': return { glyph: 'link' as const, text: '連線只保存在上次的分頁，按一下即可重新連線。', action: <Button onClick={onConnect}>重新連線</Button> };
      case 'disconnected': return { glyph: 'link' as const, text: '尚未連線 AI 服務。', action: <Button onClick={onManage}>設定連線</Button> };
      case 'authorizing': return { glyph: 'link' as const, text: '正在前往 OpenRouter 授權…', action: null };
      case 'verifying': return { glyph: 'shield' as const, text: '正在確認連線…', action: null };
      case 'connected': return { glyph: 'fingerprint' as const, text: '請依手機提示建立通行金鑰…', action: null };
      case 'error': return { glyph: 'cross' as const, text: `${ERRORS[state.code].title}。`, action: <Button variant="secondary" onClick={onManage}>查看</Button> };
    }
  })();
  return <div className="aiq-gate" role="status">
    <span className="aiq-gate-icon"><Glyph name={content.glyph} /></span>
    <p>{content.text}</p>
    {content.action}
  </div>;
}

/** Disconnect: local removal and remote revocation are separate outcomes. */
export function DisconnectDialog({ open, hasPasskey, revokeUrl = OPENROUTER_KEYS_URL, onConfirm, onClose }: {
  open: boolean; hasPasskey: boolean; revokeUrl?: string; onConfirm: () => void; onClose: () => void;
}) {
  return <AntModal open={open} centered destroyOnHidden width={560} title={<h2>中斷 AI 連線？</h2>}
    closable={{ 'aria-label': '關閉視窗' }} onCancel={onClose} className="aiq-modal"
    footer={<div className="aiq-modal-foot">
      <div className="aiq-actions"><Button variant="secondary" onClick={onClose}>取消</Button><Button onClick={onConfirm}>中斷連線</Button></div>
      <Copyright />
    </div>}>
    <ul className="aiq-outcomes">
      <li className="is-done"><Glyph name="check" size={18} /><span>刪除這部裝置上的 OpenRouter 金鑰{hasPasskey ? '與加密保存的連線' : ''}。</span></li>
      {hasPasskey && <li className="is-manual"><Glyph name="fingerprint" size={18} /><span>手機的通行金鑰清單可能仍留有「健康映覽」項目，可到手機的密碼設定中移除。</span></li>}
      <li className="is-manual"><Glyph name="link" size={18} /><span>OpenRouter 上的金鑰不會自動失效；請到 <ExternalLink href={revokeUrl}>OpenRouter 金鑰頁面</ExternalLink> 撤銷。</span></li>
      <li className="is-kept"><Glyph name="database" size={18} /><span>你的同意設定與已保存的計算結果會保留；要全部刪除請改用「刪除所有 AI 資料」。</span></li>
    </ul>
  </AntModal>;
}
