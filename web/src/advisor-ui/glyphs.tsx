// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Small line glyphs for the 健康問答 UI, drawn on the same 24px grid and stroke
// as ui.tsx Icon. Always decorative: meaning is carried by adjacent text.
import type { ReactNode } from 'react';

const paths = {
  check: <path d="m5 12.5 4.2 4.2L19 7" />,
  cross: <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" />,
  stop: <rect x="7" y="7" width="10" height="10" rx="1.5" />,
  lock: <><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></>,
  unlock: <><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 6.8-1.2" /></>,
  key: <><circle cx="8" cy="15" r="3.5" /><path d="m10.5 12.5 8-8M15.5 7.5l2.5 2.5M13.5 9.5l2 2" /></>,
  fingerprint: <path d="M7.5 18.5c1-1.8 1.5-3.9 1.5-6.5a3 3 0 0 1 6 0c0 1.1-.1 2.2-.3 3.2M12 12c0 3.3-.8 6-2.4 8.2M15 18.7c.4-.8.8-1.7 1-2.7M5.4 15.5c.4-1.1.6-2.3.6-3.5a6 6 0 0 1 10.2-4.3M18 12v.5" />,
  shield: <><path d="M12 3.5 19 6v5.5c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6l7-2.5Z" /><path d="m9 12 2.2 2.2L15.5 10" /></>,
  link: <path d="M10 14a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1" />,
  send: <path d="M4.5 12 19.5 5l-4 14-3.5-5.5L4.5 12Zm7.5 1.5L19.5 5" />,
  spark: <path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.6 6.6l2.2 2.2M15.2 15.2l2.2 2.2M6.6 17.4l2.2-2.2M15.2 8.8l2.2-2.2" />,
  pause: <path d="M9 6.5v11M15 6.5v11" />,
  clock: <><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></>,
  ruler: <><rect x="3.5" y="8" width="17" height="8" rx="1.5" /><path d="M7.5 8v3M11 8v4M14.5 8v3M18 8v4" /></>,
  database: <><ellipse cx="12" cy="6.5" rx="6.5" ry="2.5" /><path d="M5.5 6.5v11c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5v-11M5.5 12c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5" /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.6v.1" /></>,
  eye: <><path d="M2.8 12S6.2 5.8 12 5.8 21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12Z" /><circle cx="12" cy="12" r="2.8" /></>,
  user: <><circle cx="12" cy="8.5" r="3.5" /><path d="M5 19.5c1.2-3.3 3.8-5 7-5s5.8 1.7 7 5" /></>,
} satisfies Record<string, ReactNode>;

export type GlyphName = keyof typeof paths;

export function Glyph({ name, size = 20, className = '' }: { name: GlyphName; size?: number; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>{paths[name]}</svg>;
}
