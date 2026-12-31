// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
export {};
declare const PRECACHE: string[];
declare const REVISION: string;
declare const INDEX_INTEGRITY: string;

// The shared application tsconfig provides DOM types, without the worker global overloads.
interface Lifetime { waitUntil(task: Promise<unknown>): void }
interface WorkerScope {
  addEventListener(type: 'install' | 'activate', cb: (event: Lifetime) => void): void;
  addEventListener(type: 'message', cb: (event: Lifetime & { data: unknown }) => void): void;
  addEventListener(type: 'fetch', cb: (event: Lifetime & {
    request: Request;
    respondWith(response: Promise<Response>): void;
  }) => void): void;
  skipWaiting(): Promise<void>;
}
const worker = globalThis as unknown as WorkerScope;
const prefix = 'healthbank-shell-';
const current = prefix + REVISION;
const shell = '/index.html';
const assets = new Set(PRECACHE);
const indexRequest = () => new Request(shell, { cache: 'no-cache', integrity: INDEX_INTEGRITY });

worker.addEventListener('install', event => {
  event.waitUntil(caches.open(current).then(cache => cache.addAll(PRECACHE.map(file =>
    // Reuse fresh immutable bundles downloaded by the opening document.
    file === shell ? indexRequest() : new Request(file, { cache: file.startsWith('/assets/') ? 'default' : 'reload' })))));
});
worker.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== current).map(key => caches.delete(key)))));
});
worker.addEventListener('message', event => {
  if (event.data === 'activate') event.waitUntil(worker.skipWaiting());
});

worker.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  // Invariant 11. Never intercept API, attachments or reports. Only fetch fixed build URLs.
  if (request.method !== 'GET' || url.origin !== location.origin || /^\/api(?:\/|$)/.test(url.pathname)) return;
  const navigation = request.mode === 'navigate' && (!url.pathname.includes('.') || url.pathname === shell);
  const key = navigation ? shell : url.pathname;
  if (!assets.has(key)) return;
  const opened = caches.open(current);
  if (navigation) {
    // Integrity keeps a newly deployed index from loading chunks outside this revision.
    const fresh = fetch(indexRequest());
    event.waitUntil(fresh.then(async response => {
      if (response.ok) await (await opened).put(shell, response.clone());
    }).catch(() => undefined));
    event.respondWith(opened.then(async cache => (await cache.match(shell)) ?? fresh));
  } else {
    event.respondWith(opened.then(async cache => (await cache.match(key)) ?? fetch(key)));
  }
});
