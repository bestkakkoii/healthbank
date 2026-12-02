// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT

/** How often an actively used page asks the server to keep the official login. */
export const KEEPALIVE_CHECK_MS = 2 * 60_000;
/** Input older than this no longer counts as using the page. */
export const KEEPALIVE_ACTIVITY_WINDOW_MS = 10 * 60_000;

export interface KeepAliveEnvironment {
  now(): number;
  /** Runs `check` every `ms` milliseconds until the returned function is called. */
  every(ms: number, check: () => void): () => void;
  /** Calls `mark` on user input until the returned function is called. */
  onActivity(mark: () => void): () => void;
}

export interface KeepAliveActions {
  send(signal: AbortSignal): Promise<unknown>;
  isExpiry(failure: unknown): boolean;
  onExpired(): void;
}

/**
 * Keeps an official login alive while the page is in active use. The official
 * token is short-lived and was renewed only on the next official read, so a
 * pause in reads (reading or comparing data) ended the login. The server renews
 * the token only when it is old enough. Without input inside the activity window
 * nothing is sent, so an unattended page still expires as before. Starting
 * counts as activity (the user just signed in or reopened the page). Returns the
 * stop function, which also aborts a check in flight.
 */
export function startOfficialKeepAlive(environment: KeepAliveEnvironment, actions: KeepAliveActions): () => void {
  let lastActivity = environment.now(), inFlight = false, expired = false;
  const controller = new AbortController();
  const stopActivity = environment.onActivity(() => { lastActivity = environment.now(); });
  const stopChecks = environment.every(KEEPALIVE_CHECK_MS, () => {
    const now = environment.now();
    if (expired || inFlight || controller.signal.aborted || now < lastActivity || now - lastActivity > KEEPALIVE_ACTIVITY_WINDOW_MS) return;
    inFlight = true;
    actions.send(controller.signal).catch((failure: unknown) => {
      if (!controller.signal.aborted && !expired && actions.isExpiry(failure)) { expired = true; actions.onExpired(); }
    }).finally(() => { inFlight = false; });
  });
  return () => { stopChecks(); stopActivity(); controller.abort(); };
}

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

/** The page's environment: wall clock, interval timer, and user input events. */
export function browserKeepAliveEnvironment(): KeepAliveEnvironment {
  return {
    now: () => Date.now(),
    every: (ms, check) => { const timer = window.setInterval(check, ms); return () => window.clearInterval(timer); },
    onActivity: mark => {
      const visible = () => { if (document.visibilityState === 'visible') mark(); };
      for (const name of ACTIVITY_EVENTS) window.addEventListener(name, mark, { capture: true, passive: true });
      document.addEventListener('visibilitychange', visible);
      return () => {
        for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, mark, { capture: true });
        document.removeEventListener('visibilitychange', visible);
      };
    },
  };
}
