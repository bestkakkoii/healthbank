// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { createSyncGate, shouldWakeSync } from './auto-sync';
import type { SyncState } from './SyncStatus';
import type { AcquisitionProgress } from './data-acquisition';

function subscribe(change: () => void) {
  const controller = new AbortController();
  for (const event of ['online', 'offline', 'visibilitychange'])
    window.addEventListener(event, change, { signal: controller.signal });
  return () => controller.abort();
}
function connection() {
  return !navigator.onLine ? 'offline' : document.visibilityState;
}

export function useAutoSync<T>(identity: string, mode: string, restoring: boolean, blocked: boolean,
  cached: boolean, updatedAt: string, acquire: (signal: AbortSignal, progress: (value: AcquisitionProgress) => void) => Promise<T>,
  current: () => boolean, publish: (value: T) => void) {
  // The public HTML has no network-dependent content. During hydration the
  // workspace is blocked, then React reads the actual browser state.
  const network = useSyncExternalStore(subscribe, connection, () => 'visible');
  const [now, setNow] = useState(Date.now);
  const [gate, setGate] = useState(createSyncGate);
  const [result, setResult] = useState<SyncState>({ phase: 'stale' });
  const [owner, setOwner] = useState(identity);
  if (owner !== identity) {
    setOwner(identity);
    setGate(createSyncGate());
    setResult({ phase: 'stale' });
  }
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => { window.clearInterval(timer); gate.cancel(); };
  }, [gate]);
  function run(force = false, manual = false) {
    if (restoring || blocked || network !== 'visible') return;
    void gate.run(mode, force ? '' : updatedAt, async signal => {
      setResult({ phase: 'syncing', done: 0, total: 1, failed: 0 });
      return acquire(signal, ({done, total, failed}) => {
        if (!signal.aborted) setResult({phase: 'syncing', done, total, failed});
      });
    }, current, value => {
      publish(value);
      setNow(Date.now());
      setResult({phase: 'fresh'});
    }, manual).catch(() => { if (current()) setResult({phase: 'failed', detail: updatedAt ? '更新未完成，仍顯示原來的資料。' : '更新未完成，請稍後再試。'}); });
  }
  const [started] = useState(() => new WeakSet<object>());
  const wake = useEffectEvent((resume: boolean) => {
    if (restoring || blocked || network !== 'visible') return;
    if (shouldWakeSync(cached, resume, started.has(gate))) run(!started.has(gate));
    started.add(gate);
  });
  useEffect(() => { wake(true); }, [network, gate]);
  useEffect(() => { wake(false); }, [restoring, blocked]);
  const state: SyncState = mode === 'demo' || mode === 'import' ? {phase:'local'}
    : restoring ? {phase:'restoring'} : mode !== 'official' ? {phase:'signed-out'}
    : { ...(network === 'offline' ? {phase:'offline' as const} : cached && result.phase === 'fresh' ? {phase:'stale' as const} : result), updatedAt };
  return {state, now, running: result.phase === 'syncing', cancel: gate.cancel, sync: () => run(true, true)};
}
