// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { useSyncExternalStore } from 'react';

function listen(change: () => void) {
  window.addEventListener('readingchange', change);
  return () => window.removeEventListener('readingchange', change);
}

export function Reading() {
  const size = useSyncExternalStore(listen, () => document.documentElement.style.getPropertyValue('--reading') || '1');
  return <div className="reading" role="group" aria-label="字體大小">
    {['1', '1.15', '1.3'].map((value, i) => <button type="button" key={value} className="button secondary"
      aria-pressed={size === value} onClick={() => {
        document.documentElement.style.setProperty('--reading', value);
        window.dispatchEvent(new Event('readingchange'));
        try { localStorage.setItem('reading-size', value); } catch { return; }
      }}>{['標準', '大', '特大'][i]}</button>)}
  </div>;
}
