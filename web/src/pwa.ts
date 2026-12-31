// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
type Listener = (activate: () => void) => void;
const listeners = new Set<Listener>();
let ready: (() => void) | undefined;
let started = false;

export function onUpdateReady(cb: Listener): () => void {
  listeners.add(cb);
  if (ready) cb(ready);
  return () => { listeners.delete(cb); };
}

export function registerPWA(): void {
  if (started || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  started = true;
  const service = navigator.serviceWorker;
  function register() {
    void service.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then(registration => {
      function notify() {
        const waiting = registration.waiting;
        if (!waiting || !service.controller) return;
        const activate = () => {
          service.addEventListener('controllerchange', () => { location.reload(); }, { once: true });
          waiting.postMessage('activate');
        };
        ready = activate;
        for (const cb of listeners) cb(activate);
      }
      function watch() {
        registration.installing?.addEventListener('statechange', notify);
      }
      registration.addEventListener('updatefound', watch);
      watch();
      notify();
    }).catch(() => { console.warn('無法啟用離線介面。'); });
  }
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
