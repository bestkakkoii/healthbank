// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { ConfigProvider, theme as antdTheme } from 'antd';
import zhTW from 'antd/locale/zh_TW';
import { StyleProvider } from '@ant-design/cssinjs';
import { useEffect, useState, type ReactNode } from 'react';

type ThemeMode = 'light' | 'dark';

function readThemeMode(): ThemeMode {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.dataset['theme'] === 'dark' ? 'dark' : 'light';
}

// antd sizes controls in px from seed tokens, so on its own it never sees the app's
// text-size setting (styles.css scales the root: calc(112.5% * var(--font-scale))).
// Its defaults (14px text, 32px controls) also sit below the app's native controls
// at 100%. Deriving the seeds from the computed root font size keeps antd text at
// the app's control text (.button: 0.9rem) and antd control height at the native
// minimum (max(48px, 2.67rem)) for every user scale and browser default font size.
const DEFAULT_ROOT_FONT_PX = 18;

function readRootFontPx(): number {
  if (typeof document === 'undefined') return DEFAULT_ROOT_FONT_PX;
  const size = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(size) && size > 0 ? size : DEFAULT_ROOT_FONT_PX;
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function readReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

// antd design tokens mapped onto the Healthbank CSS palette (styles.css :root and
// :root[data-theme='dark']). Without a matching algorithm, antd surfaces that own
// their chrome — affix-wrapper inputs, Select popups, Modal, DatePicker — fall back
// to antd's default light backgrounds and show white against the dark shell. Driving
// antd with the theme-matched algorithm plus these surface tokens keeps every antd
// widget consistent with the hand-authored UI in both light and dark.
const sharedToken = { borderRadius: 8, fontFamily: 'inherit' } as const;

const lightToken = {
  ...sharedToken,
  colorPrimary: '#176d61',
  colorLink: '#176d61',
  colorBgContainer: '#ffffff',
  colorBgElevated: '#ffffff',
  colorBorder: '#dce5e2',
  colorText: '#192f34',
} as const;

const darkToken = {
  ...sharedToken,
  colorPrimary: '#83d6bd',
  colorLink: '#9bdfc8',
  colorBgContainer: '#17282f',
  colorBgElevated: '#1c3037',
  colorBorder: '#30454b',
  colorText: '#e7f0ef',
} as const;

// Single antd configuration boundary for the whole app: Taiwan Traditional Chinese
// locale, palette-matched tokens, and a StyleProvider so runtime styles stay
// CSP-compatible (style-src 'unsafe-inline'). The provider observes the app's
// data-theme attribute (App.tsx resolves 'system' and writes the concrete value)
// so antd tracks the user's light/dark choice. antd owns data-dense widgets;
// shadcn/ui owns the shell and lightweight parts.
export function UiProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>(readThemeMode);
  const [rootFontPx, setRootFontPx] = useState(readRootFontPx);
  const [reducedMotion, setReducedMotion] = useState(readReducedMotion);

  // App.tsx writes data-theme and the inline --font-scale on <html>; both are
  // tracked so antd follows the user's theme and text size without a reload.
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => {
      setMode(readThemeMode());
      setRootFontPx(readRootFontPx());
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme', 'style'] });
    return () => {
      observer.disconnect();
    };
  }, []);

  // styles.css already shortens every CSS animation under prefers-reduced-motion,
  // but antd overlays are driven by JS motion phases (prepare, a paused first
  // keyframe, active, animationend): a Modal still mounts scaled down around the
  // click point and grows into place, so its controls move under the pointer. The
  // motion token switches that machinery off and overlays mount in final geometry.
  // The preference is tracked live, like the theme above.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const sync = () => {
      setReducedMotion(query.matches);
    };
    sync();
    query.addEventListener('change', sync);
    return () => {
      query.removeEventListener('change', sync);
    };
  }, []);

  const isDark = mode === 'dark';
  const fontSize = Math.round((rootFontPx * 8) / 9);
  const controlHeight = Math.max(48, Math.round((rootFontPx * 8) / 3));
  return (
    <StyleProvider layer>
      <ConfigProvider
        locale={zhTW}
        theme={{
          token: { ...(isDark ? darkToken : lightToken), motion: !reducedMotion, fontSize, controlHeight },
          algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
          // The App shell filter bar uses size="large" Selects beside its native
          // search box and filter chips; large stays equal to the native control
          // height instead of antd's derived 1.25x, and only the toolbar opts in.
          components: { Select: { controlHeightLG: controlHeight } },
        }}
      >
        {children}
      </ConfigProvider>
    </StyleProvider>
  );
}
