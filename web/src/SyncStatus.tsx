// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { Icon } from './ui';

/**
 * One always-visible answer to "is what I am looking at current?".
 * The application acquires data by itself; this control only reports that work
 * and offers the single recovery action each state can need.
 */
export type SyncPhase =
  | 'signed-out' // no verified official session; data cannot be acquired
  | 'restoring' // opening this device's saved copy
  | 'syncing' // acquiring from the official service
  | 'fresh' // last acquisition finished in this session
  | 'stale' // showing a saved copy that has not been re-acquired yet
  | 'failed' // last acquisition did not finish; previous data is kept
  | 'offline' // browser reports no network
  | 'local'; // imported file or synthetic demonstration; nothing to acquire

export interface SyncState {
  phase: SyncPhase;
  /** Finished and total requests of the running acquisition, when known. */
  done?: number;
  total?: number;
  /** Sources that did not succeed in the latest acquisition. */
  failed?: number;
  /** ISO time the displayed data was acquired from the official service. */
  updatedAt?: string;
  /** Plain-language reason shown with `failed`. */
  detail?: string;
}

const TITLE: Record<SyncPhase, string> = {
  'signed-out': '尚未連接健康存摺',
  restoring: '正在開啟這部裝置保存的資料',
  syncing: '正在自動更新資料',
  fresh: '檢驗已更新',
  stale: '顯示上次保存的資料',
  failed: '這次更新沒有完成',
  offline: '目前沒有網路',
  local: '本機資料',
};

function relativeTime(iso: string | undefined, now: number): string {
  if (!iso) return '';
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return '';
  const minutes = Math.max(0, Math.round((now - then) / 60000));
  const format = new Intl.RelativeTimeFormat('zh-Hant-TW', { numeric: 'auto' });
  if (minutes < 1) return '剛剛更新';
  if (minutes < 60) return `${format.format(-minutes, 'minute')}更新`;
  if (minutes < 60 * 24) return `${format.format(-Math.round(minutes / 60), 'hour')}更新`;
  return `${new Intl.DateTimeFormat('zh-Hant-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(then)} 更新`;
}

export function SyncStatus({
  state,
  now,
  onSync,
  onCancel,
  onLogin,
  disabled = false,
}: {
  state: SyncState;
  /** Current epoch milliseconds, supplied by the caller so rendering stays pure. */
  now: number;
  onSync: () => void;
  onCancel: () => void;
  onLogin: () => void;
  disabled?: boolean;
}) {
  const { phase, done, total, failed } = state;
  const working = phase === 'syncing' || phase === 'restoring';
  const progress = working && total ? Math.min(1, (done ?? 0) / total) : undefined;
  const when = relativeTime(state.updatedAt, now);
  const secondary =
    phase === 'syncing' && total
      ? `已完成 ${done ?? 0}／${total}${failed ? `，${failed} 項稍後重試` : ''}`
      : phase === 'failed'
        ? state.detail || '已保留先前的資料。'
        : phase === 'signed-out'
          ? '登入後自動取得檢驗，其他紀錄按需載入'
          : phase === 'offline'
            ? when || '連上網路後會自動繼續'
            : phase === 'local'
              ? '不會連線更新'
              : failed
                ? `${when}；${failed} 個來源未取得`
                : when;
  return (
    <div className="sync-status" data-phase={phase} role="status" aria-live="polite" aria-atomic="true">
      <span className="sync-status-mark" aria-hidden="true">
        {working ? <span className="spinner" /> : <Icon size={18}
          name={phase === 'fresh' ? 'check' : phase === 'failed' || phase === 'offline' ? 'alert' : phase === 'signed-out' ? 'login' : 'info'} />}
      </span>
      <span className="sync-status-text">
        <b>{TITLE[phase]}</b>
        {secondary && <small>{secondary}</small>}
      </span>
      {progress !== undefined && (
        <progress className="sync-status-progress" value={progress} max={1} aria-label="更新進度" />
      )}
      {phase === 'signed-out' ? (
        <button type="button" className="button primary sync-status-action" onClick={onLogin} disabled={disabled}>登入</button>
      ) : phase === 'syncing' ? (
        <button type="button" className="button quiet sync-status-action" onClick={onCancel}>停止</button>
      ) : phase === 'fresh' || phase === 'stale' || phase === 'failed' ? (
        <button type="button" className="button quiet sync-status-action" onClick={onSync} disabled={disabled}>
          <Icon name="refresh" size={17} />
          {phase === 'failed' ? '再試一次' : '立即更新'}
        </button>
      ) : null}
    </div>
  );
}
